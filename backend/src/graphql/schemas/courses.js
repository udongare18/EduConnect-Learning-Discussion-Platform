export const courseTypeDefs = `#graphql
  enum Difficulty {
    BEGINNER
    INTERMEDIATE
    ADVANCED
  }

  enum CourseSort {
    NEWEST
    TITLE
    POPULARITY
  }

  enum EnrollmentStatus {
    IN_PROGRESS
    COMPLETED
    WITHDRAWN
  }

  type Category {
    id: ID!
    name: String!
    slug: String!
    isActive: Boolean!
  }

  type Course {
    id: ID!
    title: String!
    description: String!
    category: Category!
    difficulty: Difficulty!
    thumbnailUrl: String
    instructor: User!
    estimatedMinutes: Int!
    learningObjectives: [String!]!
    prerequisites: [Course!]!
    isPublished: Boolean!
    enrollmentCount: Int!
    lessonCount: Int!
    lessons: [Lesson!]!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type Lesson {
    id: ID!
    courseId: ID!
    title: String!
    description: String!
    content: String!
    videoUrl: String
    estimatedMinutes: Int!
    sequenceNumber: Int!
    isCompleted: Boolean!
    completedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type Enrollment {
    id: ID!
    course: Course!
    status: EnrollmentStatus!
    enrolledAt: DateTime!
    progress: CourseProgress!
  }

  type CourseProgress {
    enrollmentId: ID!
    completedLessons: Int!
    totalLessons: Int!
    progressPercentage: Float!
    isComplete: Boolean!
  }

  type QuizOption {
    id: ID!
    text: String!
  }

  type QuizQuestion {
    id: ID!
    prompt: String!
    position: Int!
    marks: Int!
    options: [QuizOption!]!
  }

  type QuizManagementOption {
    id: ID!
    text: String!
    isCorrect: Boolean!
  }

  type QuizManagementQuestion {
    id: ID!
    prompt: String!
    position: Int!
    marks: Int!
    correctOptionId: ID!
    options: [QuizManagementOption!]!
  }

  type QuizAttemptAnswer {
    questionId: ID!
    selectedOptionId: ID!
  }

  type QuizAttempt {
    id: ID!
    attemptNumber: Int!
    status: String!
    startedAt: DateTime!
    expiresAt: DateTime
    submittedAt: DateTime
    score: Int
    totalMarks: Int
    percentage: Float
    passed: Boolean
    answers: [QuizAttemptAnswer!]!
  }

  type StudentQuiz {
    id: ID!
    courseId: ID!
    title: String!
    description: String!
    passingPercentage: Int!
    durationMinutes: Int
    isRequired: Boolean!
    questions: [QuizQuestion!]!
    activeAttempt: QuizAttempt
    attempts: [QuizAttempt!]!
  }

  type ManagedQuiz {
    id: ID!
    courseId: ID!
    title: String!
    description: String!
    passingPercentage: Int!
    durationMinutes: Int
    isRequired: Boolean!
    questions: [QuizManagementQuestion!]!
  }

  type CourseConnection {
    nodes: [Course!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
  }

  input CourseFilterInput {
    search: String
    category: String
    difficulty: Difficulty
    sort: CourseSort = NEWEST
    page: Int = 1
    pageSize: Int = 12
  }

  input CreateCourseInput {
    title: String!
    description: String!
    categoryId: ID!
    difficulty: Difficulty!
    thumbnailUrl: String
    estimatedMinutes: Int!
    learningObjectives: [String!]!
    prerequisiteCourseIds: [ID!] = []
  }

  input UpdateCourseInput {
    title: String
    description: String
    categoryId: ID
    difficulty: Difficulty
    thumbnailUrl: String
    estimatedMinutes: Int
    learningObjectives: [String!]
    prerequisiteCourseIds: [ID!]
  }

  input CreateLessonInput {
    title: String!
    description: String
    content: String
    videoUrl: String
    estimatedMinutes: Int!
  }

  input UpdateLessonInput {
    title: String
    description: String
    content: String
    videoUrl: String
    estimatedMinutes: Int
  }

  input QuizQuestionInput {
    prompt: String!
    options: [String!]!
    correctOptionIndex: Int!
    marks: Int!
  }

  input SaveQuizInput {
    title: String!
    description: String
    passingPercentage: Int!
    durationMinutes: Int
    isRequired: Boolean!
    questions: [QuizQuestionInput!]!
  }

  extend type Query {
    categories: [Category!]!
    adminCategories: [Category!]!
    courses(filter: CourseFilterInput): CourseConnection!
    course(id: ID!): Course
    myEnrollments: [Enrollment!]!
    courseProgress(courseId: ID!): CourseProgress
    studentQuiz(courseId: ID!): StudentQuiz
    managedQuiz(courseId: ID!): ManagedQuiz
  }

  extend type Mutation {
    createCategory(name: String!): Category!
    updateCategory(id: ID!, name: String, isActive: Boolean): Category!
    createCourse(input: CreateCourseInput!): Course!
    updateCourse(id: ID!, input: UpdateCourseInput!): Course!
    deleteCourse(id: ID!, confirmationTitle: String!): Boolean!
    publishCourse(id: ID!, isPublished: Boolean!): Course!
    createLesson(courseId: ID!, input: CreateLessonInput!): Lesson!
    updateLesson(id: ID!, input: UpdateLessonInput!): Lesson!
    deleteLesson(id: ID!): Boolean!
    reorderLessons(courseId: ID!, lessonIds: [ID!]!): [Lesson!]!
    enrollCourse(courseId: ID!): Enrollment!
    completeLesson(lessonId: ID!): CourseProgress!
    saveQuiz(courseId: ID!, input: SaveQuizInput!): ManagedQuiz!
    deleteQuiz(courseId: ID!): Boolean!
    startQuizAttempt(quizId: ID!): QuizAttempt!
    saveQuizAnswer(attemptId: ID!, questionId: ID!, optionId: ID!): Boolean!
    submitQuizAttempt(attemptId: ID!): QuizAttempt!
  }
`;
