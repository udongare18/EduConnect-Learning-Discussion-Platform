export const discussionTypeDefs = `#graphql
  enum DiscussionSort {
    NEWEST
    POPULARITY
  }

  enum ModerationStatus {
    VISIBLE
    HIDDEN
    REMOVED
  }

  type DiscussionComment {
    id: ID!
    postId: ID!
    author: User!
    parentComment: DiscussionComment
    replies: [DiscussionComment!]!
    content: String!
    status: ModerationStatus!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type DiscussionPost {
    id: ID!
    course: Course!
    author: User!
    title: String!
    content: String!
    status: ModerationStatus!
    likeCount: Int!
    commentCount: Int!
    viewerHasLiked: Boolean!
    comments: [DiscussionComment!]!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  type DiscussionPostConnection {
    nodes: [DiscussionPost!]!
    totalCount: Int!
    page: Int!
    pageSize: Int!
  }

  input DiscussionPostFilterInput {
    courseId: ID!
    search: String
    sort: DiscussionSort = NEWEST
    page: Int = 1
    pageSize: Int = 20
  }

  input CreateDiscussionPostInput {
    courseId: ID!
    title: String!
    content: String!
  }

  input UpdateDiscussionPostInput {
    title: String
    content: String
  }

  input AddCommentInput {
    postId: ID!
    parentCommentId: ID
    content: String!
  }

  extend type Query {
    discussionPosts(filter: DiscussionPostFilterInput!): DiscussionPostConnection!
    discussionPost(id: ID!): DiscussionPost
    personalizedFeed(page: Int = 1, pageSize: Int = 20): DiscussionPostConnection!
    moderationQueue(page: Int = 1, pageSize: Int = 20): DiscussionPostConnection!
  }

  extend type Mutation {
    createDiscussionPost(input: CreateDiscussionPostInput!): DiscussionPost!
    updateDiscussionPost(id: ID!, input: UpdateDiscussionPostInput!): DiscussionPost!
    deleteDiscussionPost(id: ID!): Boolean!
    addComment(input: AddCommentInput!): DiscussionComment!
    updateComment(id: ID!, content: String!): DiscussionComment!
    deleteComment(id: ID!): Boolean!
    likePost(id: ID!): Boolean!
    unlikePost(id: ID!): Boolean!
    moderateDiscussionPost(id: ID!, status: ModerationStatus!): DiscussionPost!
    moderateDiscussionComment(id: ID!, status: ModerationStatus!): DiscussionComment!
  }
`;
