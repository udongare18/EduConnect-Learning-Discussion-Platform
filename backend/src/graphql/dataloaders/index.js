import DataLoader from 'dataloader';
import { usersRepository } from '../../repositories/users.repository.js';
import { coursesRepository } from '../../repositories/courses.repository.js';
import { discussionsRepository } from '../../repositories/discussions.repository.js';
import { socialRepository } from '../../repositories/social.repository.js';

export function createDataLoaders(viewerId) {
  return {
    userById: new DataLoader(async (ids) => {
      const users = await usersRepository.findManyByIds(ids);
      const byId = new Map(users.map((user) => [user.id, user]));
      return ids.map((id) => byId.get(id) ?? null);
    }),
    categoryById: new DataLoader(async (ids) => {
      const categories = await coursesRepository.findCategoriesByIds(ids);
      const byId = new Map(categories.map((category) => [category.id, category]));
      return ids.map((id) => byId.get(id) ?? null);
    }),
    courseById: new DataLoader(async (ids) => {
      const courses = await coursesRepository.findCoursesByIds(ids);
      const byId = new Map(courses.map((course) => [course.id, course]));
      return ids.map((id) => byId.get(id) ?? null);
    }),
    objectivesByCourseId: new DataLoader(async (ids) => {
      const rows = await coursesRepository.findObjectivesByCourseIds(ids);
      const byCourseId = new Map(ids.map((id) => [id, []]));
      for (const row of rows) byCourseId.get(row.course_id).push(row.objective);
      return ids.map((id) => byCourseId.get(id));
    }),
    prerequisitesByCourseId: new DataLoader(async (ids) => {
      const rows = await coursesRepository.findPrerequisitesByCourseIds(ids);
      const byCourseId = new Map(ids.map((id) => [id, []]));
      for (const row of rows) byCourseId.get(row.course_id).push(row);
      return ids.map((id) => byCourseId.get(id));
    }),
    rootCommentsByPostId: new DataLoader(async (ids) => {
      const rows = await discussionsRepository.commentsByPostIds(ids);
      const rootsByPostId = new Map(ids.map((id) => [id, []]));
      for (const row of rows) {
        if (row.parent_comment_id === null) {
          rootsByPostId.get(row.post_id).push(row);
        }
      }
      return ids.map((id) => rootsByPostId.get(id));
    }),
    repliesByCommentId: new DataLoader(async (ids) => {
      const rows = await discussionsRepository.commentsByParentIds(ids);
      const repliesByParentId = new Map(ids.map((id) => [id, []]));
      for (const row of rows) {
        repliesByParentId.get(row.parent_comment_id).push(row);
      }
      return ids.map((id) => repliesByParentId.get(id));
    }),
    commentById: new DataLoader(async (ids) => {
      const rows = await discussionsRepository.commentsByIds(ids);
      const byId = new Map(rows.map((row) => [row.id, row]));
      return ids.map((id) => byId.get(id) ?? null);
    }),
    socialStatsByUserId: new DataLoader(async (ids) => {
      const rows = await socialRepository.statsByUserIds(ids, viewerId);
      const byId = new Map(rows.map((row) => [row.id, row]));
      return ids.map((id) => byId.get(id) ?? null);
    }),
  };
}
