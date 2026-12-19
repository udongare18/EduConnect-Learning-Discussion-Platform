import { z } from 'zod';
import { usersRepository } from '../repositories/users.repository.js';
import { coursesRepository } from '../repositories/courses.repository.js';
import {
  badInput,
  forbidden,
  notFound,
  unauthenticated,
} from '../utils/graphql-errors.js';

function assertAdmin(user) {
  if (!user) throw unauthenticated();
  if (user.role !== 'admin') throw forbidden();
}

function parseUserId(userId) {
  const parsed = z.string().uuid().safeParse(userId);
  if (!parsed.success) throw badInput('User identifier is invalid.');
  return parsed.data;
}

function categorySlug(name) {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function updateManagedUser(userId, actor, changes) {
  assertAdmin(actor);
  const parsedId = parseUserId(userId);
  if (parsedId === actor.id) {
    throw badInput('You cannot change your own account role or status.');
  }

  try {
    const user = await usersRepository.updateAdminManagedUser({
      userId: parsedId,
      actorId: actor.id,
      ...changes,
    });
    if (!user) throw notFound('User not found.');
    return user;
  } catch (error) {
    if (error.code === 'LAST_ACTIVE_ADMIN') {
      throw badInput('The last active administrator cannot be removed.');
    }
    if (error.code === 'INSTRUCTOR_OWNS_COURSES') {
      throw badInput('Reassign this instructor courses before changing their role.');
    }
    throw error;
  }
}

export const adminService = {
  async listCategories(user) {
    assertAdmin(user);
    return coursesRepository.listAllCategories();
  },

  async createCategory(input, user) {
    assertAdmin(user);
    const parsed = z.object({ name: z.string().trim().min(1).max(100) }).safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    const slug = categorySlug(parsed.data.name);
    if (!slug) throw badInput('Category name must contain letters or numbers.');
    try {
      return await coursesRepository.createCategory({
        name: parsed.data.name,
        slug,
      });
    } catch (error) {
      if (error.code === '23505') {
        throw badInput('A category with this name already exists.');
      }
      throw error;
    }
  },

  async updateCategory(id, input, user) {
    assertAdmin(user);
    const parsedId = z.string().uuid().safeParse(id);
    if (!parsedId.success) throw badInput('Category identifier is invalid.');
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(100).optional(),
        isActive: z.boolean().optional(),
      })
      .refine((value) => Object.keys(value).length > 0, {
        message: 'Provide a category name or status to update.',
      })
      .safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);
    const changes = {
      ...parsed.data,
      ...(parsed.data.name ? { slug: categorySlug(parsed.data.name) } : {}),
    };
    if (changes.slug === '') throw badInput('Category name must contain letters or numbers.');
    try {
      const category = await coursesRepository.updateCategory({
        id: parsedId.data,
        ...changes,
      });
      if (!category) throw notFound('Category not found.');
      return category;
    } catch (error) {
      if (error.code === '23505') {
        throw badInput('A category with this name already exists.');
      }
      throw error;
    }
  },

  async listUsers(input = {}, user) {
    assertAdmin(user);
    const parsed = z
      .object({
        search: z.string().trim().max(120).optional(),
        role: z.enum(['STUDENT', 'INSTRUCTOR', 'ADMIN']).optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(1).max(100).default(25),
      })
      .safeParse(input);
    if (!parsed.success) throw badInput(parsed.error.issues[0].message);

    return usersRepository.listForAdmin({
      ...parsed.data,
      role: parsed.data.role?.toLowerCase(),
    });
  },

  setUserActive(userId, isActive, user) {
    if (typeof isActive !== 'boolean') {
      throw badInput('Account status must be active or inactive.');
    }
    return updateManagedUser(userId, user, { isActive });
  },

  setUserRole(userId, role, user) {
    const parsedRole = z.enum(['STUDENT', 'INSTRUCTOR']).safeParse(role);
    if (!parsedRole.success) throw badInput('Select a valid account role.');
    return updateManagedUser(userId, user, {
      role: parsedRole.data.toLowerCase(),
    });
  },
};
