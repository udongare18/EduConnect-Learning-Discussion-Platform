import { pool } from '../config/database.js';

export const reportsRepository = {
  async studentDashboard(studentId) {
    const [stats, enrollments] = await Promise.all([
      pool.query('SELECT * FROM student_dashboard_stats($1)', [studentId]),
      pool.query(
        `SELECT e.*
         FROM enrollments e
         WHERE e.student_id = $1 AND e.status <> 'withdrawn'
         ORDER BY e.enrolled_at DESC
         LIMIT 5`,
        [studentId],
      ),
    ]);

    return {
      ...(stats.rows[0] ?? {
        total_enrollments: 0,
        in_progress_courses: 0,
        completed_courses: 0,
        overall_progress: 0,
      }),
      recent_enrollments: enrollments.rows,
    };
  },

  async instructorDashboard(instructorId) {
    const result = await pool.query(
      `SELECT
         count(*)::int AS total_courses,
         count(*) FILTER (WHERE is_published)::int AS published_courses,
         count(*) FILTER (WHERE NOT is_published)::int AS unpublished_courses,
         COALESCE(sum(enrollment_count), 0)::int AS total_enrollments,
         COALESCE(round(avg(average_progress), 2), 0)::numeric
           AS average_completion_percentage,
         COALESCE(jsonb_agg(
           jsonb_build_object(
             'course_id', course_id,
             'course_title', course_title,
             'is_published', is_published,
             'enrollment_count', enrollment_count,
             'completed_enrollments', completed_enrollments,
             'average_progress', average_progress,
             'discussion_posts', discussion_posts,
             'comments', comments
           ) ORDER BY course_title
         ), '[]'::jsonb) AS courses
       FROM instructor_course_analytics($1)`,
      [instructorId],
    );
    return result.rows[0];
  },

  async adminDashboard() {
    const result = await pool.query(
      `SELECT
         (SELECT count(*)::int FROM users) AS total_users,
         (SELECT count(*)::int FROM users u JOIN roles r ON r.id = u.role_id
          WHERE r.name = 'student') AS total_students,
         (SELECT count(*)::int FROM users u JOIN roles r ON r.id = u.role_id
          WHERE r.name = 'instructor') AS total_instructors,
         (SELECT count(*)::int FROM courses) AS total_courses,
         (SELECT count(*)::int FROM enrollments
          WHERE status <> 'withdrawn') AS total_enrollments,
         (SELECT count(*)::int FROM enrollments
          WHERE status = 'completed') AS completed_enrollments,
         (SELECT count(*)::int FROM discussion_posts) AS total_discussion_posts,
         (SELECT count(*)::int FROM discussion_comments) AS total_comments,
         (SELECT count(*)::int FROM post_likes) AS total_likes,
         (SELECT count(*)::int FROM user_follows) AS total_follows`,
    );
    const popularCourses = await pool.query(
      `SELECT course_id, course_title, instructor_id, enrollment_count,
              post_count, popularity_score
       FROM popular_courses(now() - interval '30 days', now(), 5)`,
    );

    return {
      ...result.rows[0],
      popular_courses: popularCourses.rows,
    };
  },
};
