import { authService } from '../../services/auth.service.js';
import { adminService } from '../../services/admin.service.js';
import { coursesService } from '../../services/courses.service.js';
import { quizzesService } from '../../services/quizzes.service.js';
import { discussionsService } from '../../services/discussions.service.js';
import { reportsService } from '../../services/reports.service.js';
import { socialService } from '../../services/social.service.js';
import { unauthenticated } from '../../utils/graphql-errors.js';
import { DateTime } from '../scalars/date-time.js';

export const resolvers = {
  DateTime,
  Query: {
    health: () => 'ok',
    me: (_parent, _args, { user }) => user,
    categories: () => coursesService.categories(),
    adminCategories: (_parent, _args, { user }) => adminService.listCategories(user),
    courses: (_parent, { filter }, context) =>
      coursesService.list(filter ?? {}, context.user),
    course: (_parent, { id }, context) => coursesService.getById(id, context.user),
    myEnrollments: (_parent, _args, { user }) => coursesService.myEnrollments(user),
    courseProgress: (_parent, { courseId }, { user }) =>
      coursesService.progress(courseId, user),
    studentQuiz: (_parent, { courseId }, { user }) =>
      quizzesService.forStudent(courseId, user),
    managedQuiz: (_parent, { courseId }, { user }) =>
      quizzesService.forManagement(courseId, user),
    discussionPosts: (_parent, { filter }, { user }) =>
      discussionsService.list(filter ?? {}, user),
    discussionPost: (_parent, { id }, { user }) => discussionsService.getById(id, user),
    personalizedFeed: (_parent, { page, pageSize }, { user }) =>
      discussionsService.feed(page, pageSize, user),
    moderationQueue: (_parent, { page, pageSize }, { user }) =>
      discussionsService.moderationQueue(page, pageSize, user),
    learners: (_parent, { filter }, { user }) =>
      socialService.listLearners(filter ?? {}, user),
    learnerProfile: (_parent, { id }, { user }) => socialService.profile(id, user),
    followers: (_parent, { userId, page, pageSize }, { user }) =>
      socialService.connections(userId, 'followers', page, pageSize, user),
    following: (_parent, { userId, page, pageSize }, { user }) =>
      socialService.connections(userId, 'following', page, pageSize, user),
    suggestedLearners: (_parent, { limit }, { user }) =>
      socialService.suggestions(limit, user),
    studentDashboard: (_parent, _args, { user }) =>
      reportsService.studentDashboard(user),
    instructorDashboard: (_parent, _args, { user }) =>
      reportsService.instructorDashboard(user),
    adminDashboard: (_parent, _args, { user }) => reportsService.adminDashboard(user),
    adminUsers: (_parent, { filter }, { user }) =>
      adminService.listUsers(filter ?? {}, user),
  },
  Mutation: {
    register: (_parent, { input }) =>
      authService.register({
        ...input,
        role: input.role?.toLowerCase() ?? 'student',
      }),
    login: (_parent, { input }) => authService.login(input),
    createCategory: (_parent, { name }, { user }) =>
      adminService.createCategory({ name }, user),
    updateCategory: (_parent, { id, name, isActive }, { user }) =>
      adminService.updateCategory(
        id,
        { ...(name !== undefined ? { name } : {}), ...(isActive !== undefined ? { isActive } : {}) },
        user,
      ),
    updateProfile: (_parent, { input }, { user }) => {
      if (!user) throw unauthenticated();
      return authService.updateProfile(user.id, input);
    },
    createCourse: (_parent, { input }, { user }) => coursesService.create(input, user),
    updateCourse: (_parent, { id, input }, { user }) =>
      coursesService.update(id, input, user),
    deleteCourse: (_parent, { id, confirmationTitle }, { user }) =>
      coursesService.delete(id, confirmationTitle, user),
    publishCourse: (_parent, { id, isPublished }, { user }) =>
      coursesService.publish(id, isPublished, user),
    createLesson: (_parent, { courseId, input }, { user }) =>
      coursesService.createLesson(courseId, input, user),
    updateLesson: (_parent, { id, input }, { user }) =>
      coursesService.updateLesson(id, input, user),
    deleteLesson: (_parent, { id }, { user }) => coursesService.deleteLesson(id, user),
    reorderLessons: (_parent, { courseId, lessonIds }, { user }) =>
      coursesService.reorderLessons(courseId, lessonIds, user),
    enrollCourse: (_parent, { courseId }, { user }) =>
      coursesService.enroll(courseId, user),
    completeLesson: (_parent, { lessonId }, { user }) =>
      coursesService.completeLesson(lessonId, user),
    saveQuiz: (_parent, { courseId, input }, { user }) =>
      quizzesService.save(courseId, input, user),
    deleteQuiz: (_parent, { courseId }, { user }) =>
      quizzesService.delete(courseId, user),
    startQuizAttempt: (_parent, { quizId }, { user }) =>
      quizzesService.start(quizId, user),
    saveQuizAnswer: (_parent, { attemptId, questionId, optionId }, { user }) =>
      quizzesService.saveAnswer({ attemptId, questionId, optionId }, user),
    submitQuizAttempt: (_parent, { attemptId }, { user }) =>
      quizzesService.submit(attemptId, user),
    createDiscussionPost: (_parent, { input }, { user }) =>
      discussionsService.create(input, user),
    updateDiscussionPost: (_parent, { id, input }, { user }) =>
      discussionsService.update(id, input, user),
    deleteDiscussionPost: (_parent, { id }, { user }) =>
      discussionsService.delete(id, user),
    addComment: (_parent, { input }, { user }) =>
      discussionsService.addComment(input, user),
    updateComment: (_parent, { id, content }, { user }) =>
      discussionsService.updateComment(id, content, user),
    deleteComment: (_parent, { id }, { user }) =>
      discussionsService.deleteComment(id, user),
    likePost: (_parent, { id }, { user }) => discussionsService.like(id, user, true),
    unlikePost: (_parent, { id }, { user }) => discussionsService.like(id, user, false),
    moderateDiscussionPost: (_parent, { id, status }, { user }) =>
      discussionsService.moderatePost(id, status, user),
    moderateDiscussionComment: (_parent, { id, status }, { user }) =>
      discussionsService.moderateComment(id, status, user),
    followUser: (_parent, { userId }, { user }) =>
      socialService.follow(userId, user, true),
    unfollowUser: (_parent, { userId }, { user }) =>
      socialService.follow(userId, user, false),
    setUserActive: (_parent, { userId, isActive }, { user }) =>
      adminService.setUserActive(userId, isActive, user),
    setUserRole: (_parent, { userId, role }, { user }) =>
      adminService.setUserRole(userId, role, user),
  },
  User: {
    fullName: (user) => user.full_name ?? user.fullName,
    email: (user, _args, { user: viewer }) =>
      viewer?.id === user.id || viewer?.role === 'admin' ? user.email : null,
    role: (user) => (user.role ?? 'student').toUpperCase(),
    isActive: (user) => user.is_active ?? user.isActive,
    profile: (user) => ({
      avatarUrl: user.avatar_url ?? user.profile?.avatarUrl ?? null,
      bio: user.bio ?? user.profile?.bio ?? '',
      institution: user.institution ?? user.profile?.institution ?? '',
      program: user.program ?? user.profile?.program ?? '',
    }),
    createdAt: (user) => user.created_at ?? user.createdAt,
    followerCount: (user, _args, { loaders }) =>
      loaders.socialStatsByUserId
        .load(user.id)
        .then((stats) => Number(stats?.follower_count ?? 0)),
    followingCount: (user, _args, { loaders }) =>
      loaders.socialStatsByUserId
        .load(user.id)
        .then((stats) => Number(stats?.following_count ?? 0)),
    isFollowedByViewer: (user, _args, { loaders }) =>
      loaders.socialStatsByUserId
        .load(user.id)
        .then((stats) => stats?.is_followed_by_viewer ?? false),
    recentDiscussionPosts: (user, _args, { user: viewer }) =>
      socialService.recentActivity(user, viewer),
  },
  Course: {
    category: (course, _args, { loaders }) =>
      loaders.categoryById.load(course.category_id),
    instructor: (course, _args, { loaders }) =>
      loaders.userById.load(course.instructor_id),
    learningObjectives: (course, _args, { loaders }) =>
      loaders.objectivesByCourseId.load(course.id),
    prerequisites: (course, _args, { loaders }) =>
      loaders.prerequisitesByCourseId.load(course.id),
    lessons: (course, _args, { user }) => coursesService.lessons(course.id, user),
    difficulty: (course) => course.difficulty.toUpperCase(),
    thumbnailUrl: (course) => course.thumbnail_url,
    estimatedMinutes: (course) => course.estimated_minutes,
    isPublished: (course) => course.is_published,
    enrollmentCount: (course) => Number(course.enrollment_count ?? 0),
    lessonCount: (course) => Number(course.lesson_count ?? 0),
    createdAt: (course) => course.created_at,
    updatedAt: (course) => course.updated_at,
  },
  Lesson: {
    courseId: (lesson) => lesson.course_id,
    videoUrl: (lesson) => lesson.video_url,
    estimatedMinutes: (lesson) => lesson.estimated_minutes,
    sequenceNumber: (lesson) => lesson.sequence_number,
    isCompleted: (lesson) => lesson.is_completed ?? false,
    completedAt: (lesson) => lesson.completed_at ?? null,
    createdAt: (lesson) => lesson.created_at,
    updatedAt: (lesson) => lesson.updated_at,
  },
  Enrollment: {
    course: (enrollment, _args, { loaders }) =>
      loaders.courseById.load(enrollment.course_id),
    status: (enrollment) => enrollment.status.toUpperCase(),
    enrolledAt: (enrollment) => enrollment.enrolled_at,
    progress: (enrollment, _args, { user }) =>
      coursesService.enrollmentProgress(enrollment, user),
  },
  CourseProgress: {
    enrollmentId: (progress) => progress.enrollment_id,
    completedLessons: (progress) => Number(progress.completed_lessons),
    totalLessons: (progress) => Number(progress.total_lessons),
    progressPercentage: (progress) => Number(progress.progress_percentage),
    isComplete: (progress) => progress.is_complete,
  },
  StudentQuiz: {
    courseId: (quiz) => quiz.course_id,
    passingPercentage: (quiz) => quiz.passing_percentage,
    durationMinutes: (quiz) => quiz.duration_minutes,
    isRequired: (quiz) => quiz.is_required,
  },
  ManagedQuiz: {
    courseId: (quiz) => quiz.course_id,
    passingPercentage: (quiz) => quiz.passing_percentage,
    durationMinutes: (quiz) => quiz.duration_minutes,
    isRequired: (quiz) => quiz.is_required,
  },
  QuizQuestion: {
    options: (question) => question.options,
  },
  QuizManagementQuestion: {
    correctOptionId: (question) =>
      question.options.find((option) => option.is_correct)?.id,
    options: (question) => question.options,
  },
  QuizOption: {
    text: (option) => option.text ?? option.option_text,
  },
  QuizManagementOption: {
    text: (option) => option.text ?? option.option_text,
    isCorrect: (option) => option.is_correct,
  },
  QuizAttempt: {
    attemptNumber: (attempt) => attempt.attempt_number,
    status: (attempt) => attempt.status.toUpperCase(),
    startedAt: (attempt) => attempt.started_at,
    expiresAt: (attempt) => attempt.expires_at ?? null,
    submittedAt: (attempt) => attempt.submitted_at ?? null,
    totalMarks: (attempt) => attempt.total_marks ?? null,
    percentage: (attempt) =>
      attempt.percentage === null || attempt.percentage === undefined
        ? null
        : Number(attempt.percentage),
    passed: (attempt) => attempt.passed ?? null,
    answers: (attempt) => attempt.answers ?? [],
  },
  QuizAttemptAnswer: {
    questionId: (answer) => answer.question_id,
    selectedOptionId: (answer) => answer.selected_option_id,
  },
  DiscussionPost: {
    course: (post, _args, { loaders }) => loaders.courseById.load(post.course_id),
    author: (post, _args, { loaders }) => loaders.userById.load(post.author_id),
    status: (post) => post.status.toUpperCase(),
    likeCount: (post) => Number(post.like_count ?? 0),
    commentCount: (post) => Number(post.comment_count ?? 0),
    viewerHasLiked: (post) => post.viewer_has_liked ?? false,
    comments: (post, _args, { loaders, user }) =>
      user?.role === 'admin'
        ? discussionsService.commentsForModeration(post.id, user)
        : loaders.rootCommentsByPostId.load(post.id),
    createdAt: (post) => post.created_at,
    updatedAt: (post) => post.updated_at,
  },
  DiscussionComment: {
    postId: (comment) => comment.post_id,
    author: (comment, _args, { loaders }) => loaders.userById.load(comment.author_id),
    parentComment: (comment, _args, { loaders }) =>
      comment.parent_comment_id
        ? loaders.commentById.load(comment.parent_comment_id)
        : null,
    replies: (comment, _args, { loaders, user }) =>
      user?.role === 'admin'
        ? discussionsService.commentRepliesForModeration(comment.id, user)
        : loaders.repliesByCommentId.load(comment.id),
    status: (comment) => comment.status.toUpperCase(),
    createdAt: (comment) => comment.created_at,
    updatedAt: (comment) => comment.updated_at,
  },
  Category: {
    id: (category) => category.id,
    isActive: (category) => category.is_active ?? true,
  },
  StudentDashboard: {
    totalEnrollments: (dashboard) => Number(dashboard.total_enrollments),
    inProgressCourses: (dashboard) => Number(dashboard.in_progress_courses),
    completedCourses: (dashboard) => Number(dashboard.completed_courses),
    overallProgress: (dashboard) => Number(dashboard.overall_progress),
    recentEnrollments: (dashboard) => dashboard.recent_enrollments,
    recentActivity: (_dashboard, _args, { user }) =>
      discussionsService.feed(1, 5, user).then((connection) => connection.nodes),
  },
  InstructorDashboard: {
    totalCourses: (dashboard) => Number(dashboard.total_courses),
    publishedCourses: (dashboard) => Number(dashboard.published_courses),
    unpublishedCourses: (dashboard) => Number(dashboard.unpublished_courses),
    totalEnrollments: (dashboard) => Number(dashboard.total_enrollments),
    averageCompletionPercentage: (dashboard) =>
      Number(dashboard.average_completion_percentage),
  },
  InstructorCourseAnalytics: {
    courseId: (course) => course.course_id,
    courseTitle: (course) => course.course_title,
    isPublished: (course) => course.is_published,
    enrollmentCount: (course) => Number(course.enrollment_count),
    completedEnrollments: (course) => Number(course.completed_enrollments),
    averageProgress: (course) => Number(course.average_progress),
    discussionPosts: (course) => Number(course.discussion_posts),
    comments: (course) => Number(course.comments),
  },
  AdminDashboard: {
    totalUsers: (dashboard) => Number(dashboard.total_users),
    totalStudents: (dashboard) => Number(dashboard.total_students),
    totalInstructors: (dashboard) => Number(dashboard.total_instructors),
    totalCourses: (dashboard) => Number(dashboard.total_courses),
    totalEnrollments: (dashboard) => Number(dashboard.total_enrollments),
    completedEnrollments: (dashboard) => Number(dashboard.completed_enrollments),
    totalDiscussionPosts: (dashboard) => Number(dashboard.total_discussion_posts),
    totalComments: (dashboard) => Number(dashboard.total_comments),
    totalLikes: (dashboard) => Number(dashboard.total_likes),
    totalFollows: (dashboard) => Number(dashboard.total_follows),
    popularCourses: (dashboard) => dashboard.popular_courses,
  },
  PopularCourse: {
    courseId: (course) => course.course_id,
    courseTitle: (course) => course.course_title,
    instructorId: (course) => course.instructor_id,
    enrollmentCount: (course) => Number(course.enrollment_count),
    postCount: (course) => Number(course.post_count),
    popularityScore: (course) => Number(course.popularity_score),
  },
};
