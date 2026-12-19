import { pool } from '../config/database.js';

const courseSelect = `
  SELECT
    c.*,
    count(DISTINCT e.id) FILTER (WHERE e.status <> 'withdrawn') AS enrollment_count,
    count(DISTINCT l.id) AS lesson_count
  FROM courses c
  LEFT JOIN enrollments e ON e.course_id = c.id
  LEFT JOIN lessons l ON l.course_id = c.id
`;

export const coursesRepository = {
  async list(filter, user) {
    const values = [];
    const conditions = [];
    if (user?.role === 'instructor') {
      values.push(user.id);
      conditions.push(`(c.is_published = true OR c.instructor_id = $${values.length})`);
    } else if (user?.role !== 'admin') {
      conditions.push('c.is_published = true');
    }
    if (filter.search) {
      values.push(`%${filter.search}%`);
      conditions.push(
        `(c.title ILIKE $${values.length}
          OR cat.name ILIKE $${values.length}
          OR instructor.full_name ILIKE $${values.length})`,
      );
    }
    if (filter.category) {
      values.push(filter.category);
      conditions.push(`cat.id = $${values.length}::uuid`);
    }
    if (filter.difficulty) {
      values.push(filter.difficulty.toLowerCase());
      conditions.push(`c.difficulty = $${values.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = {
      NEWEST: 'c.created_at DESC, c.id',
      TITLE: 'c.title ASC, c.id',
      POPULARITY: 'enrollment_count DESC, c.created_at DESC, c.id',
    }[filter.sort];
    const offset = (filter.page - 1) * filter.pageSize;
    values.push(filter.pageSize, offset);

    const result = await pool.query(
      `${courseSelect}
       JOIN categories cat ON cat.id = c.category_id
       JOIN users instructor ON instructor.id = c.instructor_id
       ${where}
       GROUP BY c.id
       ORDER BY ${orderBy}
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values,
    );

    const countValues = values.slice(0, -2);
    const countResult = await pool.query(
      `SELECT count(DISTINCT c.id)::int AS total_count
       FROM courses c
       JOIN categories cat ON cat.id = c.category_id
       JOIN users instructor ON instructor.id = c.instructor_id
       ${where}`,
      countValues,
    );

    return {
      nodes: result.rows,
      totalCount: countResult.rows[0].total_count,
      page: filter.page,
      pageSize: filter.pageSize,
    };
  },

  async findById(id) {
    const result = await pool.query(
      `${courseSelect}
       WHERE c.id = $1
       GROUP BY c.id`,
      [id],
    );
    return result.rows[0] ?? null;
  },

  async findCategoryById(id) {
    const result = await pool.query('SELECT * FROM categories WHERE id = $1', [id]);
    return result.rows[0] ?? null;
  },

  async listCategories() {
    const result = await pool.query(
      `SELECT id, name, slug
       FROM categories
       WHERE is_active
       ORDER BY name`,
    );
    return result.rows;
  },

  async listAllCategories() {
    const result = await pool.query(
      'SELECT id, name, slug, is_active FROM categories ORDER BY name',
    );
    return result.rows;
  },

  async createCategory({ name, slug }) {
    const result = await pool.query(
      `INSERT INTO categories (name, slug)
       VALUES ($1, $2)
       RETURNING id, name, slug, is_active`,
      [name, slug],
    );
    return result.rows[0];
  },

  async updateCategory({ id, name, slug, isActive }) {
    const result = await pool.query(
      `UPDATE categories
       SET name = COALESCE($2, name),
           slug = COALESCE($3, slug),
           is_active = COALESCE($4, is_active)
       WHERE id = $1
       RETURNING id, name, slug, is_active`,
      [id, name ?? null, slug ?? null, isActive ?? null],
    );
    return result.rows[0] ?? null;
  },

  async findCategoriesByIds(ids) {
    if (ids.length === 0) return [];
    const result = await pool.query(
      'SELECT * FROM categories WHERE id = ANY($1::uuid[])',
      [ids],
    );
    return result.rows;
  },

  async findPublishedCoursesByIds(ids) {
    const result = await pool.query(
      'SELECT id FROM courses WHERE id = ANY($1::uuid[]) AND is_published = true',
      [ids],
    );
    return result.rows;
  },

  async findCoursesByIds(ids) {
    if (ids.length === 0) return [];
    const result = await pool.query(
      `${courseSelect}
       WHERE c.id = ANY($1::uuid[])
       GROUP BY c.id`,
      [ids],
    );
    return result.rows;
  },

  async findObjectivesByCourseIds(courseIds) {
    if (courseIds.length === 0) return [];
    const result = await pool.query(
      `SELECT course_id, objective
       FROM course_objectives
       WHERE course_id = ANY($1::uuid[])
       ORDER BY course_id, position`,
      [courseIds],
    );
    return result.rows;
  },

  async findPrerequisitesByCourseIds(courseIds) {
    if (courseIds.length === 0) return [];
    const result = await pool.query(
      `SELECT cp.course_id, c.*
       FROM course_prerequisites cp
       JOIN courses c ON c.id = cp.prerequisite_course_id
       WHERE cp.course_id = ANY($1::uuid[])
       ORDER BY c.title`,
      [courseIds],
    );
    return result.rows;
  },

  async update(input) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const current = await client.query(
        'SELECT id FROM courses WHERE id = $1 FOR UPDATE',
        [input.id],
      );
      if (current.rowCount === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      if (input.categoryId) {
        const category = await client.query(
          'SELECT id FROM categories WHERE id = $1 AND is_active FOR SHARE',
          [input.categoryId],
        );
        if (!category.rowCount) {
          const error = new Error('Select an active course category.');
          error.code = 'INVALID_CATEGORY';
          throw error;
        }
      }

      const result = await client.query(
        `UPDATE courses
         SET title = COALESCE($2, title),
             description = COALESCE($3, description),
             category_id = COALESCE($4, category_id),
             difficulty = COALESCE($5, difficulty),
             thumbnail_url = COALESCE($6, thumbnail_url),
             estimated_minutes = COALESCE($7, estimated_minutes)
         WHERE id = $1
         RETURNING id`,
        [
          input.id,
          input.title ?? null,
          input.description ?? null,
          input.categoryId ?? null,
          input.difficulty ?? null,
          input.thumbnailUrl ?? null,
          input.estimatedMinutes ?? null,
        ],
      );

      if (input.learningObjectives) {
        await client.query('DELETE FROM course_objectives WHERE course_id = $1', [
          input.id,
        ]);
        for (const [index, objective] of input.learningObjectives.entries()) {
          await client.query(
            `INSERT INTO course_objectives (course_id, position, objective)
             VALUES ($1, $2, $3)`,
            [input.id, index + 1, objective],
          );
        }
      }
      if (input.prerequisiteCourseIds) {
        await client.query('DELETE FROM course_prerequisites WHERE course_id = $1', [
          input.id,
        ]);
        for (const prerequisiteId of input.prerequisiteCourseIds) {
          await client.query(
            `INSERT INTO course_prerequisites (course_id, prerequisite_course_id)
             VALUES ($1, $2)`,
            [input.id, prerequisiteId],
          );
        }
      }
      await client.query('COMMIT');
      return this.findById(result.rows[0].id);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async setPublished(id, isPublished, actorId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.actor_id', $1, true)", [actorId]);
      const current = await client.query(
        'SELECT id FROM courses WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (current.rowCount === 0) {
        await client.query('COMMIT');
        return null;
      }

      if (isPublished) {
        const lessonCount = await client.query(
          `SELECT count(*)::int AS total,
                  count(*) FILTER (
                    WHERE length(btrim(description)) > 0
                      AND estimated_minutes > 0
                      AND (length(btrim(content)) > 0 OR video_url IS NOT NULL)
                  )::int AS valid
           FROM lessons
           WHERE course_id = $1`,
          [id],
        );
        if (
          lessonCount.rows[0].total === 0 ||
          lessonCount.rows[0].total !== lessonCount.rows[0].valid
        ) {
          const error = new Error(
            'Add at least one lesson and ensure every lesson has a description, positive duration, and written learning content or video before publishing.',
          );
          error.code = 'COURSE_NEEDS_LESSON';
          throw error;
        }
      }
      await client.query('UPDATE courses SET is_published = $2 WHERE id = $1', [
        id,
        isPublished,
      ]);
      await client.query('COMMIT');
      return this.findById(id);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async delete(id) {
    const result = await pool.query('DELETE FROM courses WHERE id = $1 RETURNING id', [
      id,
    ]);
    return result.rowCount > 0;
  },

  async findLessonById(id) {
    const result = await pool.query(
      `SELECT l.*, c.instructor_id
       FROM lessons l
       JOIN courses c ON c.id = l.course_id
       WHERE l.id = $1`,
      [id],
    );
    return result.rows[0] ?? null;
  },

  async listLessons(courseId, studentId) {
    const result = await pool.query(
      `SELECT l.*,
              (lp.completed_at IS NOT NULL) AS is_completed,
              lp.completed_at
       FROM lessons l
       LEFT JOIN enrollments e
         ON e.course_id = l.course_id
        AND e.student_id = $2
        AND e.status <> 'withdrawn'
       LEFT JOIN lesson_progress lp
         ON lp.enrollment_id = e.id
        AND lp.lesson_id = l.id
       WHERE l.course_id = $1
       ORDER BY l.sequence_number`,
      [courseId, studentId ?? null],
    );
    return result.rows;
  },

  async createLesson(courseId, input) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const course = await client.query(
        'SELECT id FROM courses WHERE id = $1 FOR UPDATE',
        [courseId],
      );
      if (course.rowCount === 0) {
        const error = new Error('Course not found.');
        error.code = 'COURSE_NOT_FOUND';
        throw error;
      }
      const result = await client.query(
        `INSERT INTO lessons (
           course_id, title, description, content, video_url,
           estimated_minutes, sequence_number
         )
         SELECT $1, $2, $3, $4, $5, $6, COALESCE(max(sequence_number), 0) + 1
         FROM lessons
         WHERE course_id = $1
         RETURNING *`,
        [
          courseId,
          input.title,
          input.description ?? '',
          input.content ?? '',
          input.videoUrl ?? null,
          input.estimatedMinutes,
        ],
      );
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async updateLesson(id, input) {
    const result = await pool.query(
      `UPDATE lessons
       SET title = COALESCE($2, title),
           description = COALESCE($3, description),
           content = COALESCE($4, content),
           video_url = COALESCE($5, video_url),
           estimated_minutes = COALESCE($6, estimated_minutes)
       WHERE id = $1
       RETURNING *`,
      [
        id,
        input.title ?? null,
        input.description ?? null,
        input.content ?? null,
        input.videoUrl ?? null,
        input.estimatedMinutes ?? null,
      ],
    );
    return result.rows[0] ?? null;
  },

  async deleteLesson(id) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const courseLookup = await client.query(
        'SELECT course_id FROM lessons WHERE id = $1',
        [id],
      );
      if (courseLookup.rowCount === 0) {
        await client.query('COMMIT');
        return false;
      }
      const courseId = courseLookup.rows[0].course_id;
      const course = await client.query(
        'SELECT is_published FROM courses WHERE id = $1 FOR UPDATE',
        [courseId],
      );
      const lesson = await client.query(
        'SELECT id FROM lessons WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (lesson.rowCount === 0) {
        await client.query('COMMIT');
        return false;
      }
      if (course.rows[0]?.is_published) {
        const remaining = await client.query(
          'SELECT count(*)::int AS total FROM lessons WHERE course_id = $1',
          [courseId],
        );
        if (remaining.rows[0].total === 1) {
          const error = new Error(
            'Unpublish the course before removing its last lesson.',
          );
          error.code = 'LAST_PUBLISHED_LESSON';
          throw error;
        }
      }
      await client.query('DELETE FROM lessons WHERE id = $1', [id]);
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async reorderLessons(courseId, lessonIds) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const current = await client.query(
        `SELECT id, sequence_number
         FROM lessons
         WHERE course_id = $1
         ORDER BY sequence_number
         FOR UPDATE`,
        [courseId],
      );
      const currentIds = new Set(current.rows.map((lesson) => lesson.id));
      if (
        currentIds.size !== lessonIds.length ||
        lessonIds.some((lessonId) => !currentIds.has(lessonId))
      ) {
        const error = new Error(
          'Reorder input must include every course lesson exactly once.',
        );
        error.code = 'LESSON_ORDER_INVALID';
        throw error;
      }

      const offset =
        Math.max(0, ...current.rows.map((lesson) => lesson.sequence_number)) +
        lessonIds.length +
        1;
      await client.query(
        `UPDATE lessons
         SET sequence_number = sequence_number + $2
         WHERE course_id = $1`,
        [courseId, offset],
      );
      for (const [index, lessonId] of lessonIds.entries()) {
        await client.query(
          `UPDATE lessons
           SET sequence_number = $3
           WHERE id = $1 AND course_id = $2`,
          [lessonId, courseId, index + 1],
        );
      }
      await client.query('COMMIT');
      return this.listLessons(courseId, null);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async enroll(studentId, courseId) {
    const result = await pool.query('SELECT enroll_student($1, $2) AS id', [
      studentId,
      courseId,
    ]);
    return this.findEnrollmentById(result.rows[0].id);
  },

  async findEnrollmentById(id) {
    const result = await pool.query('SELECT * FROM enrollments WHERE id = $1', [id]);
    return result.rows[0] ?? null;
  },

  async findEnrollment(studentId, courseId) {
    const result = await pool.query(
      `SELECT * FROM enrollments
       WHERE student_id = $1 AND course_id = $2 AND status <> 'withdrawn'`,
      [studentId, courseId],
    );
    return result.rows[0] ?? null;
  },

  async listEnrollments(studentId) {
    const result = await pool.query(
      `SELECT e.*
       FROM enrollments e
       WHERE e.student_id = $1 AND e.status <> 'withdrawn'
       ORDER BY e.enrolled_at DESC`,
      [studentId],
    );
    return result.rows;
  },

  async getProgress(studentId, courseId) {
    const result = await pool.query(
      `SELECT enrollment_id, completed_lessons, total_lessons,
              progress_percentage, is_complete
       FROM calculate_course_progress($1, $2)`,
      [studentId, courseId],
    );
    return result.rows[0] ?? null;
  },

  async completeLesson(studentId, lessonId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const enrollmentResult = await client.query(
        `SELECT e.id, e.course_id
         FROM enrollments e
         JOIN lessons l ON l.course_id = e.course_id
         WHERE e.student_id = $1
           AND l.id = $2
           AND e.status <> 'withdrawn'
         FOR UPDATE OF e`,
        [studentId, lessonId],
      );
      if (enrollmentResult.rowCount === 0) {
        throw new Error('You must enroll in this course to access its lessons.');
      }
      const enrollment = enrollmentResult.rows[0];
      await client.query(
        `INSERT INTO lesson_progress (enrollment_id, lesson_id)
         VALUES ($1, $2)
         ON CONFLICT (enrollment_id, lesson_id) DO NOTHING`,
        [enrollment.id, lessonId],
      );
      const progress = await client.query(
        `SELECT enrollment_id, completed_lessons, total_lessons,
                progress_percentage, is_complete
         FROM calculate_course_progress($1, $2)`,
        [studentId, enrollment.course_id],
      );
      await client.query(
        `UPDATE enrollments
         SET status = CASE WHEN $2 THEN 'completed' ELSE 'in_progress' END
         WHERE id = $1`,
        [enrollment.id, progress.rows[0].is_complete],
      );
      await client.query('COMMIT');
      return progress.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async create(input) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const category = await client.query(
        'SELECT id FROM categories WHERE id = $1 AND is_active FOR SHARE',
        [input.categoryId],
      );
      if (!category.rowCount) {
        const error = new Error('Select an active course category.');
        error.code = 'INVALID_CATEGORY';
        throw error;
      }
      const result = await client.query(
        `INSERT INTO courses (
           instructor_id, category_id, title, description, difficulty,
           thumbnail_url, estimated_minutes
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          input.instructorId,
          input.categoryId,
          input.title,
          input.description,
          input.difficulty,
          input.thumbnailUrl ?? null,
          input.estimatedMinutes,
        ],
      );
      const course = result.rows[0];

      for (const [index, objective] of input.learningObjectives.entries()) {
        await client.query(
          `INSERT INTO course_objectives (course_id, position, objective)
           VALUES ($1, $2, $3)`,
          [course.id, index + 1, objective],
        );
      }
      for (const prerequisiteId of new Set(input.prerequisiteCourseIds)) {
        if (prerequisiteId === course.id) {
          throw new Error('A course cannot be its own prerequisite.');
        }
        await client.query(
          `INSERT INTO course_prerequisites (course_id, prerequisite_course_id)
           VALUES ($1, $2)`,
          [course.id, prerequisiteId],
        );
      }
      await client.query('COMMIT');
      return this.findById(course.id);
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === 'INVALID_CATEGORY') throw error;
      if (error.code === '23503') {
        throw new Error(
          'The selected category or prerequisite course does not exist.',
          {
            cause: error,
          },
        );
      }
      throw error;
    } finally {
      client.release();
    }
  },
};
