import { gql } from '@apollo/client';

const COURSE_CARD_FIELDS = gql`
  fragment CourseCardFields on Course {
    id
    title
    description
    difficulty
    thumbnailUrl
    estimatedMinutes
    enrollmentCount
    lessonCount
    category {
      id
      name
    }
    instructor {
      id
      fullName
    }
  }
`;

const DISCUSSION_POST_FIELDS = gql`
  fragment DiscussionPostFields on DiscussionPost {
    id
    title
    content
    status
    likeCount
    commentCount
    viewerHasLiked
    createdAt
    course {
      id
      title
    }
    author {
      id
      fullName
      profile {
        avatarUrl
      }
    }
    comments {
      id
      content
      createdAt
      status
      author {
        fullName
      }
      replies {
        id
        content
        createdAt
        status
        author {
          fullName
        }
      }
    }
  }
`;

export const LOGIN_MUTATION = gql`
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      token
      user {
        id
        fullName
        email
        role
        isActive
        profile {
          avatarUrl
          bio
          institution
          program
        }
      }
    }
  }
`;

export const REGISTER_MUTATION = gql`
  mutation Register($input: RegisterInput!) {
    register(input: $input) {
      token
      user {
        id
        fullName
        email
        role
        isActive
        profile {
          avatarUrl
          bio
          institution
          program
        }
      }
    }
  }
`;

export const CURRENT_USER_QUERY = gql`
  query CurrentUser {
    me {
      id
      fullName
      email
      role
      isActive
      profile {
        avatarUrl
        bio
        institution
        program
      }
    }
  }
`;

export const COURSES_QUERY = gql`
  query Courses($filter: CourseFilterInput) {
    courses(filter: $filter) {
      nodes {
        ...CourseCardFields
      }
      totalCount
      page
      pageSize
    }
  }
  ${COURSE_CARD_FIELDS}
`;

export const CATEGORIES_QUERY = gql`
  query Categories {
    categories {
      id
      name
      slug
      isActive
    }
  }
`;

export const ADMIN_CATEGORIES_QUERY = gql`
  query AdminCategories {
    adminCategories {
      id
      name
      slug
      isActive
    }
  }
`;

export const COURSE_QUERY = gql`
  query Course($id: ID!) {
    course(id: $id) {
      ...CourseCardFields
      isPublished
      learningObjectives
      prerequisites {
        id
        title
      }
    }
  }
  ${COURSE_CARD_FIELDS}
`;

export const COURSE_LESSONS_QUERY = gql`
  query CourseLessons($id: ID!) {
    course(id: $id) {
      id
      lessons {
        id
        title
        description
        content
        videoUrl
        estimatedMinutes
        sequenceNumber
        isCompleted
      }
    }
  }
`;

export const STUDENT_QUIZ_QUERY = gql`
  query StudentQuiz($courseId: ID!) {
    studentQuiz(courseId: $courseId) {
      id
      courseId
      title
      description
      passingPercentage
      durationMinutes
      isRequired
      questions {
        id
        prompt
        position
        marks
        options {
          id
          text
        }
      }
      activeAttempt {
        id
        attemptNumber
        status
        startedAt
        expiresAt
        answers {
          questionId
          selectedOptionId
        }
      }
      attempts {
        id
        attemptNumber
        status
        startedAt
        submittedAt
        score
        totalMarks
        percentage
        passed
      }
    }
  }
`;

export const MANAGED_QUIZ_QUERY = gql`
  query ManagedQuiz($courseId: ID!) {
    managedQuiz(courseId: $courseId) {
      id
      courseId
      title
      description
      passingPercentage
      durationMinutes
      isRequired
      questions {
        id
        prompt
        position
        marks
        correctOptionId
        options {
          id
          text
          isCorrect
        }
      }
    }
  }
`;

export const MY_ENROLLMENTS_QUERY = gql`
  query MyEnrollments {
    myEnrollments {
      id
      status
      enrolledAt
      course {
        ...CourseCardFields
      }
      progress {
        completedLessons
        totalLessons
        progressPercentage
        isComplete
      }
    }
  }
  ${COURSE_CARD_FIELDS}
`;

export const STUDENT_DASHBOARD_QUERY = gql`
  query StudentDashboard {
    studentDashboard {
      totalEnrollments
      inProgressCourses
      completedCourses
      overallProgress
      recentEnrollments {
        id
        status
        course {
          ...CourseCardFields
        }
        progress {
          completedLessons
          totalLessons
          progressPercentage
          isComplete
        }
      }
      recentActivity {
        ...DiscussionPostFields
      }
    }
  }
  ${COURSE_CARD_FIELDS}
  ${DISCUSSION_POST_FIELDS}
`;

