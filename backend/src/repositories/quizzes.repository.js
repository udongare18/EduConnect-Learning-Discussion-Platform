import { pool } from '../config/database.js';

async function questionList(quizId, includeCorrectAnswers = false, database = pool) {
  const result = await database.query(
    `SELECT q.id, q.prompt, q.position, q.marks,
            o.id AS option_id, o.option_text,
            ${includeCorrectAnswers ? 'o.is_correct' : 'false'} AS is_correct
     FROM quiz_questions q
     JOIN quiz_options o ON o.question_id = q.id
     WHERE q.quiz_id = $1
     ORDER BY q.position, o.id`,
    [quizId],
  );
  const questions = new Map();
  for (const row of result.rows) {
    let question = questions.get(row.id);
    if (!question) {
      question = {
        id: row.id,
        prompt: row.prompt,
        position: row.position,
        marks: row.marks,
        options: [],
      };
      questions.set(row.id, question);
    }
    question.options.push({
      id: row.option_id,
      text: row.option_text,
      ...(includeCorrectAnswers ? { is_correct: row.is_correct } : {}),
    });
  }
  return [...questions.values()];
}

export const quizzesRepository = {
  async findByCourse(courseId, includeCorrectAnswers = false) {
    const result = await pool.query('SELECT * FROM quizzes WHERE course_id = $1', [
      courseId,
    ]);
    const quiz = result.rows[0];
    if (!quiz) return null;
    return {
      ...quiz,
      questions: await questionList(quiz.id, includeCorrectAnswers),
    };
  },

  async findById(quizId) {
    const result = await pool.query('SELECT * FROM quizzes WHERE id = $1', [quizId]);
    return result.rows[0] ?? null;
  },

  async save(courseId, input) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const current = await client.query(
        'SELECT id FROM quizzes WHERE course_id = $1 FOR UPDATE',
        [courseId],
      );
      if (current.rowCount) {
        const attempts = await client.query(
          'SELECT 1 FROM quiz_attempts WHERE quiz_id = $1 LIMIT 1',
          [current.rows[0].id],
        );
        if (attempts.rowCount) {
          const error = new Error('A quiz with student attempts can no longer be edited.');
          error.code = 'QUIZ_HAS_ATTEMPTS';
          throw error;
        }
      }

      const quizResult = current.rowCount
        ? await client.query(
            `UPDATE quizzes
             SET title = $2, description = $3, passing_percentage = $4,
                 duration_minutes = $5, is_required = $6
             WHERE id = $1
             RETURNING *`,
            [
              current.rows[0].id,
              input.title,
              input.description,
              input.passingPercentage,
              input.durationMinutes,
              input.isRequired,
            ],
          )
        : await client.query(
            `INSERT INTO quizzes (
               course_id, title, description, passing_percentage,
               duration_minutes, is_required
             )
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
              courseId,
              input.title,
              input.description,
              input.passingPercentage,
              input.durationMinutes,
              input.isRequired,
            ],
          );
      const quiz = quizResult.rows[0];
      await client.query('DELETE FROM quiz_questions WHERE quiz_id = $1', [quiz.id]);
      for (const [position, question] of input.questions.entries()) {
        const questionResult = await client.query(
          `INSERT INTO quiz_questions (quiz_id, prompt, position, marks)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [quiz.id, question.prompt, position + 1, question.marks],
        );
        for (const [optionIndex, optionText] of question.options.entries()) {
          await client.query(
            `INSERT INTO quiz_options (question_id, option_text, is_correct)
             VALUES ($1, $2, $3)`,
            [questionResult.rows[0].id, optionText, optionIndex === question.correctOptionIndex],
          );
        }
      }
      const savedQuiz = {
        ...quiz,
        questions: await questionList(quiz.id, true, client),
      };
      await client.query('COMMIT');
      return savedQuiz;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async delete(quizId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const current = await client.query(
        'SELECT id FROM quizzes WHERE id = $1 FOR UPDATE',
        [quizId],
      );
      if (!current.rowCount) {
        await client.query('COMMIT');
        return false;
      }
      const attempts = await client.query(
        'SELECT 1 FROM quiz_attempts WHERE quiz_id = $1 LIMIT 1',
        [quizId],
      );
      if (attempts.rowCount) {
        const error = new Error('A quiz with student attempts cannot be deleted.');
        error.code = 'QUIZ_HAS_ATTEMPTS';
        throw error;
      }
      await client.query('DELETE FROM quizzes WHERE id = $1', [quizId]);
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async attemptsForStudent(courseId, studentId) {
    const result = await pool.query(
      `SELECT a.*
       FROM quiz_attempts a
       JOIN quizzes q ON q.id = a.quiz_id
       JOIN enrollments e ON e.id = a.enrollment_id
       WHERE q.course_id = $1 AND e.student_id = $2
       ORDER BY a.started_at DESC`,
      [courseId, studentId],
    );
    return result.rows;
  },

  async activeAttempt(quizId, studentId) {
    const result = await pool.query(
      `SELECT a.*
       FROM quiz_attempts a
       JOIN enrollments e ON e.id = a.enrollment_id
       WHERE a.quiz_id = $1 AND e.student_id = $2 AND a.status = 'in_progress'
       ORDER BY a.started_at DESC
       LIMIT 1`,
      [quizId, studentId],
    );
    const attempt = result.rows[0];
    if (!attempt) return null;
    const answers = await pool.query(
      `SELECT question_id, selected_option_id
       FROM quiz_answers
       WHERE attempt_id = $1`,
      [attempt.id],
    );
    return { ...attempt, answers: answers.rows };
  },

  async startAttempt(quizId, studentId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const quizResult = await client.query(
        'SELECT * FROM quizzes WHERE id = $1 FOR UPDATE',
        [quizId],
      );
      const quiz = quizResult.rows[0];
      if (!quiz) {
        const error = new Error('Quiz not found.');
        error.code = 'QUIZ_NOT_FOUND';
        throw error;
      }
      const questionCount = await client.query(
        'SELECT count(*)::int AS total FROM quiz_questions WHERE quiz_id = $1',
        [quizId],
      );
      if (questionCount.rows[0].total === 0) {
        const error = new Error('This quiz has no questions to attempt.');
        error.code = 'QUIZ_EMPTY';
        throw error;
      }
      const enrollmentResult = await client.query(
        `SELECT e.id, e.course_id
         FROM enrollments e
         WHERE e.student_id = $1
           AND e.course_id = $2
           AND e.status <> 'withdrawn'
         FOR UPDATE`,
        [studentId, quiz.course_id],
      );
      if (!enrollmentResult.rowCount) {
        const error = new Error('You must enroll in this course to take its quiz.');
        error.code = 'QUIZ_NOT_ENROLLED';
        throw error;
      }
      const enrollment = enrollmentResult.rows[0];
      const lessons = await client.query(
        `SELECT count(*)::int AS total,
                count(lp.lesson_id)::int AS completed
         FROM lessons l
         LEFT JOIN lesson_progress lp
           ON lp.lesson_id = l.id AND lp.enrollment_id = $2
         WHERE l.course_id = $1`,
        [quiz.course_id, enrollment.id],
      );
      if (
        lessons.rows[0].total === 0 ||
        lessons.rows[0].total !== lessons.rows[0].completed
      ) {
        const error = new Error('Complete all course lessons before starting the quiz.');
        error.code = 'QUIZ_LESSONS_INCOMPLETE';
        throw error;
      }
      const existing = await client.query(
        `SELECT * FROM quiz_attempts
         WHERE quiz_id = $1 AND enrollment_id = $2 AND status = 'in_progress'
         ORDER BY started_at DESC LIMIT 1`,
        [quizId, enrollment.id],
      );
      if (existing.rowCount) {
        await client.query('COMMIT');
        return existing.rows[0];
      }
      const nextNumber = await client.query(
        `SELECT COALESCE(max(attempt_number), 0)::int + 1 AS next_number
         FROM quiz_attempts WHERE quiz_id = $1 AND enrollment_id = $2`,
        [quizId, enrollment.id],
      );
      const result = await client.query(
        `INSERT INTO quiz_attempts (quiz_id, enrollment_id, attempt_number, expires_at)
         VALUES (
           $1, $2, $3,
           CASE WHEN $4::int IS NULL THEN NULL
             ELSE now() + ($4::text || ' minutes')::interval END
         )
         RETURNING *`,
        [quizId, enrollment.id, nextNumber.rows[0].next_number, quiz.duration_minutes],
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

  async saveAnswer(attemptId, studentId, questionId, optionId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const attempt = await client.query(
        `SELECT a.id, a.quiz_id
         FROM quiz_attempts a
         JOIN enrollments e ON e.id = a.enrollment_id
         WHERE a.id = $1
           AND e.student_id = $2
           AND e.status <> 'withdrawn'
           AND a.status = 'in_progress'
         FOR UPDATE OF a`,
        [attemptId, studentId],
      );
      if (!attempt.rowCount) {
        const error = new Error('This answer cannot be saved because the attempt is unavailable or expired.');
        error.code = 'QUIZ_ANSWER_UNAVAILABLE';
        throw error;
      }
      const timeCheck = await client.query(
        `SELECT 1
         FROM quiz_attempts
         WHERE id = $1
           AND (expires_at IS NULL OR clock_timestamp() <= expires_at)`,
        [attemptId],
      );
      if (!timeCheck.rowCount) {
        const error = new Error('This quiz attempt has expired.');
        error.code = 'QUIZ_ANSWER_UNAVAILABLE';
        throw error;
      }
      const result = await client.query(
        `INSERT INTO quiz_answers (attempt_id, question_id, selected_option_id)
         SELECT $1, q.id, o.id
         FROM quiz_questions q
         JOIN quiz_options o ON o.question_id = q.id AND o.id = $3
         WHERE q.id = $2 AND q.quiz_id = $4
         ON CONFLICT (attempt_id, question_id)
         DO UPDATE SET selected_option_id = EXCLUDED.selected_option_id
         RETURNING attempt_id`,
        [attemptId, questionId, optionId, attempt.rows[0].quiz_id],
      );
      if (!result.rowCount) {
        const error = new Error('Select an answer option from this quiz question.');
        error.code = 'QUIZ_ANSWER_UNAVAILABLE';
        throw error;
      }
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  },

  async submitAttempt(attemptId, studentId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const attemptResult = await client.query(
        `SELECT a.*, q.passing_percentage
         FROM quiz_attempts a
         JOIN quizzes q ON q.id = a.quiz_id
         JOIN enrollments e ON e.id = a.enrollment_id
         WHERE a.id = $1 AND e.student_id = $2 AND e.status <> 'withdrawn'
         FOR UPDATE OF a`,
        [attemptId, studentId],
      );
      const attempt = attemptResult.rows[0];
      if (!attempt) {
        const error = new Error('Quiz attempt not found.');
        error.code = 'QUIZ_ATTEMPT_NOT_FOUND';
        throw error;
      }
      if (attempt.status === 'submitted') {
        const error = new Error('This quiz attempt has already been submitted.');
        error.code = 'QUIZ_ALREADY_SUBMITTED';
        throw error;
      }
      const totals = await client.query(
        `SELECT COALESCE(sum(q.marks), 0)::int AS total_marks,
                COALESCE(sum(q.marks) FILTER (WHERE o.is_correct), 0)::int AS score
         FROM quiz_questions q
         LEFT JOIN quiz_answers a
           ON a.attempt_id = $1 AND a.question_id = q.id
         LEFT JOIN quiz_options o
           ON o.id = a.selected_option_id AND o.question_id = q.id
         WHERE q.quiz_id = $2`,
        [attemptId, attempt.quiz_id],
      );
      const { total_marks: totalMarks, score } = totals.rows[0];
      if (totalMarks <= 0) {
        const error = new Error('This quiz has no questions to score.');
        error.code = 'QUIZ_EMPTY';
        throw error;
      }
      const percentage = Math.round((score / totalMarks) * 10000) / 100;
      const result = await client.query(
        `UPDATE quiz_attempts
         SET status = 'submitted', submitted_at = now(), score = $2,
             total_marks = $3, percentage = $4, passed = $5
         WHERE id = $1
         RETURNING *`,
        [attemptId, score, totalMarks, percentage, percentage >= attempt.passing_percentage],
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
};
