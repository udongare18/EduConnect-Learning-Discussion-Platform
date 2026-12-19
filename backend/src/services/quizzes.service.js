import { z } from 'zod';
import { coursesRepository } from '../repositories/courses.repository.js';
import { quizzesRepository } from '../repositories/quizzes.repository.js';
import {
  badInput,
  conflict,
  forbidden,
  notFound,
  unauthenticated,
} from '../utils/graphql-errors.js';

const uuid = z.string().uuid();

const quizInputSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(5000).default(''),
  passingPercentage: z.number().int().min(1).max(100),
  durationMinutes: z.number().int().min(1).max(600).nullable().optional(),
  isRequired: z.boolean(),
  questions: z
    .array(
      z.object({
        prompt: z.string().trim().min(1).max(3000),
        options: z.array(z.string().trim().min(1).max(500)).length(4),
        correctOptionIndex: z.number().int().min(0).max(3),
        marks: z.number().int().min(1).max(1000),
      }),
    )
    .min(1)
    .max(100),
});

function assertAuthenticated(user) {
  if (!user) throw unauthenticated();
}

async function assertCourseManager(courseId, user) {
  assertAuthenticated(user);
  const course = await coursesRepository.findById(courseId);
  if (!course) throw notFound('Course not found.');
  if (user.role !== 'admin' && user.id !== course.instructor_id) throw forbidden();
  return course;
}

async function mapQuizError(action) {
  try {
    return await action();
  } catch (error) {
    if (error.code === 'QUIZ_HAS_ATTEMPTS') throw conflict(error.message);
    if (error.code === 'QUIZ_NOT_FOUND') throw notFound(error.message);
    if (error.code === 'QUIZ_NOT_ENROLLED') throw forbidden(error.message);
    if (
      error.code === 'QUIZ_LESSONS_INCOMPLETE' ||
      error.code === 'QUIZ_ANSWER_UNAVAILABLE' ||
      error.code === 'QUIZ_ALREADY_SUBMITTED' ||
      error.code === 'QUIZ_EMPTY'
    ) {
      throw badInput(error.message);
    }
    if (error.code === 'QUIZ_ATTEMPT_NOT_FOUND') throw notFound(error.message);
    throw error;
  }
}

export const quizzesService = {
  async forStudent(courseId, user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    const parsedId = uuid.safeParse(courseId);
    if (!parsedId.success) throw badInput('Course identifier is invalid.');
    const enrollment = await coursesRepository.findEnrollment(user.id, parsedId.data);
    if (!enrollment) throw forbidden('Enroll in this course to access its quiz.');
    const quiz = await quizzesRepository.findByCourse(parsedId.data);
    if (!quiz) return null;
    const [activeAttempt, attempts] = await Promise.all([
      quizzesRepository.activeAttempt(quiz.id, user.id),
      quizzesRepository.attemptsForStudent(parsedId.data, user.id),
    ]);
    return { ...quiz, activeAttempt, attempts };
  },

  async forManagement(courseId, user) {
    await assertCourseManager(courseId, user);
    const parsedId = uuid.safeParse(courseId);
    if (!parsedId.success) throw badInput('Course identifier is invalid.');
    return quizzesRepository.findByCourse(parsedId.data, true);
  },

  async save(courseId, input, user) {
    await assertCourseManager(courseId, user);
    const parsedId = uuid.safeParse(courseId);
    if (!parsedId.success) throw badInput('Course identifier is invalid.');
    const parsed = quizInputSchema.safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return mapQuizError(() => quizzesRepository.save(parsedId.data, {
      ...parsed.data,
      durationMinutes: parsed.data.durationMinutes ?? null,
    }));
  },

  async delete(courseId, user) {
    await assertCourseManager(courseId, user);
    const parsedId = uuid.safeParse(courseId);
    if (!parsedId.success) throw badInput('Course identifier is invalid.');
    const quiz = await quizzesRepository.findByCourse(parsedId.data);
    if (!quiz) throw notFound('Quiz not found.');
    return mapQuizError(async () => {
      const deleted = await quizzesRepository.delete(quiz.id);
      if (!deleted) throw notFound('Quiz not found.');
      return true;
    });
  },

  async start(quizId, user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    const parsedId = uuid.safeParse(quizId);
    if (!parsedId.success) throw badInput('Quiz identifier is invalid.');
    return mapQuizError(() => quizzesRepository.startAttempt(parsedId.data, user.id));
  },

  async saveAnswer(input, user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    const parsed = z
      .object({ attemptId: uuid, questionId: uuid, optionId: uuid })
      .safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return mapQuizError(() =>
      quizzesRepository.saveAnswer(
        parsed.data.attemptId,
        user.id,
        parsed.data.questionId,
        parsed.data.optionId,
      ),
    );
  },

  async submit(attemptId, user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    const parsedId = uuid.safeParse(attemptId);
    if (!parsedId.success) throw badInput('Quiz attempt identifier is invalid.');
    return mapQuizError(() =>
      quizzesRepository.submitAttempt(parsedId.data, user.id),
    );
  },
};
