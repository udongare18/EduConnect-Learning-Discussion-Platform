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

export const socialRepository = {
  async findLearnerById(id) {
    const result = await pool.query(
      `SELECT ${userFields}
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = $1 AND r.name = 'student' AND u.is_active`,
      [id],
    );
    return result.rows[0] ?? null;
  },

  async listLearners({ search, page, pageSize, excludeUserId }) {
    const values = [excludeUserId];
    const conditions = ['u.id <> $1'];
    if (search) {
      values.push(`%${search}%`);
      conditions.push(`(
        u.full_name ILIKE $${values.length}
        OR p.institution ILIKE $${values.length}
        OR p.program ILIKE $${values.length}
      )`);
    }
    const where = `WHERE r.name = 'student' AND u.is_active AND ${conditions.join(' AND ')}`;
    const pageValues = [...values, pageSize, (page - 1) * pageSize];
    const result = await pool.query(
      `SELECT ${userFields}
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       ${where}
       ORDER BY u.full_name, u.id
       LIMIT $${pageValues.length - 1} OFFSET $${pageValues.length}`,
      pageValues,
    );
    const countResult = await pool.query(
      `SELECT count(*)::int AS total_count
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       ${where}`,
      values,
    );
    return {
      nodes: result.rows,
      totalCount: countResult.rows[0].total_count,
      page,
      pageSize,
    };
  },

  async listConnections({ userId, direction, page, pageSize }) {
    const isFollowers = direction === 'followers';
    const targetColumn = isFollowers ? 'f.followed_id' : 'f.follower_id';
    const relatedColumn = isFollowers ? 'f.follower_id' : 'f.followed_id';
    const result = await pool.query(
      `SELECT ${userFields}
       FROM user_follows f
       JOIN users u ON u.id = ${relatedColumn} AND u.is_active
       JOIN roles r ON r.id = u.role_id AND r.name = 'student'
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE ${targetColumn} = $1
       ORDER BY f.created_at DESC, u.id
       LIMIT $2 OFFSET $3`,
      [userId, pageSize, (page - 1) * pageSize],
    );
    const countResult = await pool.query(
      `SELECT count(*)::int AS total_count
       FROM user_follows f
       JOIN users u ON u.id = ${relatedColumn} AND u.is_active
       JOIN roles r ON r.id = u.role_id AND r.name = 'student'
       WHERE ${targetColumn} = $1`,
      [userId],
    );
    return {
      nodes: result.rows,
      totalCount: countResult.rows[0].total_count,
      page,
      pageSize,
    };
  },

  async statsByUserIds(ids, viewerId) {
    if (ids.length === 0) return [];
    const result = await pool.query(
      `SELECT u.id,
        (SELECT count(*)::int FROM user_follows f WHERE f.followed_id = u.id)
          AS follower_count,
        (SELECT count(*)::int FROM user_follows f WHERE f.follower_id = u.id)
          AS following_count,
        CASE WHEN $2::uuid IS NULL THEN false ELSE EXISTS (
          SELECT 1 FROM user_follows f
          WHERE f.follower_id = $2 AND f.followed_id = u.id
        ) END AS is_followed_by_viewer
       FROM users u
       WHERE u.id = ANY($1::uuid[])`,
      [ids, viewerId ?? null],
    );
    return result.rows;
  },

  async follow(followerId, followedId) {
    await pool.query(
      `INSERT INTO user_follows (follower_id, followed_id)
       VALUES ($1, $2)
       ON CONFLICT (follower_id, followed_id) DO NOTHING`,
      [followerId, followedId],
    );
    return true;
  },

  async unfollow(followerId, followedId) {
    await pool.query(
      'DELETE FROM user_follows WHERE follower_id = $1 AND followed_id = $2',
      [followerId, followedId],
    );
    return true;
  },

  async suggestedLearners(userId, limit) {
    const result = await pool.query(
      `WITH my_courses AS (
         SELECT course_id
         FROM enrollments
         WHERE student_id = $1 AND status <> 'withdrawn'
       ),
       shared_courses AS (
         SELECT e.student_id AS learner_id, count(DISTINCT e.course_id)::int AS shared_count
         FROM enrollments e
         JOIN my_courses mc ON mc.course_id = e.course_id
         JOIN users u ON u.id = e.student_id AND u.is_active
         JOIN roles r ON r.id = u.role_id AND r.name = 'student'
         WHERE e.student_id <> $1 AND e.status <> 'withdrawn'
           AND NOT EXISTS (
             SELECT 1 FROM user_follows f
             WHERE f.follower_id = $1 AND f.followed_id = e.student_id
           )
         GROUP BY e.student_id
       )
       SELECT ${userFields}
       FROM shared_courses sc
       JOIN users u ON u.id = sc.learner_id
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       ORDER BY sc.shared_count DESC, u.created_at DESC, u.id
       LIMIT $2`,
      [userId, limit],
    );
    return result.rows;
  },
};