export const INSTRUCTOR_DASHBOARD_QUERY = gql`
  query InstructorDashboard {
    instructorDashboard {
      totalCourses
      publishedCourses
      unpublishedCourses
      totalEnrollments
      averageCompletionPercentage
      courses {
        courseId
        courseTitle
        isPublished
        enrollmentCount
        completedEnrollments
        averageProgress
        discussionPosts
        comments
      }
    }
  }
`;

export const ADMIN_DASHBOARD_QUERY = gql`
  query AdminDashboard {
    adminDashboard {
      totalUsers
      totalStudents
      totalInstructors
      totalCourses
      totalEnrollments
      completedEnrollments
      totalDiscussionPosts
      totalComments
      totalLikes
      totalFollows
      popularCourses {
        courseId
        courseTitle
        enrollmentCount
        postCount
        popularityScore
      }
    }
  }
`;

export const ADMIN_USERS_QUERY = gql`
  query AdminUsers($filter: AdminUserFilterInput) {
    adminUsers(filter: $filter) {
      nodes {
        id
        fullName
        email
        role
        isActive
        createdAt
      }
      totalCount
      page
      pageSize
    }
  }
`;

export const DISCUSSION_FEED_QUERY = gql`
  query DiscussionFeed($page: Int, $pageSize: Int) {
    personalizedFeed(page: $page, pageSize: $pageSize) {
      nodes {
        ...DiscussionPostFields
      }
      totalCount
    }
  }
  ${DISCUSSION_POST_FIELDS}
`;

export const MODERATION_QUEUE_QUERY = gql`
  query ModerationQueue($page: Int, $pageSize: Int) {
    moderationQueue(page: $page, pageSize: $pageSize) {
      nodes {
        ...DiscussionPostFields
      }
      totalCount
    }
  }
  ${DISCUSSION_POST_FIELDS}
`;

export const LEARNERS_QUERY = gql`
  query Learners($filter: LearnerFilterInput) {
    learners(filter: $filter) {
      nodes {
        id
        fullName
        role
        isFollowedByViewer
        followerCount
        followingCount
        profile {
          avatarUrl
          bio
          institution
          program
        }
      }
      totalCount
    }
  }
`;

export const ENROLL_COURSE_MUTATION = gql`
  mutation EnrollCourse($courseId: ID!) {
    enrollCourse(courseId: $courseId) {
      id
      status
      enrolledAt
    }
  }
`;

export const CREATE_COURSE_MUTATION = gql`
  mutation CreateCourse($input: CreateCourseInput!) {
    createCourse(input: $input) {
      id
      title
      isPublished
    }
  }
`;

export const UPDATE_COURSE_MUTATION = gql`
  mutation UpdateCourse($id: ID!, $input: UpdateCourseInput!) {
    updateCourse(id: $id, input: $input) {
      id
      title
      isPublished
    }
  }
`;

export const DELETE_COURSE_MUTATION = gql`
  mutation DeleteCourse($id: ID!, $confirmationTitle: String!) {
    deleteCourse(id: $id, confirmationTitle: $confirmationTitle)
  }
`;

export const PUBLISH_COURSE_MUTATION = gql`
  mutation PublishCourse($id: ID!, $isPublished: Boolean!) {
    publishCourse(id: $id, isPublished: $isPublished) {
      id
      isPublished
    }
  }
`;

export const CREATE_LESSON_MUTATION = gql`
  mutation CreateLesson($courseId: ID!, $input: CreateLessonInput!) {
    createLesson(courseId: $courseId, input: $input) {
      id
      title
    }
  }
`;

export const UPDATE_LESSON_MUTATION = gql`
  mutation UpdateLesson($id: ID!, $input: UpdateLessonInput!) {
    updateLesson(id: $id, input: $input) {
      id
      title
      description
      content
      videoUrl
      estimatedMinutes
    }
  }
`;

export const CREATE_CATEGORY_MUTATION = gql`
  mutation CreateCategory($name: String!) {
    createCategory(name: $name) {
      id
      name
      slug
      isActive
    }
  }
`;

