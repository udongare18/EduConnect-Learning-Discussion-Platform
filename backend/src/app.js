import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express5';
import { depthLimit } from '@graphile/depth-limit';
import { GraphQLError } from 'graphql';
import { getComplexity, simpleEstimator } from 'graphql-query-complexity';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { createContext } from './graphql/context.js';
import { createDataLoaders } from './graphql/dataloaders/index.js';
import { resolvers, typeDefs } from './graphql/schema.js';

const SAFE_GRAPHQL_ERROR = 'Something went wrong. Please try again.';
const MAX_QUERY_COMPLEXITY = 1_000;

function complexityLimitPlugin() {
  return {
    async requestDidStart() {
      return {
        didResolveOperation({ request, document, schema }) {
          const complexity = getComplexity({
            schema,
            query: document,
            variables: request.variables ?? {},
            estimators: [simpleEstimator({ defaultComplexity: 1 })],
          });
          if (complexity > MAX_QUERY_COMPLEXITY) {
            throw new GraphQLError('GraphQL query complexity limit exceeded.', {
              extensions: { code: 'QUERY_COMPLEXITY_LIMIT' },
            });
          }
        },
      };
    },
  };
}

export async function createApp() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }

  const app = express();
  const production = process.env.NODE_ENV === 'production';
  const configuredFrontend = new URL(
    process.env.FRONTEND_URL || 'http://localhost:5173',
  );
  const allowedFrontendOrigins = new Set([configuredFrontend.origin]);
  if (
    !production &&
    ['localhost', '127.0.0.1'].includes(configuredFrontend.hostname)
  ) {
    for (const hostname of ['localhost', '127.0.0.1']) {
      const localFrontend = new URL(configuredFrontend);
      localFrontend.hostname = hostname;
      allowedFrontendOrigins.add(localFrontend.origin);
    }
  }
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 150,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      errors: [
        {
          message: 'Too many requests. Please try again later.',
          extensions: { code: 'RATE_LIMITED' },
        },
      ],
    },
    skip: () => process.env.NODE_ENV === 'test',
  });

  app.disable('x-powered-by');
  app.use(helmet());
  app.use('/graphql', (request, response, next) => {
    const requestsHtml =
      request.method === 'GET' &&
      request.headers.accept?.includes('text/html');
    if (!production && requestsHtml) {
      response.removeHeader('Content-Security-Policy');
    }
    next();
  });
  app.get('/health', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });
  app.use(
    '/graphql',
    cors({
      origin: (origin, callback) => {
        callback(null, !origin || allowedFrontendOrigins.has(origin));
      },
    }),
    apiLimiter,
    express.json({ limit: '100kb' }),
  );

  const apollo = new ApolloServer({
    typeDefs,
    resolvers,
    validationRules: [depthLimit({ maxDepth: 8, maxListDepth: 3 })],
    plugins: [complexityLimitPlugin()],
    introspection: !production,
    formatError(formattedError) {
      if (formattedError.extensions?.code === 'INTERNAL_SERVER_ERROR') {
        return {
          ...formattedError,
          message: SAFE_GRAPHQL_ERROR,
          extensions: { code: 'INTERNAL_SERVER_ERROR' },
        };
      }
      return formattedError;
    },
  });
  await apollo.start();

  app.use(
    '/graphql',
    expressMiddleware(apollo, {
      context: async ({ req }) => {
        const context = await createContext({ req });
        return {
          ...context,
          loaders: createDataLoaders(context.user?.id),
        };
      },
    }),
  );

  app.locals.apollo = apollo;
  return app;
}
