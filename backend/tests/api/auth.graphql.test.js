import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const {
  mockedUsersRepository,
  mockedCoursesRepository,
  mockedQuizzesRepository,
} = vi.hoisted(() => ({
  mockedUsersRepository: {
    create: vi.fn(),
    findByEmail: vi.fn(),
    findById: vi.fn(),
    findManyByIds: vi.fn(),
    updateProfile: vi.fn(),
  },
  mockedCoursesRepository: {
    list: vi.fn(),
    findEnrollment: vi.fn(),
  },
  mockedQuizzesRepository: {
    findByCourse: vi.fn(),
    activeAttempt: vi.fn(),
    attemptsForStudent: vi.fn(),
  },
}));

vi.mock('../../src/repositories/users.repository.js', () => ({
  usersRepository: mockedUsersRepository,
}));
vi.mock('../../src/repositories/courses.repository.js', () => ({
  coursesRepository: mockedCoursesRepository,
}));
vi.mock('../../src/repositories/quizzes.repository.js', () => ({
  quizzesRepository: mockedQuizzesRepository,
}));

const { createApp } = await import('../../src/app.js');
let app;

beforeAll(async () => {
  process.env.JWT_SECRET = 'api-test-only-secret-with-more-than-thirty-two-characters';
  process.env.NODE_ENV = 'test';
  process.env.FRONTEND_URL = 'http://localhost:5173';
  app = await createApp();
});

afterAll(async () => {
  await app.locals.apollo.stop();
});

