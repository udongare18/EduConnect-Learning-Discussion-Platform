import { pool } from '../config/database.js';

const postSelect = `
  SELECT p.*,
         count(DISTINCT likes.user_id)::int AS like_count,
         count(DISTINCT comments.id)::int AS comment_count,
         (viewer_like.user_id IS NOT NULL) AS viewer_has_liked
  FROM discussion_posts p
  LEFT JOIN post_likes likes ON likes.post_id = p.id
  LEFT JOIN discussion_comments comments
    ON comments.post_id = p.id AND comments.status = 'visible'
  LEFT JOIN post_likes viewer_like
    ON viewer_like.post_id = p.id AND viewer_like.user_id = $1
`;

export const discussionsRepository = {
  async listForCourse({
    courseId,
    search,
    sort,
    page,
    pageSize,
    viewerId,
    includeHidden,
  }) {
    const values = [viewerId ?? null, courseId];
    const conditions = ['p.course_id = $2'];
    if (!includeHidden) conditions.push("p.status = 'visible'");
    if (search) {
      values.push(`%${search}%`);
      conditions.push(
        `(p.title ILIKE $${values.length} OR p.content ILIKE $${values.length})`,
      );
    }
    const where = `WHERE ${conditions.join(' AND ')}`;
    const orderBy =
      sort === 'POPULARITY'
        ? 'like_count DESC, comment_count DESC, p.created_at DESC, p.id'
        : 'p.created_at DESC, p.id';
    const offset = (page - 1) * pageSize;
    values.push(pageSize, offset);
    const rows = await pool.query(
      `${postSelect}
       ${where}
       GROUP BY p.id, viewer_like.user_id
       ORDER BY ${orderBy}
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values,
    );
    const countValues = values.slice(0, -2);
    const count = await pool.query(
      `SELECT count(*)::int AS total_count
       FROM discussion_posts p
       ${where}`,
      countValues,
    );
    return {
      nodes: rows.rows,
      totalCount: count.rows[0].total_count,
      page,
      pageSize,
    };
  },

  async listFeed({ userId, role, page, pageSize }) {
    const offset = (page - 1) * pageSize;
    const rows = await pool.query(
      `${postSelect}
       JOIN courses c ON c.id = p.course_id
       WHERE p.status = 'visible'
         AND (
           ($2 = 'student' AND EXISTS (
             SELECT 1 FROM enrollments e
             WHERE e.student_id = $1
               AND e.course_id = p.course_id
               AND e.status <> 'withdrawn'
           ))
           OR ($2 = 'instructor' AND c.instructor_id = $1)
           OR p.author_id = $1
         )
       GROUP BY p.id, viewer_like.user_id
       ORDER BY EXISTS (
         SELECT 1 FROM user_follows f
         WHERE f.follower_id = $1 AND f.followed_id = p.author_id
       ) DESC, p.created_at DESC, p.id
       LIMIT $3 OFFSET $4`,
      [userId, role, pageSize, offset],
    );
    const count = await pool.query(
      `SELECT count(*)::int AS total_count
       FROM discussion_posts p
       JOIN courses c ON c.id = p.course_id
       WHERE p.status = 'visible'
         AND (
           ($2 = 'student' AND EXISTS (
             SELECT 1 FROM enrollments e
             WHERE e.student_id = $1
               AND e.course_id = p.course_id
               AND e.status <> 'withdrawn'
           ))
           OR ($2 = 'instructor' AND c.instructor_id = $1)
           OR p.author_id = $1
         )`,
      [userId, role],
    );
    return {
      nodes: rows.rows,
      totalCount: count.rows[0].total_count,
      page,
      pageSize,
    };
  },

  async moderationQueue({ viewerId, page, pageSize }) {
    const offset = (page - 1) * pageSize;
    const [posts, count] = await Promise.all([
      pool.query(
        `${postSelect}
         GROUP BY p.id, viewer_like.user_id
         ORDER BY p.created_at DESC, p.id
         LIMIT $2 OFFSET $3`,
        [viewerId, pageSize, offset],
      ),
      pool.query('SELECT count(*)::int AS total_count FROM discussion_posts'),
    ]);
    return {
      nodes: posts.rows,
      totalCount: count.rows[0].total_count,
      page,
      pageSize,
    };
  },

  async listLearnerActivity({ learnerId, viewerId, limit }) {
    const result = await pool.query(
      `${postSelect}
       JOIN courses c ON c.id = p.course_id
       WHERE p.author_id = $2
         AND p.status = 'visible'
         AND (
           p.author_id = $1
           OR EXISTS (
             SELECT 1 FROM enrollments e
             WHERE e.student_id = $1
               AND e.course_id = p.course_id
               AND e.status <> 'withdrawn'
           )
           OR c.instructor_id = $1
         )
       GROUP BY p.id, viewer_like.user_id
       ORDER BY p.created_at DESC
       LIMIT $3`,
      [viewerId ?? null, learnerId, limit],
    );
    return result.rows;
  },

  async findById(id, viewerId) {
    const result = await pool.query(
      `${postSelect}
       WHERE p.id = $2
       GROUP BY p.id, viewer_like.user_id`,
      [viewerId ?? null, id],
    );
    return result.rows[0] ?? null;
  },

  async findManyByIds(ids, viewerId) {
    if (ids.length === 0) return [];
    const result = await pool.query(
      `${postSelect}
       WHERE p.id = ANY($2::uuid[])
       GROUP BY p.id, viewer_like.user_id`,
      [viewerId ?? null, ids],
    );
    return result.rows;
  },

  async create({ courseId, authorId, title, content }) {
    const result = await pool.query(
      `INSERT INTO discussion_posts (course_id, author_id, title, content)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [courseId, authorId, title, content],
    );
    return this.findById(result.rows[0].id, authorId);
  },

  async update(id, { title, content }, viewerId) {
    const result = await pool.query(
      `UPDATE discussion_posts
       SET title = COALESCE($3, title),
           content = COALESCE($4, content)
       WHERE id = $1 AND author_id = $2
       RETURNING id`,
      [id, viewerId, title ?? null, content ?? null],
    );
    return result.rowCount ? this.findById(id, viewerId) : null;
  },

  async delete(id, authorId) {
    const result = await pool.query(
      'DELETE FROM discussion_posts WHERE id = $1 AND author_id = $2 RETURNING id',
      [id, authorId],
    );
    return result.rowCount > 0;
  },

  async moderatePost(id, status, actorId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.actor_id', $1, true)", [actorId]);
      const result = await client.query(
        'UPDATE discussion_posts SET status = $2 WHERE id = $1 RETURNING id',
        [id, status],
      );
      await client.query('COMMIT');
      return result.rowCount > 0;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async createComment({ postId, authorId, parentCommentId, content }) {
    const result = await pool.query(
      `INSERT INTO discussion_comments (
         post_id, author_id, parent_comment_id, content
       )
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [postId, authorId, parentCommentId ?? null, content],
    );
    return result.rows[0];
  },

  async findCommentById(id) {
    const result = await pool.query('SELECT * FROM discussion_comments WHERE id = $1', [
      id,
    ]);
    return result.rows[0] ?? null;
  },

  async updateComment(id, authorId, content) {
    const result = await pool.query(
      `UPDATE discussion_comments
       SET content = $3
       WHERE id = $1 AND author_id = $2
       RETURNING *`,
      [id, authorId, content],
    );
    return result.rows[0] ?? null;
  },

  async deleteComment(id, authorId) {
    const result = await pool.query(
      'DELETE FROM discussion_comments WHERE id = $1 AND author_id = $2 RETURNING id',
      [id, authorId],
    );
    return result.rowCount > 0;
  },

  async moderateComment(id, status, actorId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.actor_id', $1, true)", [actorId]);
      const result = await client.query(
        'UPDATE discussion_comments SET status = $2 WHERE id = $1 RETURNING *',
        [id, status],
      );
      await client.query('COMMIT');
      return result.rows[0] ?? null;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async commentsByPostIds(postIds, includeHidden = false) {
    if (postIds.length === 0) return [];
    const result = await pool.query(
      `SELECT *
       FROM discussion_comments
       WHERE post_id = ANY($1::uuid[])
         ${includeHidden ? '' : "AND status = 'visible'"}
       ORDER BY post_id, created_at`,
      [postIds],
    );
    return result.rows;
  },

  async commentsByParentIds(parentIds, includeHidden = false) {
    if (parentIds.length === 0) return [];
    const result = await pool.query(
      `SELECT *
       FROM discussion_comments
       WHERE parent_comment_id = ANY($1::uuid[])
         ${includeHidden ? '' : "AND status = 'visible'"}
       ORDER BY created_at`,
      [parentIds],
    );
    return result.rows;
  },

  async commentsByIds(ids) {
    if (ids.length === 0) return [];
    const result = await pool.query(
      'SELECT * FROM discussion_comments WHERE id = ANY($1::uuid[])',
      [ids],
    );
    return result.rows;
  },

  async toggleLike(userId, postId, shouldLike) {
    if (shouldLike) {
      await pool.query(
        `INSERT INTO post_likes (user_id, post_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id, post_id) DO NOTHING`,
        [userId, postId],
      );
      return true;
    }
    await pool.query('DELETE FROM post_likes WHERE user_id = $1 AND post_id = $2', [
      userId,
      postId,
    ]);
    return true;
  },
};
