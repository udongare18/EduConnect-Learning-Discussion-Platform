export const reportTypeDefs = `#graphql
  type StudentDashboard {
    totalEnrollments: Int!
    inProgressCourses: Int!
    completedCourses: Int!
    overallProgress: Float!
    recentEnrollments: [Enrollment!]!
    recentActivity: [DiscussionPost!]!
  }

  type InstructorCourseAnalytics {
    courseId: ID!
    courseTitle: String!
    isPublished: Boolean!
    enrollmentCount: Int!
    completedEnrollments: Int!
    averageProgress: Float!
    discussionPosts: Int!
    comments: Int!
  }

  type InstructorDashboard {
    totalCourses: Int!
    publishedCourses: Int!
    unpublishedCourses: Int!
    totalEnrollments: Int!
    averageCompletionPercentage: Float!
    courses: [InstructorCourseAnalytics!]!
  }

  type PopularCourse {
    courseId: ID!
    courseTitle: String!
    instructorId: ID!
    enrollmentCount: Int!
    postCount: Int!
    popularityScore: Int!
  }

  type AdminDashboard {
    totalUsers: Int!
    totalStudents: Int!
    totalInstructors: Int!
    totalCourses: Int!
    totalEnrollments: Int!
    completedEnrollments: Int!
    totalDiscussionPosts: Int!
    totalComments: Int!
    totalLikes: Int!
    totalFollows: Int!
    popularCourses: [PopularCourse!]!
  }

  input AdminUserFilterInput {
    search: String
    role: UserRole
    page: Int = 1
    pageSize: Int = 25
  }

  type AdminUserConnection {
    nodes: [User!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
  }

  extend type Query {
    studentDashboard: StudentDashboard!
    instructorDashboard: InstructorDashboard!
    adminDashboard: AdminDashboard!
    adminUsers(filter: AdminUserFilterInput): AdminUserConnection!
  }

  extend type Mutation {
    setUserActive(userId: ID!, isActive: Boolean!): User!
    setUserRole(userId: ID!, role: PublicRegistrationRole!): User!
  }
`;