describe('GraphQL authentication boundary', () => {
  it('rejects invalid registration input before repository access', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          mutation Register($input: RegisterInput!) {
            register(input: $input) { token }
          }
        `,
        variables: {
          input: {
            fullName: 'Taylor Student',
            email: 'taylor@example.edu',
            password: 'weak',
            confirmPassword: 'weak',
            role: 'STUDENT',
          },
        },
      });

    expect(response.status).toBe(200);
    expect(response.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(mockedUsersRepository.create).not.toHaveBeenCalled();
  });

  it('protects profile updates when no verified JWT is present', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          mutation UpdateProfile($input: UpdateProfileInput!) {
            updateProfile(input: $input) { id }
          }
        `,
        variables: { input: { bio: 'A learner' } },
      });

    expect(response.status).toBe(200);
    expect(response.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    expect(mockedUsersRepository.updateProfile).not.toHaveBeenCalled();
  });

  it('keeps the health query available without authentication', async () => {
    const response = await request(app).post('/graphql').send({ query: '{ health }' });

    expect(response.status).toBe(200);
    expect(response.body.data.health).toBe('ok');
  });

  it('does not expose instructor answer-key fields in the student quiz schema', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          query StudentQuiz($courseId: ID!) {
            studentQuiz(courseId: $courseId) {
              questions { options { id text isCorrect } }
            }
          }
        `,
        variables: { courseId: '89b02701-2eae-4a5b-aac3-b87e948064aa' },
      });

    expect(response.status).toBe(400);
    expect(response.body.errors[0].message).toContain(
      'Cannot query field "isCorrect" on type "QuizOption"',
    );
    expect(mockedQuizzesRepository.findByCourse).not.toHaveBeenCalled();
  });

  it('requires enrollment before returning student quiz content', async () => {
    const studentId = 'c0d47394-f6f6-4f82-b607-3a66da2b1049';
    mockedUsersRepository.findById.mockResolvedValue({
      id: studentId,
      role: 'student',
      is_active: true,
    });
    mockedCoursesRepository.findEnrollment.mockResolvedValue(null);
    const token = jwt.sign(
      { sub: studentId },
      process.env.JWT_SECRET,
      { issuer: 'educonnect', audience: 'educonnect-web', expiresIn: '15m' },
    );

    const response = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${token}`)
      .send({
        query: `
          query StudentQuiz($courseId: ID!) {
            studentQuiz(courseId: $courseId) { id }
          }
        `,
        variables: { courseId: '89b02701-2eae-4a5b-aac3-b87e948064aa' },
      });

    expect(response.status).toBe(200);
    expect(response.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(mockedQuizzesRepository.findByCourse).not.toHaveBeenCalled();
  });

  it('registers a learner without returning authentication secrets', async () => {
    mockedUsersRepository.create.mockResolvedValue({
      id: 'b37916a7-1886-4d08-9b96-df3dd3ef1aa1',
      email: 'taylor@example.edu',
      full_name: 'Taylor Student',
      role: 'student',
      is_active: true,
      bio: '',
      institution: '',
      program: '',
      password_hash: 'must-not-be-returned',
    });

    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          mutation Register($input: RegisterInput!) {
            register(input: $input) {
              token
              user { id email fullName role }
            }
          }
        `,
        variables: {
          input: {
            fullName: 'Taylor Student',
            email: ' Taylor@Example.edu ',
            password: 'StrongPass1!',
            confirmPassword: 'StrongPass1!',
            role: 'STUDENT',
          },
        },
      });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.register.token).toBeTruthy();
    expect(response.body.data.register.user).not.toHaveProperty('password_hash');
    expect(mockedUsersRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'taylor@example.edu', role: 'student' }),
    );
  });

  it('authenticates a learner through the GraphQL login mutation', async () => {
    const passwordHash = await bcrypt.hash('StrongPass1!', 4);
    mockedUsersRepository.findByEmail.mockResolvedValue({
      id: 'b37916a7-1886-4d08-9b96-df3dd3ef1aa1',
      email: 'taylor@example.edu',
      full_name: 'Taylor Student',
      role: 'student',
      is_active: true,
      bio: '',
      institution: '',
      program: '',
      password_hash: passwordHash,
    });

    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          mutation Login($input: LoginInput!) {
            login(input: $input) { token user { id fullName role } }
          }
        `,
        variables: {
          input: { email: 'TAYLOR@example.edu', password: 'StrongPass1!' },
        },
      });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.login.token).toBeTruthy();
    expect(response.body.data.login.user.role).toBe('STUDENT');
  });

  it('returns published course data for the landing-page popularity query', async () => {
    mockedCoursesRepository.list.mockResolvedValue({
      nodes: [
        {
          id: '814b2573-75f0-4e68-a72e-e4d8f9ba8539',
          title: 'Programming Concepts with JavaScript',
          difficulty: 'beginner',
          enrollment_count: 1,
          lesson_count: 3,
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 3,
    });

    const response = await request(app)
      .post('/graphql')
      .send({
        query: `
          query LandingCourses($filter: CourseFilterInput) {
            courses(filter: $filter) {
              nodes { id title difficulty enrollmentCount lessonCount }
              totalCount
            }
          }
        `,
        variables: {
          filter: { sort: 'POPULARITY', page: 1, pageSize: 3 },
        },
      });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data.courses.nodes[0]).toMatchObject({
      title: 'Programming Concepts with JavaScript',
      difficulty: 'BEGINNER',
      enrollmentCount: 1,
      lessonCount: 3,
    });
    expect(mockedCoursesRepository.list).toHaveBeenCalledWith(
      { sort: 'POPULARITY', page: 1, pageSize: 3 },
      null,
    );
  });

  it('allows both local Vite hostnames in development CORS', async () => {
    const response = await request(app)
      .options('/graphql')
      .set('Origin', 'http://127.0.0.1:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(
      'http://127.0.0.1:5173',
    );
  });

  it('lets Apollo Sandbox use its landing-page CSP in development', async () => {
    const response = await request(app)
      .get('/graphql')
      .set('Accept', 'text/html');

    expect(response.status).toBe(200);
    expect(response.text).toContain('embeddable-sandbox.cdn.apollographql.com');
    expect(response.headers['content-security-policy']).toBeUndefined();
  });
});
