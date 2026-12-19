import { z } from 'zod';
import { coursesRepository } from '../repositories/courses.repository.js';
import { discussionsRepository } from '../repositories/discussions.repository.js';
import {
  badInput,
  forbidden,
  notFound,
  unauthenticated,
} from '../utils/graphql-errors.js';

const pageInput = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(20),
});

const postContent = z.object({
  title: z.string().trim().min(1).max(180),
  content: z.string().trim().min(1).max(20_000),
});

function requireUser(user) {
  if (!user) throw unauthenticated();
}

async function canReadCourse(courseId, user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const course = await coursesRepository.findById(courseId);
  if (!course) return false;
  if (user.role === 'instructor' && course.instructor_id === user.id) {
    return true;
  }
  if (user.role === 'student') {
    return Boolean(await coursesRepository.findEnrollment(user.id, courseId));
  }
  return false;
}

async function requireCourseAccess(courseId, user) {
  requireUser(user);
  if (!(await canReadCourse(courseId, user))) {
    throw forbidden('You must enroll in this course to participate in discussions.');
  }
}

async function requirePostAccess(postId, user) {
  requireUser(user);
  const parsedPostId = z.string().uuid().safeParse(postId);
  if (!parsedPostId.success) {
    throw badInput('Discussion post identifier is invalid.');
  }
  const post = await discussionsRepository.findById(parsedPostId.data, user.id);
  if (!post) throw notFound('Discussion post not found.');
  if (!(await canReadCourse(post.course_id, user))) {
    throw forbidden('You must enroll in this course to participate in discussions.');
  }
  return post;
}

async function requireModerator(courseId, user) {
  requireUser(user);
  if (user.role === 'admin') return;
  const course = await coursesRepository.findById(courseId);
  if (user.role !== 'instructor' || course?.instructor_id !== user.id) {
    throw forbidden();
  }
}

