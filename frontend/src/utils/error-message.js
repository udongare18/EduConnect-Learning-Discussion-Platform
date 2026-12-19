const userFacingGraphQLErrorCodes = new Set([
  'BAD_USER_INPUT',
  'CONFLICT',
  'FORBIDDEN',
  'NOT_FOUND',
  'UNAUTHENTICATED',
]);

export function userFacingErrorMessage(error) {
  const graphQLErrors = Array.isArray(error?.errors)
    ? error.errors
    : Array.isArray(error?.graphQLErrors)
      ? error.graphQLErrors
      : [];
  const safeError = graphQLErrors.find(
    (item) =>
      userFacingGraphQLErrorCodes.has(item.extensions?.code) &&
      typeof item.message === 'string' &&
      item.message.length > 0,
  );

  return safeError?.message ?? 'Something went wrong. Please try again.';
}
