export const authTypeDefs = `#graphql
  enum UserRole {
    STUDENT
    INSTRUCTOR
    ADMIN
  }

  enum PublicRegistrationRole {
    STUDENT
    INSTRUCTOR
  }

  type UserProfile {
    avatarUrl: String
    bio: String!
    institution: String!
    program: String!
  }

  type User {
    id: ID!
    fullName: String!
    email: String
    role: UserRole!
    isActive: Boolean!
    profile: UserProfile!
    createdAt: DateTime!
  }

  type AuthPayload {
    token: String!
    user: User!
  }

  input RegisterInput {
    fullName: String!
    email: String!
    password: String!
    confirmPassword: String!
    role: PublicRegistrationRole = STUDENT
    invitationCode: String
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input UpdateProfileInput {
    fullName: String
    avatarUrl: String
    bio: String
    institution: String
    program: String
  }

  extend type Query {
    me: User
  }

  extend type Mutation {
    register(input: RegisterInput!): AuthPayload!
    login(input: LoginInput!): AuthPayload!
    updateProfile(input: UpdateProfileInput!): User!
  }
`;
