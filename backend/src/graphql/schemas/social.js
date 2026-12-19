export const socialTypeDefs = `#graphql
  type LearnerConnection {
    nodes: [User!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
  }

  input LearnerFilterInput {
    search: String
    page: Int = 1
    pageSize: Int = 20
  }

  extend type User {
    followerCount: Int!
    followingCount: Int!
    isFollowedByViewer: Boolean!
    recentDiscussionPosts: [DiscussionPost!]!
  }

  extend type Query {
    learners(filter: LearnerFilterInput): LearnerConnection!
    learnerProfile(id: ID!): User
    followers(userId: ID!, page: Int = 1, pageSize: Int = 30): LearnerConnection!
    following(userId: ID!, page: Int = 1, pageSize: Int = 30): LearnerConnection!
    suggestedLearners(limit: Int = 6): [User!]!
  }

  extend type Mutation {
    followUser(userId: ID!): Boolean!
    unfollowUser(userId: ID!): Boolean!
  }
`;
