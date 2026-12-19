import { GraphQLError } from 'graphql';

export function badInput(message, extensions = {}) {
  return new GraphQLError(message, {
    extensions: { code: 'BAD_USER_INPUT', ...extensions },
  });
}

export function unauthenticated() {
  return new GraphQLError('Your session has expired. Please sign in again.', {
    extensions: { code: 'UNAUTHENTICATED' },
  });
}

export function forbidden(
  message = 'You do not have permission to perform this action.',
) {
  return new GraphQLError(message, {
    extensions: { code: 'FORBIDDEN' },
  });
}

export function notFound(message) {
  return new GraphQLError(message, {
    extensions: { code: 'NOT_FOUND' },
  });
}

export function conflict(message) {
  return new GraphQLError(message, {
    extensions: { code: 'CONFLICT' },
  });
}
