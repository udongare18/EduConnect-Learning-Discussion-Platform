import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apolloClient } from './apollo/client.js';
import App from './App.jsx';

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
  window.localStorage.removeItem('educonnect-theme');
  window.sessionStorage.removeItem('educonnect-access-token');
  vi.unstubAllGlobals();
});

describe('EduConnect routes and authentication forms', () => {
  it('restores and persists the selected color theme', async () => {
    window.localStorage.setItem('educonnect-theme', 'dark');
    const user = userEvent.setup();

    render(<App />);

    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));

    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem('educonnect-theme')).toBe('light');
  });

  it('redirects an unauthenticated dashboard visitor to sign in', () => {
    window.history.pushState({}, '', '/dashboard');

    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Sign in to EduConnect' }),
    ).toBeInTheDocument();
  });

  it('restores a student session after a browser refresh', async () => {
    window.history.pushState({}, '', '/dashboard');
    window.sessionStorage.setItem('educonnect-access-token', 'persisted-test-token');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, options) => {
        expect(new Headers(options.headers).get('authorization')).toBe(
          'Bearer persisted-test-token',
        );
        const request = JSON.parse(options.body);
        const data = request.query.includes('query CurrentUser')
          ? {
              me: {
                id: 'student-id',
                fullName: 'Taylor Student',
                email: 'taylor@example.edu',
                role: 'STUDENT',
                isActive: true,
                profile: {
                  avatarUrl: null,
                  bio: '',
                  institution: '',
                  program: '',
                },
              },
            }
          : {
              studentDashboard: {
                totalEnrollments: 0,
                inProgressCourses: 0,
                completedCourses: 0,
                overallProgress: 0,
                recentEnrollments: [],
                recentActivity: [],
              },
            };
        return new Response(JSON.stringify({ data }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }),
    );

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Welcome back, Taylor.' }))
      .toBeInTheDocument();
    await waitFor(() => expect(window.fetch).toHaveBeenCalled());
  });

  it('renders lessons when a quiz exists but the student has no active attempt', async () => {
    window.history.pushState({}, '', '/learn/course-id');
    window.sessionStorage.setItem('educonnect-access-token', 'learning-test-token');
    const mockResponse = (data) =>
      new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    const course = {
      __typename: 'Course',
      id: 'course-id',
      title: 'GraphQL Fundamentals',
      description: 'Learn GraphQL.',
      difficulty: 'INTERMEDIATE',
      thumbnailUrl: null,
      estimatedMinutes: 30,
      enrollmentCount: 1,
      lessonCount: 1,
      category: { __typename: 'Category', id: 'category-id', name: 'Computer Science' },
      instructor: { __typename: 'User', id: 'instructor-id', fullName: 'Instructor' },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, options) => {
        const { query } = JSON.parse(options.body);
        if (query.includes('query CurrentUser')) {
          return mockResponse({
            me: {
              __typename: 'User',
              id: 'student-id',
              fullName: 'Taylor Student',
              email: 'taylor@example.edu',
              role: 'STUDENT',
              isActive: true,
              profile: {
                __typename: 'UserProfile',
                avatarUrl: null,
                bio: '',
                institution: '',
                program: '',
              },
            },
          });
        }
        if (query.includes('query CourseLessons')) {
          return mockResponse({
            course: {
              __typename: 'Course',
              id: course.id,
              lessons: [{
                __typename: 'Lesson',
                id: 'lesson-id',
                title: 'Lesson one',
                description: 'First lesson',
                content: 'Lesson content is visible.',
                videoUrl: null,
                estimatedMinutes: 10,
                sequenceNumber: 1,
                isCompleted: false,
              }],
            },
          });
        }
        if (query.includes('query MyEnrollments')) {
          return mockResponse({
            myEnrollments: [{
              __typename: 'Enrollment',
              id: 'enrollment-id',
              status: 'ACTIVE',
              enrolledAt: '2026-01-01T00:00:00Z',
              course,
              progress: {
                __typename: 'CourseProgress',
                completedLessons: 0,
                totalLessons: 1,
                progressPercentage: 0,
                isComplete: false,
              },
            }],
          });
        }
        if (query.includes('query StudentQuiz')) {
          return mockResponse({
            studentQuiz: {
              __typename: 'StudentQuiz',
              id: 'quiz-id',
              courseId: course.id,
              title: 'Course quiz',
              description: '',
              passingPercentage: 70,
              durationMinutes: null,
              isRequired: true,
              questions: [],
              activeAttempt: null,
              attempts: [],
            },
          });
        }
        if (query.includes('query Course(')) {
          return mockResponse({
            course: {
              ...course,
              isPublished: true,
              learningObjectives: [],
              prerequisites: [],
            },
          });
        }
        throw new Error(`Unexpected GraphQL operation: ${query}`);
      }),
    );

    render(<App />);

    expect(await screen.findByText('Lesson content is visible.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Course quiz' })).toBeInTheDocument();
  });

  it('refreshes enrolled-course discussions and supports post and reply actions', async () => {
    await apolloClient.clearStore();
    window.history.pushState({}, '', '/feed');
    window.sessionStorage.setItem('educonnect-access-token', 'discussion-feed-test-token');
    let feedRequests = 0;
    const commentInputs = [];
    const mockResponse = (data) =>
      new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    const course = {
      __typename: 'Course',
      id: 'enrolled-course-id',
      title: 'Enrolled course',
      description: 'Course for the discussion feed test.',
      difficulty: 'BEGINNER',
      thumbnailUrl: null,
      estimatedMinutes: 30,
      enrollmentCount: 1,
      lessonCount: 1,
      category: { __typename: 'Category', id: 'category-id', name: 'Academic Skills' },
      instructor: { __typename: 'User', id: 'instructor-id', fullName: 'Instructor' },
    };
    const secondCourse = { ...course, id: 'second-enrolled-course-id', title: 'Second enrolled course' };
    const post = {
      __typename: 'DiscussionPost',
      id: 'enrolled-course-post',
      title: 'Conversation from an enrolled course',
      content: 'This discussion should appear in both places.',
      status: 'VISIBLE',
      likeCount: 0,
      commentCount: 1,
      viewerHasLiked: false,
      createdAt: '2026-01-01T00:00:00Z',
      course: { __typename: 'Course', id: course.id, title: course.title },
      author: {
        __typename: 'User',
        id: 'author-id',
        fullName: 'Morgan Learner',
        profile: { __typename: 'UserProfile', avatarUrl: null },
      },
      comments: [{
        __typename: 'DiscussionComment',
        id: 'parent-comment-id',
        content: 'What did you think of the lesson?',
        createdAt: '2026-01-01T00:00:00Z',
        status: 'VISIBLE',
        author: { __typename: 'User', id: 'comment-author-id', fullName: 'Taylor Student' },
        replies: [],
      }],
    };
    const secondPost = {
      ...post,
      id: 'second-enrolled-course-post',
      title: 'Conversation from a second enrolled course',
      course: {
      __typename: 'Course',
      id: secondCourse.id,
      title: secondCourse.title,
      },
      comments: [],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, options) => {
        const { query, variables } = JSON.parse(options.body);
        if (query.includes('query CurrentUser')) {
          return mockResponse({
            me: {
              __typename: 'User',
              id: 'student-id',
              fullName: 'Taylor Student',
              email: 'taylor@example.edu',
              role: 'STUDENT',
              isActive: true,
              profile: {
                __typename: 'UserProfile',
                avatarUrl: null,
                bio: '',
                institution: '',
                program: '',
              },
            },
          });
        }
        if (query.includes('query DiscussionFeed')) {
          feedRequests += 1;
          return mockResponse({
            personalizedFeed: {
              __typename: 'DiscussionPostConnection',
              nodes: feedRequests === 1 ? [] : [post, secondPost],
              totalCount: feedRequests === 1 ? 0 : 2,
            },
          });
        }
        if (query.includes('query MyEnrollments')) {
          return mockResponse({
            myEnrollments: [{
              __typename: 'Enrollment',
              id: 'enrollment-id',
              status: 'ACTIVE',
              enrolledAt: '2026-01-01T00:00:00Z',
              course,
              progress: {
                __typename: 'CourseProgress',
                completedLessons: 0,
                totalLessons: 1,
                progressPercentage: 0,
                isComplete: false,
              },
            }, {
              __typename: 'Enrollment',
              id: 'second-enrollment-id',
              status: 'ACTIVE',
              enrolledAt: '2026-01-01T00:00:00Z',
              course: secondCourse,
              progress: {
                __typename: 'CourseProgress',
                completedLessons: 0,
                totalLessons: 1,
                progressPercentage: 0,
                isComplete: false,
              },
            }],
          });
        }
        if (query.includes('query StudentDashboard')) {
          return mockResponse({
            studentDashboard: {
              __typename: 'StudentDashboard',
              totalEnrollments: 1,
              inProgressCourses: 1,
              completedCourses: 0,
              overallProgress: 0,
              recentEnrollments: [],
              recentActivity: [post, secondPost],
            },
          });
        }
        if (query.includes('mutation LikePost')) {
          return mockResponse({ likePost: true });
        }
        if (query.includes('mutation UnlikePost')) {
          return mockResponse({ unlikePost: true });
        }
        if (query.includes('mutation AddComment')) {
          commentInputs.push(variables.input);
          return mockResponse({
            addComment: { __typename: 'DiscussionComment', id: 'new-comment-id', content: variables.input.content },
          });
        }
        throw new Error(`Unexpected GraphQL operation: ${query}`);
      }),
    );
    const user = userEvent.setup();

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'It’s quiet here — for now.' }))
      .toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Dashboard' }));
    expect(await screen.findByRole('heading', { name: 'Conversation from an enrolled course' }))
      .toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'View feed' }));

    expect(await screen.findByRole('heading', { name: 'Conversation from an enrolled course' }))
      .toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Conversation from a second enrolled course' }))
      .toBeInTheDocument();
    expect(feedRequests).toBe(2);
    const firstPostCard = screen
      .getByRole('heading', { name: 'Conversation from an enrolled course' })
      .closest('article');
    const firstPost = within(firstPostCard);

    await user.click(firstPost.getByRole('button', { name: '0 likes' }));
    expect(firstPost.getByRole('button', { name: '1 likes' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(firstPost.getByRole('button', { name: '1 likes' }));
    expect(firstPost.getByRole('button', { name: '0 likes' })).toHaveAttribute('aria-pressed', 'false');

    await user.type(firstPost.getByLabelText('Write a comment'), 'A new comment');
    await user.click(firstPost.getByRole('button', { name: 'Comment' }));
    await screen.findByText('Your comment was added.');
    expect(commentInputs[0]).toMatchObject({ postId: post.id, content: 'A new comment' });

    await user.click(firstPost.getByRole('button', { name: 'Reply', exact: true }));
    await user.type(firstPost.getByLabelText('Write a reply'), 'A reply to the comment');
    await user.click(firstPost.getByRole('button', { name: 'Reply', exact: true }));
    await screen.findByText('Your reply was added.');
    expect(commentInputs[1]).toMatchObject({
      postId: post.id,
      parentCommentId: 'parent-comment-id',
      content: 'A reply to the comment',
    });
  });

  it('passes the selected category ID with all course filters and hides stale results', async () => {
    window.history.pushState({}, '', '/courses');
    const academicCategoryId = 'academic-category-id';
    const filtersSeen = [];
    let resolveFilteredResults;
    let signalCategoryRequest;
    const filteredResults = new Promise((resolve) => {
      resolveFilteredResults = resolve;
    });
    const categoryRequest = new Promise((resolve) => {
      signalCategoryRequest = resolve;
    });
    const mockResponse = (data) =>
      new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, options) => {
        const { query, variables } = JSON.parse(options.body);
        if (query.includes('query Categories')) {
          return mockResponse({
            data: {
              categories: [
                {
                  __typename: 'Category',
                  id: academicCategoryId,
                  name: 'Academic Skills',
                  slug: 'academic-skills',
                  isActive: true,
                },
              ],
            },
          });
        }
        if (query.includes('query Courses')) {
          const filter = variables.filter;
          filtersSeen.push(filter);
          if (filter.category === academicCategoryId) {
            signalCategoryRequest(filter);
            await filteredResults;
            return mockResponse({
              data: {
                courses: {
                  __typename: 'CourseConnection',
                  nodes: [],
                  totalCount: 0,
                  page: 1,
                  pageSize: 12,
                },
              },
            });
          }
          const nodes = [
            {
              __typename: 'Course',
              id: 'course-cs',
              title: 'Programming Foundations',
              description: 'Learn programming basics.',
              difficulty: 'BEGINNER',
              thumbnailUrl: null,
              estimatedMinutes: 120,
              enrollmentCount: 0,
              lessonCount: 1,
              category: {
                __typename: 'Category',
                id: 'computer-science-id',
                name: 'Computer Science',
              },
              instructor: {
                __typename: 'User',
                id: 'instructor-id',
                fullName: 'Alex Instructor',
              },
            },
            {
              __typename: 'Course',
              id: 'course-data',
              title: 'Data Literacy',
              description: 'Learn data basics.',
              difficulty: 'BEGINNER',
              thumbnailUrl: null,
              estimatedMinutes: 120,
              enrollmentCount: 0,
              lessonCount: 1,
              category: {
                __typename: 'Category',
                id: 'data-analytics-id',
                name: 'Data & Analytics',
              },
              instructor: {
                __typename: 'User',
                id: 'instructor-id',
                fullName: 'Alex Instructor',
              },
            },
          ];
          return mockResponse({
            data: {
              courses: {
                __typename: 'CourseConnection',
                nodes,
                totalCount: nodes.length,
                page: filter.page,
                pageSize: filter.pageSize,
              },
            },
          });
        }
        throw new Error(`Unexpected GraphQL operation: ${query}`);
      }),
    );
    const user = userEvent.setup();

    render(<App />);

    expect(await screen.findByText('2 courses to explore')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Programming Foundations' })).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText('Filter by category'),
      academicCategoryId,
    );
    await user.type(screen.getByLabelText('Search courses'), 'Academic');
    await user.selectOptions(screen.getByLabelText('Difficulty'), 'ADVANCED');
    await waitFor(() =>
      expect(filtersSeen.some((filter) => filter.difficulty === 'ADVANCED')).toBe(true),
    );
    await user.selectOptions(screen.getByLabelText('Sort courses'), 'TITLE');
    await waitFor(() =>
      expect(filtersSeen.some((filter) => filter.sort === 'TITLE')).toBe(true),
    );
    await user.click(screen.getByRole('button', { name: 'Search', exact: true }));

    const submittedFilter = await categoryRequest;
    expect(submittedFilter).toMatchObject({
      category: academicCategoryId,
      search: 'Academic',
      difficulty: 'ADVANCED',
      sort: 'TITLE',
      page: 1,
    });
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Loading courses'),
    );
    expect(
      screen.queryByRole('heading', { name: 'Programming Foundations' }),
    ).not.toBeInTheDocument();
    resolveFilteredResults();

    expect(await screen.findByRole('heading', { name: 'No courses found' }))
      .toBeInTheDocument();
    expect(screen.getByText('0 courses to explore')).toBeInTheDocument();
  });

  it('updates community follow state and counts only after successful mutations', async () => {
    window.history.pushState({}, '', '/community');
    window.sessionStorage.setItem('educonnect-access-token', 'community-test-token');
    let resolveFollow;
    let failFollow = false;
    let isFollowing = false;
    let followerCount = 2;
    const learnersRequests = [];
    const pendingFollow = new Promise((resolve) => {
      resolveFollow = resolve;
    });
    const mockResponse = (data) =>
      new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, options) => {
        const { query } = JSON.parse(options.body);
        if (query.includes('query CurrentUser')) {
          return mockResponse({
            data: {
              me: {
                __typename: 'User',
                id: 'viewer-id',
                fullName: 'Taylor Student',
                email: 'taylor@example.edu',
                role: 'STUDENT',
                isActive: true,
                profile: {
                  avatarUrl: null,
                  bio: '',
                  institution: '',
                  program: '',
                },
              },
            },
          });
        }
        if (query.includes('query Learners')) {
          learnersRequests.push(query);
          return mockResponse({
            data: {
              learners: {
                __typename: 'LearnerConnection',
                totalCount: 1,
                nodes: [
                  {
                    __typename: 'User',
                    id: 'learner-id',
                    fullName: 'Morgan Learner',
                    role: 'STUDENT',
                    isFollowedByViewer: isFollowing,
                    followerCount,
                    followingCount: 3,
                    profile: {
                      avatarUrl: null,
                      bio: '',
                      institution: '',
                      program: '',
                    },
                  },
                ],
              },
            },
          });
        }
        if (query.includes('mutation FollowUser')) {
          if (failFollow) {
            return mockResponse({
              errors: [
                {
                  message: 'Something went wrong. Please try again.',
                  extensions: { code: 'INTERNAL_SERVER_ERROR' },
                },
              ],
            });
          }
          await pendingFollow;
          isFollowing = true;
          followerCount += 1;
          return mockResponse({ data: { followUser: true } });
        }
        if (query.includes('mutation UnfollowUser')) {
          isFollowing = false;
          followerCount -= 1;
          return mockResponse({ data: { unfollowUser: true } });
        }
        throw new Error(`Unexpected GraphQL operation: ${query}`);
      }),
    );
    const user = userEvent.setup();

    render(<App />);

    const followButton = await screen.findByRole('button', { name: 'Follow learner' });
    expect(screen.getByText('2 followers')).toBeInTheDocument();
    expect(screen.getByText('3 following')).toBeInTheDocument();
    await user.click(followButton);

    expect(followButton).toBeDisabled();
    const followingButton = screen.getByRole('button', { name: 'Following' });
    expect(screen.getByText('3 followers')).toBeInTheDocument();
    await user.click(followButton);
    resolveFollow();

    await waitFor(() => expect(followingButton).toBeEnabled());
    expect(screen.getByText('3 followers')).toBeInTheDocument();
    expect(screen.getByText('3 following')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('now following Morgan Learner');

    await user.click(followingButton);

    expect(await screen.findByRole('button', { name: 'Follow learner' })).toBeEnabled();
    await waitFor(() => expect(learnersRequests).toHaveLength(3));
    expect(screen.getByText('2 followers')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('unfollowed Morgan Learner');

    failFollow = true;
    await user.click(screen.getByRole('button', { name: 'Follow learner' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
    expect(screen.getByRole('button', { name: 'Follow learner' })).toBeEnabled();
    expect(screen.getByText('2 followers')).toBeInTheDocument();
    expect(learnersRequests).toHaveLength(3);
  });

  it('requires strong registration passwords and matching confirmation', async () => {
    window.history.pushState({}, '', '/register');
    const user = userEvent.setup();

    render(<App />);

    await user.type(screen.getByLabelText('Full name'), 'Taylor Student');
    await user.type(
      screen.getByLabelText('Email address'),
      'taylor@example.edu',
    );
    await user.type(screen.getByLabelText('Password'), 'weakpass');
    await user.type(
      screen.getByLabelText('Confirm password'),
      'differentpass',
    );

    expect(
      screen.getByLabelText('Password').getAttribute('pattern'),
    ).toContain('(?=.*[A-Z])');

    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), 'StrongPass1!');
    await user.clear(screen.getByLabelText('Confirm password'));
    await user.type(
      screen.getByLabelText('Confirm password'),
      'DifferentPass1!',
    );
    await user.click(screen.getByRole('button', { name: /Create account/ }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Passwords do not match.',
    );
  });

  it('shows the invitation-code field only for instructor registration', async () => {
    window.history.pushState({}, '', '/register');
    const user = userEvent.setup();

    render(<App />);

    expect(
      screen.queryByLabelText('Instructor invitation code'),
    ).not.toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText('I’m joining as a'),
      'INSTRUCTOR',
    );

    expect(
      screen.getByLabelText('Instructor invitation code'),
    ).toBeInTheDocument();
  });
});
