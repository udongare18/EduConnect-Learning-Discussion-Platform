import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { testPool } from './setup.js';

let client;
let studentId;
let instructorId;
let courseId;
let categoryId;
let lessonIds;

async function createUser(role, email) {
  const result = await client.query(
    `INSERT INTO users (role_id, email, password_hash, full_name)
     SELECT id, $2, 'test-hash', $3 FROM roles WHERE name = $1
     RETURNING id`,
    [role, email, `${role} integration user`],
  );
  return result.rows[0].id;
}

async function createCourse({ published = true, withLessons = true } = {}) {
  const result = await client.query(
    `INSERT INTO courses (
       instructor_id, category_id, title, description, difficulty, is_published
     )
     VALUES ($1, $2, $3, 'Integration fixture', 'beginner', $4)
     RETURNING id`,
    [instructorId, categoryId, `Course ${randomUUID()}`, published],
  );
  const id = result.rows[0].id;
  const lessons = [];
  if (withLessons) {
    const lesson = await client.query(
      `INSERT INTO lessons (course_id, title, sequence_number)
       VALUES ($1, 'Lesson one', 1)
       RETURNING id`,
      [id],
    );
    lessons.push(lesson.rows[0].id);
  }
  return { id, lessons };
}

beforeEach(async () => {
  client = await testPool.connect();
  await client.query('BEGIN');
  await client.query(
    `INSERT INTO roles (name) VALUES ('student'), ('instructor'), ('admin')
     ON CONFLICT (name) DO NOTHING`,
  );
  const category = await client.query(
    `INSERT INTO categories (name, slug)
     VALUES ($1, $2)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [`Test ${randomUUID()}`, `test-${randomUUID()}`],
  );
  categoryId = category.rows[0].id;
  studentId = await createUser('student', `student-${randomUUID()}@test.local`);
  instructorId = await createUser(
    'instructor',
    `instructor-${randomUUID()}@test.local`,
  );
  const course = await createCourse();
  courseId = course.id;
  lessonIds = course.lessons;
});

afterEach(async () => {
  try {
    await client.query('ROLLBACK');
  } finally {
    client.release();
  }
});

describe('PostgreSQL constraints and business functions', () => {
  it('prevents duplicate normalized emails and self-follow relationships', async () => {
    const email = `student-${randomUUID()}@test.local`;
    await createUser('student', email);

    await client.query('SAVEPOINT duplicate_email');
    let duplicateError;
    try {
      await client.query(
        `INSERT INTO users (role_id, email, password_hash, full_name)
         SELECT id, $1, 'test-hash', 'Duplicate' FROM roles WHERE name = 'student'`,
        [email],
      );
    } catch (error) {
      duplicateError = error;
    }
    await client.query('ROLLBACK TO SAVEPOINT duplicate_email');
    await client.query('RELEASE SAVEPOINT duplicate_email');
    expect(duplicateError).toMatchObject({ code: '23505' });

    await client.query('SAVEPOINT normalized_email');
    let normalizationError;
    try {
      await client.query(
        `INSERT INTO users (role_id, email, password_hash, full_name)
         SELECT id, $1, 'test-hash', 'Unnormalized' FROM roles WHERE name = 'student'`,
        [email.toUpperCase()],
      );
    } catch (error) {
      normalizationError = error;
    }
    await client.query('ROLLBACK TO SAVEPOINT normalized_email');
    await client.query('RELEASE SAVEPOINT normalized_email');
    expect(normalizationError).toMatchObject({ code: '23514' });

    await expect(
      client.query(
        'INSERT INTO user_follows (follower_id, followed_id) VALUES ($1, $1)',
        [studentId],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('uses the database enrollment function and rejects duplicate enrollments', async () => {
    const first = await client.query(
      'SELECT enroll_student($1, $2) AS id',
      [studentId, courseId],
    );
    expect(first.rows[0].id).toBeTruthy();

    await expect(
      client.query('SELECT enroll_student($1, $2)', [studentId, courseId]),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('prevents duplicate lesson completion records', async () => {
    const enrollment = await client.query(
      'SELECT enroll_student($1, $2) AS id',
      [studentId, courseId],
    );
    const progressValues = [enrollment.rows[0].id, lessonIds[0]];
    await client.query(
      'INSERT INTO lesson_progress (enrollment_id, lesson_id) VALUES ($1, $2)',
      progressValues,
    );

    await client.query('SAVEPOINT duplicate_completion');
    let duplicateError;
    try {
      await client.query(
        'INSERT INTO lesson_progress (enrollment_id, lesson_id) VALUES ($1, $2)',
        progressValues,
      );
    } catch (error) {
      duplicateError = error;
    }
    await client.query('ROLLBACK TO SAVEPOINT duplicate_completion');
    await client.query('RELEASE SAVEPOINT duplicate_completion');
    expect(duplicateError).toMatchObject({ code: '23505' });
  });

  it('calculates progress and safely handles courses without lessons', async () => {
    await client.query('SELECT enroll_student($1, $2)', [studentId, courseId]);
    await client.query(
      'INSERT INTO lesson_progress (enrollment_id, lesson_id) VALUES ((SELECT id FROM enrollments WHERE student_id=$1 AND course_id=$2), $3)',
      [studentId, courseId, lessonIds[0]],
    );
    const progress = await client.query(
      'SELECT * FROM calculate_course_progress($1, $2)',
      [studentId, courseId],
    );
    expect(progress.rows[0]).toMatchObject({
      completed_lessons: '1',
      total_lessons: '1',
      progress_percentage: '100.00',
      is_complete: true,
    });

    const emptyCourse = await createCourse({ withLessons: false });
    await client.query('SELECT enroll_student($1, $2)', [studentId, emptyCourse.id]);
    const emptyProgress = await client.query(
      'SELECT * FROM calculate_course_progress($1, $2)',
      [studentId, emptyCourse.id],
    );
    expect(emptyProgress.rows[0]).toMatchObject({
      completed_lessons: '0',
      total_lessons: '0',
      progress_percentage: '0',
      is_complete: false,
    });
  });

  it('refreshes enrollment completion status when lesson counts change', async () => {
    await client.query('SELECT enroll_student($1, $2)', [studentId, courseId]);
    await client.query(
      'INSERT INTO lesson_progress (enrollment_id, lesson_id) VALUES ((SELECT id FROM enrollments WHERE student_id=$1 AND course_id=$2), $3)',
      [studentId, courseId, lessonIds[0]],
    );
    const completed = await client.query(
      'SELECT status FROM enrollments WHERE student_id=$1 AND course_id=$2',
      [studentId, courseId],
    );
    expect(completed.rows[0].status).toBe('completed');

    const second = await client.query(
      `INSERT INTO lessons (course_id, title, sequence_number)
       VALUES ($1, 'New lesson', 2)
       RETURNING id`,
      [courseId],
    );
    let status = await client.query(
      'SELECT status FROM enrollments WHERE student_id=$1 AND course_id=$2',
      [studentId, courseId],
    );
    expect(status.rows[0].status).toBe('in_progress');

    await client.query('DELETE FROM lessons WHERE id=$1', [second.rows[0].id]);
    status = await client.query(
      'SELECT status FROM enrollments WHERE student_id=$1 AND course_id=$2',
      [studentId, courseId],
    );
    expect(status.rows[0].status).toBe('completed');

    await client.query(
      `DELETE FROM lesson_progress
       WHERE enrollment_id = (SELECT id FROM enrollments WHERE student_id=$1 AND course_id=$2)
         AND lesson_id = $3`,
      [studentId, courseId, lessonIds[0]],
    );
    status = await client.query(
      'SELECT status FROM enrollments WHERE student_id=$1 AND course_id=$2',
      [studentId, courseId],
    );
    expect(status.rows[0].status).toBe('in_progress');
  });

  it('keeps report counts correct when courses contain multiple lessons', async () => {
    await client.query(
      `INSERT INTO lessons (course_id, title, sequence_number)
       VALUES ($1, 'Second lesson', 2)`,
      [courseId],
    );
    await client.query('SELECT enroll_student($1, $2)', [studentId, courseId]);
    const summary = await client.query(
      'SELECT enrollment_count, lesson_count FROM course_enrollment_summary WHERE course_id=$1',
      [courseId],
    );
    expect(summary.rows[0]).toMatchObject({
      enrollment_count: 1,
      lesson_count: 2,
    });

    const popular = await client.query(
      `SELECT course_id, enrollment_count
       FROM popular_courses(now() - interval '1 day', now(), 10)
       WHERE course_id = $1`,
      [courseId],
    );
    expect(popular.rows[0]).toMatchObject({
      course_id: courseId,
      enrollment_count: '1',
    });
  });

  it('supports the enrollment report procedure with allow-listed sorting', async () => {
    await client.query('SELECT enroll_student($1, $2)', [studentId, courseId]);
    await client.query(
      'CALL generate_course_enrollment_report($1, $2, $3, $4)',
      [
        new Date('2000-01-01T00:00:00Z'),
        new Date(),
        'ENROLLMENTS',
        'educonnect_report_cursor',
      ],
    );
    const report = await client.query('FETCH ALL FROM educonnect_report_cursor');
    expect(report.rows.some((row) => row.course_id === courseId)).toBe(true);
    await client.query('CLOSE educonnect_report_cursor');
  });

  it('requires a passing required quiz before marking course progress complete', async () => {
    const enrollment = await client.query(
      'SELECT enroll_student($1, $2) AS id',
      [studentId, courseId],
    );
    const enrollmentId = enrollment.rows[0].id;
    await client.query(
      'INSERT INTO lesson_progress (enrollment_id, lesson_id) VALUES ($1, $2)',
      [enrollmentId, lessonIds[0]],
    );
    const quiz = await client.query(
      `INSERT INTO quizzes (course_id, title, is_required)
       VALUES ($1, 'Required check', true)
       RETURNING id`,
      [courseId],
    );
    const question = await client.query(
      `INSERT INTO quiz_questions (quiz_id, prompt, position, marks)
       VALUES ($1, 'Which answer is correct?', 1, 2)
       RETURNING id`,
      [quiz.rows[0].id],
    );
    const correctOption = await client.query(
      `INSERT INTO quiz_options (question_id, option_text, is_correct)
       VALUES ($1, 'Correct', true)
       RETURNING id`,
      [question.rows[0].id],
    );
    await client.query(
      `INSERT INTO quiz_options (question_id, option_text)
       VALUES ($1, 'Other one'), ($1, 'Other two'), ($1, 'Other three')`,
      [question.rows[0].id],
    );

    let progress = await client.query(
      'SELECT is_complete FROM calculate_course_progress($1, $2)',
      [studentId, courseId],
    );
    expect(progress.rows[0].is_complete).toBe(false);

    const attempt = await client.query(
      `INSERT INTO quiz_attempts (quiz_id, enrollment_id, attempt_number)
       VALUES ($1, $2, 1)
       RETURNING id`,
      [quiz.rows[0].id, enrollmentId],
    );
    await client.query(
      `INSERT INTO quiz_answers (attempt_id, question_id, selected_option_id)
       VALUES ($1, $2, $3)`,
      [attempt.rows[0].id, question.rows[0].id, correctOption.rows[0].id],
    );
    await client.query(
      `UPDATE quiz_attempts
       SET status = 'submitted', submitted_at = now(), score = 2,
           total_marks = 2, percentage = 100, passed = true
       WHERE id = $1`,
      [attempt.rows[0].id],
    );

    progress = await client.query(
      'SELECT is_complete FROM calculate_course_progress($1, $2)',
      [studentId, courseId],
    );
    const enrollmentStatus = await client.query(
      'SELECT status FROM enrollments WHERE id = $1',
      [enrollmentId],
    );
    expect(progress.rows[0].is_complete).toBe(true);
    expect(enrollmentStatus.rows[0].status).toBe('completed');
  });

  it('prevents selecting an answer option from a different quiz question', async () => {
    await client.query(
      `INSERT INTO quizzes (course_id, title)
       VALUES ($1, 'Answer ownership check')`,
      [courseId],
    );
    const first = await client.query(
      `INSERT INTO quiz_questions (quiz_id, prompt, position, marks)
       SELECT id, 'First', 1, 1 FROM quizzes
       WHERE course_id = $1
       RETURNING id`,
      [courseId],
    );
    const second = await client.query(
      `INSERT INTO quiz_questions (quiz_id, prompt, position, marks)
       SELECT id, 'Second', 2, 1 FROM quizzes
       WHERE course_id = $1
       RETURNING id`,
      [courseId],
    );
    const option = await client.query(
      `INSERT INTO quiz_options (question_id, option_text, is_correct)
       VALUES ($1, 'First option', true)
       RETURNING id`,
      [first.rows[0].id],
    );
    const enrollment = await client.query(
      'SELECT enroll_student($1, $2) AS id',
      [studentId, courseId],
    );
    const attempt = await client.query(
      `INSERT INTO quiz_attempts (quiz_id, enrollment_id, attempt_number)
       SELECT q.id, $2, 1 FROM quizzes q WHERE q.course_id = $1
       RETURNING id`,
      [courseId, enrollment.rows[0].id],
    );
    await expect(
      client.query(
        `INSERT INTO quiz_answers (attempt_id, question_id, selected_option_id)
         VALUES ($1, $2, $3)`,
        [attempt.rows[0].id, second.rows[0].id, option.rows[0].id],
      ),
    ).rejects.toMatchObject({ code: '23503' });
  });
});
