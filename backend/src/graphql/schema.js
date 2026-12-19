import { authTypeDefs } from './schemas/auth.js';
import { courseTypeDefs } from './schemas/courses.js';
import { discussionTypeDefs } from './schemas/discussions.js';
import { rootTypeDefs } from './schemas/root.js';
import { reportTypeDefs } from './schemas/reports.js';
import { socialTypeDefs } from './schemas/social.js';
import { resolvers } from './resolvers/index.js';

export const typeDefs = [
  rootTypeDefs,
  authTypeDefs,
  courseTypeDefs,
  discussionTypeDefs,
  socialTypeDefs,
  reportTypeDefs,
];
export { resolvers };
