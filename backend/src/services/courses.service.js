import { z } from 'zod';
import { coursesRepository } from '../repositories/courses.repository.js';
import {
  badInput,
  conflict,
  forbidden,
  notFound,
  unauthenticated,
} from '../utils/graphql-errors.js';

const httpUrl = z
  .string()
  .url()
  .max(2048)
  .refine((value) => ['http:', 'https:'].includes(new URL(value).protocol));

const videoUrlSchema = httpUrl.refine((value) => {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  const isYoutube =
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host.endsWith('.youtube.com');
  const youtubeId = host === 'youtu.be'
    ? url.pathname.slice(1).split('/')[0]
    : url.searchParams.get('v') ??
      url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1];
  if (isYoutube && /^[A-Za-z0-9_-]{11}$/.test(youtubeId ?? '')) return true;
  const isDirectVideo = /\.(mp4|webm|ogg)$/i.test(url.pathname);
  return !isYoutube && isDirectVideo;
}, 'Use a supported YouTube or direct video URL.');

const createCourseSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().max(10_000),
  categoryId: z.string().uuid(),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']),
  thumbnailUrl: httpUrl.nullable().optional(),
  estimatedMinutes: z.number().int().min(0).max(100_000),
  learningObjectives: z.array(z.string().trim().min(1).max(500)).max(30),
  prerequisiteCourseIds: z.array(z.string().uuid()).max(50),
});

const updateCourseSchema = z
  .object({
    title: z.string().trim().min(1).max(180).optional(),
    description: z.string().trim().max(10_000).optional(),
    categoryId: z.string().uuid().optional(),
    difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
    thumbnailUrl: httpUrl.nullable().optional(),
    estimatedMinutes: z.number().int().min(0).max(100_000).optional(),
    learningObjectives: z.array(z.string().trim().min(1).max(500)).max(30).optional(),
    prerequisiteCourseIds: z.array(z.string().uuid()).max(50).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one course field to update.',
  });

const createLessonSchema = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().trim().min(1).max(3_000),
  content: z.string().max(50_000).default(''),
  videoUrl: videoUrlSchema.nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(10_000),
}).refine(
  (lesson) => Boolean(lesson.content.trim() || lesson.videoUrl),
  'Add written learning content, a supported video URL, or both.',
);

const updateLessonSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().min(1).max(3_000).optional(),
  content: z.string().max(50_000).optional(),
  videoUrl: videoUrlSchema.nullable().optional(),
  estimatedMinutes: z.number().int().min(1).max(10_000).optional(),
}).refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one lesson field to update.',
  });

function assertAuthenticated(user) {
  if (!user) throw unauthenticated();
}

async function assertCourseManager(courseId, user) {
  assertAuthenticated(user);
  const course = await coursesRepository.findById(courseId);
  if (!course) throw notFound('Course not found.');
  if (user.role !== 'admin' && user.id !== course.instructor_id) {
    throw forbidden();
  }
  return course;
}

async function assertLessonManager(lessonId, user) {
  assertAuthenticated(user);
  const lesson = await coursesRepository.findLessonById(lessonId);
  if (!lesson) throw notFound('Lesson not found.');
  if (user.role !== 'admin' && user.id !== lesson.instructor_id) {
    throw forbidden();
  }
  return lesson;
}