export const UPDATE_CATEGORY_MUTATION = gql`
  mutation UpdateCategory($id: ID!, $name: String, $isActive: Boolean) {
    updateCategory(id: $id, name: $name, isActive: $isActive) {
      id
      name
      slug
      isActive
    }
  }
`;

export const SAVE_QUIZ_MUTATION = gql`
  mutation SaveQuiz($courseId: ID!, $input: SaveQuizInput!) {
    saveQuiz(courseId: $courseId, input: $input) {
      id
      courseId
      title
      description
      passingPercentage
      durationMinutes
      isRequired
      questions {
        id
        prompt
        position
        marks
        correctOptionId
        options {
          id
          text
          isCorrect
        }
      }
    }
  }
`;

export const DELETE_QUIZ_MUTATION = gql`
  mutation DeleteQuiz($courseId: ID!) {
    deleteQuiz(courseId: $courseId)
  }
`;

export const START_QUIZ_ATTEMPT_MUTATION = gql`
  mutation StartQuizAttempt($quizId: ID!) {
    startQuizAttempt(quizId: $quizId) {
      id
      attemptNumber
      status
      startedAt
      expiresAt
    }
  }
`;

export const SAVE_QUIZ_ANSWER_MUTATION = gql`
  mutation SaveQuizAnswer($attemptId: ID!, $questionId: ID!, $optionId: ID!) {
    saveQuizAnswer(attemptId: $attemptId, questionId: $questionId, optionId: $optionId)
  }
`;

export const SUBMIT_QUIZ_ATTEMPT_MUTATION = gql`
  mutation SubmitQuizAttempt($attemptId: ID!) {
    submitQuizAttempt(attemptId: $attemptId) {
      id
      attemptNumber
      status
      submittedAt
      score
      totalMarks
      percentage
      passed
    }
  }
`;

export const DELETE_LESSON_MUTATION = gql`
  mutation DeleteLesson($id: ID!) {
    deleteLesson(id: $id)
  }
`;

export const REORDER_LESSONS_MUTATION = gql`
  mutation ReorderLessons($courseId: ID!, $lessonIds: [ID!]!) {
    reorderLessons(courseId: $courseId, lessonIds: $lessonIds) {
      id
      sequenceNumber
    }
  }
`;

export const COMPLETE_LESSON_MUTATION = gql`
  mutation CompleteLesson($lessonId: ID!) {
    completeLesson(lessonId: $lessonId) {
      completedLessons
      totalLessons
      progressPercentage
      isComplete
    }
  }
`;

export const CREATE_POST_MUTATION = gql`
  mutation CreateDiscussionPost($input: CreateDiscussionPostInput!) {
    createDiscussionPost(input: $input) {
      ...DiscussionPostFields
    }
  }
  ${DISCUSSION_POST_FIELDS}
`;

export const ADD_COMMENT_MUTATION = gql`
  mutation AddComment($input: AddCommentInput!) {
    addComment(input: $input) {
      id
      content
    }
  }
`;

export const LIKE_POST_MUTATION = gql`
  mutation LikePost($id: ID!) {
    likePost(id: $id)
  }
`;

export const UNLIKE_POST_MUTATION = gql`
  mutation UnlikePost($id: ID!) {
    unlikePost(id: $id)
  }
`;

export const MODERATE_POST_MUTATION = gql`
  mutation ModerateDiscussionPost($id: ID!, $status: ModerationStatus!) {
    moderateDiscussionPost(id: $id, status: $status) {
      id
      status
    }
  }
`;

export const MODERATE_COMMENT_MUTATION = gql`
  mutation ModerateDiscussionComment($id: ID!, $status: ModerationStatus!) {
    moderateDiscussionComment(id: $id, status: $status) {
      id
      status
    }
  }
`;

export const FOLLOW_USER_MUTATION = gql`
  mutation FollowUser($userId: ID!) {
    followUser(userId: $userId)
  }
`;

export const UNFOLLOW_USER_MUTATION = gql`
  mutation UnfollowUser($userId: ID!) {
    unfollowUser(userId: $userId)
  }
`;

export const SET_USER_ACTIVE_MUTATION = gql`
  mutation SetUserActive($userId: ID!, $isActive: Boolean!) {
    setUserActive(userId: $userId, isActive: $isActive) {
      id
      isActive
    }
  }
`;

export const SET_USER_ROLE_MUTATION = gql`
  mutation SetUserRole($userId: ID!, $role: PublicRegistrationRole!) {
    setUserRole(userId: $userId, role: $role) {
      id
      role
    }
  }
`;
