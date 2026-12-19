import { z } from 'zod';
import { discussionsRepository } from '../repositories/discussions.repository.js';
import { socialRepository } from '../repositories/social.repository.js';
import {
  badInput,
  forbidden,
  notFound,
  unauthenticated,
} from '../utils/graphql-errors.js';

const pageInput = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(30),
});

function requireUser(user) {
  if (!user) throw unauthenticated();
}

function parseUserId(id) {
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) throw badInput('Learner identifier is invalid.');
  return parsed.data;
}

async function requireLearner(id) {
  const learner = await socialRepository.findLearnerById(id);
  if (!learner) throw notFound('Learner profile not found.');
  return learner;
}

export const socialService = {
  async listLearners(input, user) {
    requireUser(user);
    const parsed = z
      .object({
        search: z.string().trim().max(120).optional(),
        ...pageInput.shape,
      })
      .safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    return socialRepository.listLearners({
      ...parsed.data,
      excludeUserId: user.id,
    });
  },

  async profile(id, user) {
    requireUser(user);
    return requireLearner(parseUserId(id));
  },

  async connections(userId, direction, page, pageSize, viewer) {
    requireUser(viewer);
    const parsedId = parseUserId(userId);
    await requireLearner(parsedId);
    const pagination = pageInput.safeParse({ page, pageSize });
    if (!pagination.success) {
      throw badInput(pagination.error.issues[0].message);
    }
    return socialRepository.listConnections({
      userId: parsedId,
      direction,
      ...pagination.data,
    });
  },

  async suggestions(limit, user) {
    requireUser(user);
    if (user.role !== 'student') throw forbidden();
    const parsed = z.number().int().min(1).max(20).safeParse(limit);
    if (!parsed.success) throw badInput('Suggestion limit must be between 1 and 20.');
    return socialRepository.suggestedLearners(user.id, parsed.data);
  },

  async follow(userId, user, shouldFollow) {
    requireUser(user);
    if (user.role !== 'student') throw forbidden();
    const followedId = parseUserId(userId);
    if (followedId === user.id) {
      throw badInput('You cannot follow yourself.');
    }
    await requireLearner(followedId);
    return shouldFollow
      ? socialRepository.follow(user.id, followedId)
      : socialRepository.unfollow(user.id, followedId);
  },

  async stats(userIds, viewer) {
    return socialRepository.statsByUserIds(userIds, viewer?.id ?? null);
  },

  async recentActivity(learner, viewer) {
    if (!viewer || learner.role !== 'student') return [];
    return discussionsRepository.listLearnerActivity({
      learnerId: learner.id,
      viewerId: viewer.id,
      limit: 10,
    });
  },
};
