import { pool } from '../config/database.js';

const userFields = `
  u.id,
  u.email,
  u.full_name,
  u.is_active,
  r.name AS role,
  u.created_at,
  u.updated_at,
  p.avatar_url,
  p.bio,
  p.institution,
  p.program
`;
const authenticationUserFields = `${userFields}, u.password_hash`;

export const usersRepository = {
  async findByEmail(email) {
    const result = await pool.query(
      `SELECT ${authenticationUserFields}
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.email = $1`,
      [email],
    );
    return result.rows[0] ?? null;
  },

  async findById(id) {
    const result = await pool.query(
      `SELECT ${userFields}
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = $1`,
      [id],
    );
    return result.rows[0] ?? null;
  },

  async create({ email, passwordHash, fullName, role }) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        `INSERT INTO users (role_id, email, password_hash, full_name)
         SELECT id, $1, $2, $3 FROM roles WHERE name = $4
         RETURNING id`,
        [email, passwordHash, fullName, role],
      );

      if (userResult.rowCount !== 1) {
        throw new Error(`The required ${role} role has not been seeded.`);
      }

      const userId = userResult.rows[0].id;
      await client.query('INSERT INTO user_profiles (user_id) VALUES ($1)', [userId]);
      await client.query('COMMIT');
      return this.findById(userId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async updateProfile(userId, input) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE users
         SET full_name = COALESCE($2, full_name)
         WHERE id = $1`,
        [userId, input.fullName ?? null],
      );

      await client.query(
        `INSERT INTO user_profiles (user_id, avatar_url, bio, institution, program)
         VALUES ($1, $2, COALESCE($3, ''), COALESCE($4, ''), COALESCE($5, ''))
         ON CONFLICT (user_id) DO UPDATE
         SET avatar_url = COALESCE($2, user_profiles.avatar_url),
             bio = COALESCE($3, user_profiles.bio),
             institution = COALESCE($4, user_profiles.institution),
             program = COALESCE($5, user_profiles.program)`,
        [
          userId,
          input.avatarUrl ?? null,
          input.bio ?? null,
          input.institution ?? null,
          input.program ?? null,
        ],
      );
      await client.query('COMMIT');
      return this.findById(userId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async findManyByIds(ids) {
    if (ids.length === 0) return [];
    const result = await pool.query(
      `SELECT ${userFields}
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = ANY($1::uuid[])`,
      [ids],
    );
    return result.rows;
  },

  async listForAdmin({ search, role, page, pageSize }) {
    const values = [];
    const conditions = [];
    if (search) {
      values.push(`%${search}%`);
      conditions.push(
        `(u.full_name ILIKE $${values.length} OR u.email ILIKE $${values.length})`,
      );
    }
    if (role) {
      values.push(role);
      conditions.push(`r.name = $${values.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (page - 1) * pageSize;
    const pageValues = [...values, pageSize, offset];
    const [users, count] = await Promise.all([
      pool.query(
        `SELECT ${userFields}
         FROM users u
         JOIN roles r ON r.id = u.role_id
         LEFT JOIN user_profiles p ON p.user_id = u.id
         ${where}
         ORDER BY u.created_at DESC, u.id
         LIMIT $${pageValues.length - 1} OFFSET $${pageValues.length}`,
        pageValues,
      ),
      pool.query(
        `SELECT count(*)::int AS total_count
         FROM users u
         JOIN roles r ON r.id = u.role_id
         ${where}`,
        values,
      ),
    ]);

    return {
      nodes: users.rows,
      totalCount: count.rows[0].total_count,
      page,
      pageSize,
    };
  },

  async updateAdminManagedUser({ userId, actorId, isActive, role }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [74120316]);
      await client.query("SELECT set_config('app.actor_id', $1, true)", [actorId]);
      const current = await client.query(
        `SELECT u.is_active, r.name AS role
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE u.id = $1
         FOR UPDATE OF u`,
        [userId],
      );
      if (current.rowCount === 0) {
        await client.query('COMMIT');
        return null;
      }

      const isRemovingLastActiveAdmin =
        current.rows[0].role === 'admin' &&
        current.rows[0].is_active &&
        (isActive === false || (role !== undefined && role !== 'admin'));
      if (isRemovingLastActiveAdmin) {
        const remainingAdmins = await client.query(
          `SELECT count(*)::int AS total
           FROM users u
           JOIN roles r ON r.id = u.role_id
           WHERE r.name = 'admin' AND u.is_active AND u.id <> $1`,
          [userId],
        );
        if (remainingAdmins.rows[0].total === 0) {
          const error = new Error('The last active administrator cannot be removed.');
          error.code = 'LAST_ACTIVE_ADMIN';
          throw error;
        }
      }

      if (current.rows[0].role === 'instructor' && role === 'student') {
        const ownedCourses = await client.query(
          'SELECT 1 FROM courses WHERE instructor_id = $1 LIMIT 1',
          [userId],
        );
        if (ownedCourses.rowCount > 0) {
          const error = new Error(
            'Reassign this instructor courses before changing their role.',
          );
          error.code = 'INSTRUCTOR_OWNS_COURSES';
          throw error;
        }
      }

      await client.query(
        `UPDATE users
         SET is_active = COALESCE($2, is_active),
             role_id = COALESCE(
               (SELECT id FROM roles WHERE name = $3),
               role_id
             )
         WHERE id = $1`,
        [userId, isActive ?? null, role ?? null],
      );
      await client.query('COMMIT');
      return this.findById(userId);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },
};