export const coursesService = {
  categories() {
    return coursesRepository.listCategories();
  },

  async list(input, user) {
    const filterSchema = z.object({
      search: z.string().trim().max(120).optional(),
      category: z.string().uuid().optional(),
      difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
      sort: z.enum(['NEWEST', 'TITLE', 'POPULARITY']).default('NEWEST'),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(50).default(12),
    });
    const parsed = filterSchema.safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return coursesRepository.list(parsed.data, user);
  },

  async getById(id, user) {
    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) throw badInput('Course identifier is invalid.');
    const course = await coursesRepository.findById(parsedId.data);
    if (!course) return null;
    if (
      !course.is_published &&
      user?.role !== 'admin' &&
      user?.id !== course.instructor_id
    ) {
      return null;
    }
    return course;
  },

  async create(input, user) {
    if (!user) throw unauthenticated();
    if (user.role !== 'instructor' && user.role !== 'admin') {
      throw forbidden();
    }
    const parsed = createCourseSchema.safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    const category = await coursesRepository.findCategoryById(parsed.data.categoryId);
    if (!category?.is_active) {
      throw badInput('Select an active course category.');
    }

    const prerequisiteIds = [...new Set(parsed.data.prerequisiteCourseIds)];
    if (prerequisiteIds.length > 0) {
      const prerequisites =
        await coursesRepository.findPublishedCoursesByIds(prerequisiteIds);
      if (prerequisites.length !== prerequisiteIds.length) {
        throw badInput('One or more prerequisite courses are unavailable.');
      }
    }
    try {
      return await coursesRepository.create({
        ...parsed.data,
        prerequisiteCourseIds: prerequisiteIds,
        difficulty: parsed.data.difficulty.toLowerCase(),
        instructorId: user.id,
      });
    } catch (error) {
      if (error.code === 'INVALID_CATEGORY') throw badInput(error.message);
      throw error;
    }
  },

  async update(id, input, user) {
    const course = await assertCourseManager(id, user);
    const parsed = updateCourseSchema.safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    const changes = { ...parsed.data };
    if (changes.difficulty) changes.difficulty = changes.difficulty.toLowerCase();
    if (changes.categoryId) {
      const category = await coursesRepository.findCategoryById(changes.categoryId);
      if (!category?.is_active) throw badInput('Select an active course category.');
    }
    if (changes.prerequisiteCourseIds) {
      changes.prerequisiteCourseIds = [...new Set(changes.prerequisiteCourseIds)];
      if (changes.prerequisiteCourseIds.includes(course.id)) {
        throw badInput('A course cannot be its own prerequisite.');
      }
      const available = await coursesRepository.findPublishedCoursesByIds(
        changes.prerequisiteCourseIds,
      );
      if (available.length !== changes.prerequisiteCourseIds.length) {
        throw badInput('One or more prerequisite courses are unavailable.');
      }
    }
    let updated;
    try {
      updated = await coursesRepository.update({ ...changes, id });
    } catch (error) {
      if (error.code === 'INVALID_CATEGORY') throw badInput(error.message);
      throw error;
    }
    if (!updated) throw notFound('Course not found.');
    return updated;
  },

  async delete(id, confirmationTitle, user) {
    const course = await assertCourseManager(id, user);
    if (confirmationTitle.trim() !== course.title) {
      throw badInput('Enter the course title to confirm deletion.');
    }
    try {
      return await coursesRepository.delete(id);
    } catch (error) {
      if (error.code === '23503') {
        throw conflict(
          'Courses with enrollments cannot be deleted. Unpublish it instead.',
        );
      }
      throw error;
    }
  },

  async publish(id, isPublished, user) {
    await assertCourseManager(id, user);
    try {
      const course = await coursesRepository.setPublished(id, isPublished, user.id);
      if (!course) throw notFound('Course not found.');
      return course;
    } catch (error) {
      if (error.code === 'COURSE_NEEDS_LESSON') {
        throw badInput(error.message);
      }
      throw error;
    }
  },

  async lessons(courseId, user) {
    const course = await coursesRepository.findById(courseId);
    if (!course) throw notFound('Course not found.');
    if (user?.role === 'admin' || user?.id === course.instructor_id) {
      return coursesRepository.listLessons(courseId, null);
    }
    if (!user || user.role !== 'student') throw forbidden();
    const enrollment = await coursesRepository.findEnrollment(user.id, courseId);
    if (!enrollment) {
      throw forbidden('You must enroll in this course to access its lessons.');
    }
    return coursesRepository.listLessons(courseId, user.id);
  },

  async createLesson(courseId, input, user) {
    await assertCourseManager(courseId, user);
    const parsed = createLessonSchema.safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return coursesRepository.createLesson(courseId, parsed.data);
  },

  async updateLesson(id, input, user) {
    const currentLesson = await assertLessonManager(id, user);
    const parsed = updateLessonSchema.safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    const updatedDescription =
      parsed.data.description ?? currentLesson.description ?? '';
    const updatedDuration =
      parsed.data.estimatedMinutes ?? currentLesson.estimated_minutes;
    if (!updatedDescription.trim()) throw badInput('Enter a lesson description.');
    if (!Number.isInteger(updatedDuration) || updatedDuration < 1) {
      throw badInput('Lesson duration must be at least one minute.');
    }
    const updatedMaterial = {
      content: parsed.data.content ?? currentLesson.content ?? '',
      videoUrl: parsed.data.videoUrl === undefined
        ? currentLesson.video_url
        : parsed.data.videoUrl,
    };
    if (!updatedMaterial.content.trim() && !updatedMaterial.videoUrl) {
      throw badInput('Add written learning content, a supported video URL, or both.');
    }
    const lesson = await coursesRepository.updateLesson(id, parsed.data);
    if (!lesson) throw notFound('Lesson not found.');
    return lesson;
  },

  async deleteLesson(id, user) {
    await assertLessonManager(id, user);
    try {
      return await coursesRepository.deleteLesson(id);
    } catch (error) {
      if (error.code === 'LAST_PUBLISHED_LESSON') {
        throw badInput(error.message);
      }
      throw error;
    }
  },

  async reorderLessons(courseId, lessonIds, user) {
    await assertCourseManager(courseId, user);
    const parsed = z.array(z.string().uuid()).min(1).max(200).safeParse(lessonIds);
    if (!parsed.success || new Set(lessonIds).size !== lessonIds.length) {
      throw badInput('Provide each course lesson exactly once.');
    }
    try {
      return await coursesRepository.reorderLessons(courseId, lessonIds);
    } catch (error) {
      if (error.code === 'LESSON_ORDER_INVALID') {
        throw badInput(error.message);
      }
      throw error;
    }
  },

  async enroll(courseId, user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    const parsedId = z.string().uuid().safeParse(courseId);
    if (!parsedId.success) throw badInput('Course identifier is invalid.');
    try {
      return await coursesRepository.enroll(user.id, parsedId.data);
    } catch (error) {
      if (error.code === '23505') {
        throw conflict('You are already enrolled in this course.');
      }
      if (error.code === 'P0002') {
        throw notFound('Course not found or unpublished.');
      }
      if (error.code === '42501') throw forbidden();
      throw error;
    }
  },

  async myEnrollments(user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    return coursesRepository.listEnrollments(user.id);
  },

  async progress(courseId, user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    const parsedId = z.string().uuid().safeParse(courseId);
    if (!parsedId.success) throw badInput('Course identifier is invalid.');
    return coursesRepository.getProgress(user.id, parsedId.data);
  },

  async completeLesson(lessonId, user) {
    assertAuthenticated(user);
    if (user.role !== 'student') throw forbidden();
    const parsedId = z.string().uuid().safeParse(lessonId);
    if (!parsedId.success) throw badInput('Lesson identifier is invalid.');
    const lesson = await coursesRepository.findLessonById(parsedId.data);
    if (!lesson) throw notFound('Lesson not found.');
    const enrollment = await coursesRepository.findEnrollment(
      user.id,
      lesson.course_id,
    );
    if (!enrollment) {
      throw forbidden('You must enroll in this course to complete its lessons.');
    }
    return coursesRepository.completeLesson(user.id, parsedId.data);
  },

  async enrollmentProgress(enrollment, user) {
    assertAuthenticated(user);
    if (user.id !== enrollment.student_id && user.role !== 'admin') {
      throw forbidden();
    }
    const progress = await coursesRepository.getProgress(
      enrollment.student_id,
      enrollment.course_id,
    );
    return (
      progress ?? {
        enrollment_id: enrollment.id,
        completed_lessons: 0,
        total_lessons: 0,
        progress_percentage: 0,
        is_complete: false,
      }
    );
  },
};
