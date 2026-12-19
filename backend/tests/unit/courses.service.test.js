import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockedCoursesRepository } = vi.hoisted(() => ({
  mockedCoursesRepository: {
    findById: vi.fn(),
    findLessonById: vi.fn(),
    findCategoryById: vi.fn(),
    create: vi.fn(),
    createLesson: vi.fn(),
    updateLesson: vi.fn(),
    list: vi.fn(),
  },
}));

vi.mock('../../src/repositories/courses.repository.js', () => ({
  coursesRepository: mockedCoursesRepository,
}));

const { coursesService } = await import('../../src/services/courses.service.js');

const courseId = '93e14388-dcdb-48db-bc6d-2b89e3fcfc7a';
const instructor = { id: '601f2a58-e7ea-4ba7-9fc5-3cd089f23fdc', role: 'instructor' };
const categoryId = '0ec977be-c76a-40e0-9c2a-a71f4da1ad82';

describe('coursesService learning content validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedCoursesRepository.findById.mockResolvedValue({
      id: courseId,
      instructor_id: instructor.id,
    });
  });

  it('accepts a text-only lesson with a required description and positive duration', async () => {
    mockedCoursesRepository.createLesson.mockResolvedValue({ id: 'lesson-id' });

    await expect(
      coursesService.createLesson(
        courseId,
        {
          title: 'Reading',
          description: 'Read the study material',
          content: 'Meaningful written lesson content.',
          estimatedMinutes: 12,
        },
        instructor,
      ),
    ).resolves.toMatchObject({ id: 'lesson-id' });
  });

  it('accepts a supported video-only lesson', async () => {
    mockedCoursesRepository.createLesson.mockResolvedValue({ id: 'video-lesson-id' });

    await expect(
      coursesService.createLesson(
        courseId,
        {
          title: 'Video lesson',
          description: 'Watch the instructor explanation',
          videoUrl: 'https://youtu.be/abcdefghijk',
          estimatedMinutes: 8,
        },
        instructor,
      ),
    ).resolves.toMatchObject({ id: 'video-lesson-id' });
  });

  it('rejects empty lesson material and unsupported video URLs', async () => {
    const emptyMaterial = coursesService.createLesson(
      courseId,
      {
        title: 'Empty',
        description: 'No content',
        estimatedMinutes: 5,
      },
      instructor,
    );
    const unsupportedUrl = coursesService.createLesson(
      courseId,
      {
        title: 'Unsupported',
        description: 'A non-video URL',
        videoUrl: 'https://example.com/article',
        estimatedMinutes: 5,
      },
      instructor,
    );

    await expect(emptyMaterial).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    await expect(unsupportedUrl).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(mockedCoursesRepository.createLesson).not.toHaveBeenCalled();
  });

  it('requires descriptions and durations when updating legacy lessons', async () => {
    mockedCoursesRepository.findLessonById.mockResolvedValue({
      id: '36a5e3d8-df68-4f4f-b97b-92c789c23a15',
      instructor_id: instructor.id,
      description: '',
      content: 'Existing content',
      video_url: null,
      estimated_minutes: 0,
    });

    await expect(
      coursesService.updateLesson(
        '36a5e3d8-df68-4f4f-b97b-92c789c23a15',
        { title: 'Updated title' },
        instructor,
      ),
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(mockedCoursesRepository.updateLesson).not.toHaveBeenCalled();
  });

  it('filters course categories by UUID rather than category display text', async () => {
    await expect(
      coursesService.list({ category: 'Programming' }, null),
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(mockedCoursesRepository.list).not.toHaveBeenCalled();
  });

  it('rejects inactive category IDs when creating a course', async () => {
    mockedCoursesRepository.findCategoryById.mockResolvedValue({
      id: categoryId,
      is_active: false,
    });

    await expect(
      coursesService.create(
        {
          title: 'Course',
          description: 'Course description',
          categoryId,
          difficulty: 'BEGINNER',
          estimatedMinutes: 10,
          learningObjectives: [],
          prerequisiteCourseIds: [],
        },
        instructor,
      ),
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(mockedCoursesRepository.create).not.toHaveBeenCalled();
  });
});
