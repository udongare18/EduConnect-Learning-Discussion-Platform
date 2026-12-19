import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockedUsersRepository, mockedBcrypt } = vi.hoisted(() => ({
  mockedUsersRepository: {
    create: vi.fn(),
    findByEmail: vi.fn(),
    findById: vi.fn(),
    updateProfile: vi.fn(),
  },
  mockedBcrypt: {
    hash: vi.fn(),
    compare: vi.fn(),
  },
}));

vi.mock('../../src/repositories/users.repository.js', () => ({
  usersRepository: mockedUsersRepository,
}));

vi.mock('bcrypt', () => ({
  default: mockedBcrypt,
}));

const { authService } = await import('../../src/services/auth.service.js');

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET =
      'unit-test-only-secret-with-more-than-thirty-two-characters';
    process.env.INSTRUCTOR_INVITE_CODE = 'test-instructor-invite';
    mockedBcrypt.hash.mockResolvedValue('bcrypt-hash');
  });

  it('rejects a password that does not meet the registration policy', async () => {
    await expect(
      authService.register({
        fullName: 'Taylor Student',
        email: 'taylor@example.edu',
        password: 'weak',
        confirmPassword: 'weak',
        role: 'student',
      }),
    ).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(mockedUsersRepository.create).not.toHaveBeenCalled();
  });

  it('requires an authorized invitation for instructor registration', async () => {
    await expect(
      authService.register({
        fullName: 'Taylor Instructor',
        email: 'taylor@example.edu',
        password: 'ValidPass1!',
        confirmPassword: 'ValidPass1!',
        role: 'instructor',
        invitationCode: 'wrong-code',
      }),
    ).rejects.toMatchObject({
      message: 'A valid instructor invitation code is required.',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(mockedUsersRepository.create).not.toHaveBeenCalled();
  });

  it('normalizes email and never returns the password hash', async () => {
    mockedUsersRepository.create.mockResolvedValue({
      id: '293f4ddb-4134-45de-9a7d-8f38895ba095',
      email: 'taylor@example.edu',
      password_hash: 'must-not-escape',
      full_name: 'Taylor Student',
      role: 'student',
      is_active: true,
    });

    const result = await authService.register({
      fullName: 'Taylor Student',
      email: ' Taylor@Example.EDU ',
      password: 'ValidPass1!',
      confirmPassword: 'ValidPass1!',
      role: 'student',
    });

    expect(mockedUsersRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'taylor@example.edu' }),
    );
    expect(result.token).toEqual(expect.any(String));
    expect(result.user).not.toHaveProperty('password_hash');
  });

  it('returns a generic authentication error for an unknown account', async () => {
    mockedUsersRepository.findByEmail.mockResolvedValue(null);

    await expect(
      authService.login({
        email: 'unknown@example.edu',
        password: 'ValidPass1!',
      }),
    ).rejects.toMatchObject({
      message: 'Your session has expired. Please sign in again.',
      extensions: { code: 'UNAUTHENTICATED' },
    });
  });
});
