import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockedUsersRepository, mockedCoursesRepository } = vi.hoisted(() => ({
  mockedUsersRepository: {
    listForAdmin: vi.fn(),
    updateAdminManagedUser: vi.fn(),
  },
  mockedCoursesRepository: {
    listAllCategories: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
  },
}));

vi.mock('../../src/repositories/users.repository.js', () => ({
  usersRepository: mockedUsersRepository,
}));
vi.mock('../../src/repositories/courses.repository.js', () => ({
  coursesRepository: mockedCoursesRepository,
}));

const { adminService } = await import('../../src/services/admin.service.js');

const admin = { id: 'b6f2064d-5384-41fd-92ba-4de0dad92db4', role: 'admin' };
const userId = 'c3bcab52-c183-4571-96aa-fd8f48f8ea81';

describe('adminService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects user management access for non-administrators', async () => {
    await expect(
      adminService.listUsers({}, { id: userId, role: 'student' }),
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(mockedUsersRepository.listForAdmin).not.toHaveBeenCalled();
  });

  it('does not allow administrators to change their own status or role', async () => {
    await expect(
      adminService.setUserActive(admin.id, false, admin),
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(
      adminService.setUserRole(admin.id, 'STUDENT', admin),
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(mockedUsersRepository.updateAdminManagedUser).not.toHaveBeenCalled();
  });

  it('cannot use user management to grant the administrator role', async () => {
    let error;
    try {
      adminService.setUserRole(userId, 'ADMIN', admin);
    } catch (caught) {
      error = caught;
    }

    expect(error).toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(mockedUsersRepository.updateAdminManagedUser).not.toHaveBeenCalled();
  });

  it('bounds user-management pagination before repository access', async () => {
    await expect(
      adminService.listUsers({ page: 1, pageSize: 101 }, admin),
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(mockedUsersRepository.listForAdmin).not.toHaveBeenCalled();
  });

  it('creates categories from administrator input without built-in category values', async () => {
    mockedCoursesRepository.createCategory.mockImplementation(async (category) => ({
      id: '32ed350a-2d38-4457-85d8-6ab955295b1a',
      ...category,
      is_active: true,
    }));

    await expect(
      adminService.createCategory({ name: '  Data Science  ' }, admin),
    ).resolves.toMatchObject({ name: 'Data Science', slug: 'data-science' });
    expect(mockedCoursesRepository.createCategory).toHaveBeenCalledWith({
      name: 'Data Science',
      slug: 'data-science',
    });
  });

  it('keeps associated categories by deactivating rather than deleting them', async () => {
    mockedCoursesRepository.updateCategory.mockResolvedValue({
      id: userId,
      name: 'Data Science',
      slug: 'data-science',
      is_active: false,
    });
    await expect(
      adminService.updateCategory(userId, { isActive: false }, admin),
    ).resolves.toMatchObject({ is_active: false });
    expect(mockedCoursesRepository.updateCategory).toHaveBeenCalledWith({
      id: userId,
      isActive: false,
    });
  });

  it('rejects category management for non-administrators', async () => {
    await expect(
      adminService.listCategories({ id: userId, role: 'instructor' }),
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(mockedCoursesRepository.listAllCategories).not.toHaveBeenCalled();
  });
});
