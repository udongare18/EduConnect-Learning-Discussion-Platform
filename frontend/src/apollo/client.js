import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from '@apollo/client';
import { map } from 'rxjs';

let accessToken = null;
let sessionExpiredHandler = null;

export function setAccessToken(token) {
  accessToken = token;
}

export function setSessionExpiredHandler(handler) {
  sessionExpiredHandler = handler;
}

const authenticationLink = new ApolloLink((operation, forward) => {
  const persistedToken =
    typeof window !== 'undefined'
      ? window.sessionStorage.getItem('educonnect-access-token')
      : null;
  const token = accessToken ?? persistedToken;
  operation.setContext(({ headers = {} }) => ({
    headers: {
      ...headers,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  }));
  return forward(operation);
});

const sessionLink = new ApolloLink((operation, forward) =>
  forward(operation).pipe(map((response) => {
    if (
      response.errors?.some(
        (error) => error.extensions?.code === 'UNAUTHENTICATED',
      )
    ) {
      sessionExpiredHandler?.();
    }
    return response;
  })),
);

const httpLink = new HttpLink({
  uri: import.meta.env.VITE_GRAPHQL_URL || 'http://127.0.0.1:4000/graphql',
});

export const apolloClient = new ApolloClient({
  link: ApolloLink.from([sessionLink, authenticationLink, httpLink]),
  cache: new InMemoryCache(),
  connectToDevTools: import.meta.env.DEV,
});