export const discussionsService = {
  async list(input, user) {
    const filterSchema = z.object({
      courseId: z.string().uuid(),
      search: z.string().trim().max(160).optional(),
      sort: z.enum(['NEWEST', 'POPULARITY']).default('NEWEST'),
      ...pageInput.shape,
    });
    const parsed = filterSchema.safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    await requireCourseAccess(parsed.data.courseId, user);
    const course = await coursesRepository.findById(parsed.data.courseId);
    if (!course) throw notFound('Course not found.');
    const includeHidden =
      user.role === 'admin' ||
      (user.role === 'instructor' && course.instructor_id === user.id);
    return discussionsRepository.listForCourse({
      ...parsed.data,
      sort: parsed.data.sort,
      viewerId: user.id,
      includeHidden,
    });
  },

  async getById(id, user) {
    const parsed = z.string().uuid().safeParse(id);
    if (!parsed.success) throw badInput('Discussion post identifier is invalid.');
    const post = await requirePostAccess(parsed.data, user);
    if (
      post.status !== 'visible' &&
      user.role !== 'admin' &&
      !(
        user.role === 'instructor' &&
        (await coursesRepository.findById(post.course_id))?.instructor_id === user.id
      )
    ) {
      throw notFound('Discussion post not found.');
    }
    return post;
  },

  async commentsForModeration(postId, user) {
    requireUser(user);
    if (user.role !== 'admin') throw forbidden();
    const post = await requirePostAccess(postId, user);
    return discussionsRepository.commentsByPostIds([post.id], true).then(
      (comments) => comments.filter((comment) => !comment.parent_comment_id),
    );
  },

  async commentRepliesForModeration(parentId, user) {
    requireUser(user);
    if (user.role !== 'admin') throw forbidden();
    return discussionsRepository.commentsByParentIds([parentId], true);
  },

  async feed(page, pageSize, user) {
    requireUser(user);
    if (!['student', 'instructor'].includes(user.role)) throw forbidden();
    const parsed = pageInput.safeParse({ page, pageSize });
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return discussionsRepository.listFeed({
      userId: user.id,
      role: user.role,
      ...parsed.data,
    });
  },

  async moderationQueue(page, pageSize, user) {
    requireUser(user);
    if (user.role !== 'admin') throw forbidden();
    const parsed = pageInput.safeParse({ page, pageSize });
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return discussionsRepository.moderationQueue({
      viewerId: user.id,
      ...parsed.data,
    });
  },

  async create(input, user) {
    requireUser(user);
    if (!['student', 'instructor'].includes(user.role)) throw forbidden();
    const parsed = z
      .object({
        courseId: z.string().uuid(),
        ...postContent.shape,
      })
      .safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    await requireCourseAccess(parsed.data.courseId, user);
    return discussionsRepository.create({
      ...parsed.data,
      authorId: user.id,
    });
  },

  async update(id, input, user) {
    requireUser(user);
    const post = await requirePostAccess(id, user);
    if (post.author_id !== user.id) throw forbidden();
    const parsed = postContent
      .partial()
      .refine((value) => Object.keys(value).length > 0, {
        message: 'Provide a title or content to update.',
      })
      .safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return discussionsRepository.update(id, parsed.data, user.id);
  },

  async delete(id, user) {
    requireUser(user);
    const post = await requirePostAccess(id, user);
    if (post.author_id !== user.id) throw forbidden();
    return discussionsRepository.delete(id, user.id);
  },

  async addComment(input, user) {
    requireUser(user);
    const parsed = z
      .object({
        postId: z.string().uuid(),
        parentCommentId: z.string().uuid().nullable().optional(),
        content: z.string().trim().min(1).max(10_000),
      })
      .safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    const post = await requirePostAccess(parsed.data.postId, user);
    if (post.status !== 'visible') throw forbidden();
    if (parsed.data.parentCommentId) {
      const parent = await discussionsRepository.findCommentById(
        parsed.data.parentCommentId,
      );
      if (!parent || parent.post_id !== post.id || parent.status !== 'visible') {
        throw badInput('Reply to a visible comment in this discussion.');
      }
    }
    return discussionsRepository.createComment({
      ...parsed.data,
      authorId: user.id,
    });
  },

  async updateComment(id, content, user) {
    requireUser(user);
    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) throw badInput('Comment identifier is invalid.');
    const comment = await discussionsRepository.findCommentById(parsedId.data);
    if (!comment) throw notFound('Comment not found.');
    await requirePostAccess(comment.post_id, user);
    if (comment.author_id !== user.id) throw forbidden();
    const parsed = z.string().trim().min(1).max(10_000).safeParse(content);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return discussionsRepository.updateComment(parsedId.data, user.id, parsed.data);
  },

  async deleteComment(id, user) {
    requireUser(user);
    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) throw badInput('Comment identifier is invalid.');
    const comment = await discussionsRepository.findCommentById(parsedId.data);
    if (!comment) throw notFound('Comment not found.');
    await requirePostAccess(comment.post_id, user);
    if (comment.author_id !== user.id) throw forbidden();
    return discussionsRepository.deleteComment(parsedId.data, user.id);
  },

  async like(postId, user, shouldLike) {
    requireUser(user);
    const post = await requirePostAccess(postId, user);
    if (post.status !== 'visible') throw notFound('Discussion post not found.');
    return discussionsRepository.toggleLike(user.id, postId, shouldLike);
  },

  async moderatePost(id, status, user) {
    const post = await requirePostAccess(id, user);
    await requireModerator(post.course_id, user);
    const parsed = z.enum(['VISIBLE', 'HIDDEN', 'REMOVED']).safeParse(status);
    if (!parsed.success) throw badInput('Select a valid moderation status.');
    await discussionsRepository.moderatePost(
      id,
      parsed.data.toLowerCase(),
      user.id,
    );
    return discussionsRepository.findById(id, user.id);
  },

  async moderateComment(id, status, user) {
    requireUser(user);
    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) throw badInput('Comment identifier is invalid.');
    const comment = await discussionsRepository.findCommentById(parsedId.data);
    if (!comment) throw notFound('Comment not found.');
    const post = await requirePostAccess(comment.post_id, user);
    await requireModerator(post.course_id, user);
    const parsed = z.enum(['VISIBLE', 'HIDDEN', 'REMOVED']).safeParse(status);
    if (!parsed.success) throw badInput('Select a valid moderation status.');
    return discussionsRepository.moderateComment(
      parsedId.data,
      parsed.data.toLowerCase(),
      user.id,
    );
  },
};
