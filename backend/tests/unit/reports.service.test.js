import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockedReportsRepository } = vi.hoisted(() => ({
  mockedReportsRepository: {
    studentDashboard: vi.fn(),
    instructorDashboard: vi.fn(),
    adminDashboard: vi.fn(),
  },
}));

vi.mock('../../src/repositories/reports.repository.js', () => ({
  reportsRepository: mockedReportsRepository,
}));

const { reportsService } = await import('../../src/services/reports.service.js');

describe('reportsService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requires an authenticated student for student dashboard data', async () => {
    await expect(reportsService.studentDashboard(null)).rejects.toMatchObject({
      extensions: { code: 'UNAUTHENTICATED' },
    });
    await expect(
      reportsService.studentDashboard({ id: 'user-1', role: 'instructor' }),
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(mockedReportsRepository.studentDashboard).not.toHaveBeenCalled();
  });

  it('scopes instructor analytics to the authenticated instructor', async () => {
    const user = { id: 'instructor-1', role: 'instructor' };
    mockedReportsRepository.instructorDashboard.mockResolvedValue({});

    await reportsService.instructorDashboard(user);

    expect(mockedReportsRepository.instructorDashboard).toHaveBeenCalledWith(user.id);
  });

  it('restricts platform reports to administrators', async () => {
    await expect(
      reportsService.adminDashboard({ id: 'student-1', role: 'student' }),
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(mockedReportsRepository.adminDashboard).not.toHaveBeenCalled();
  });
});
