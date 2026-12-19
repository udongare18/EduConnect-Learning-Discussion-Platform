import { afterEach, describe, expect, it, vi } from 'vitest';
import { gql } from '@apollo/client';
import {
  apolloClient,
  setAccessToken,
  setSessionExpiredHandler,
} from './client.js';

const HEALTH_QUERY = gql`
  query ApolloLinkHealth {
    health
  }
`;

afterEach(async () => {
  setAccessToken(null);
  setSessionExpiredHandler(null);
  await apolloClient.clearStore();
  vi.unstubAllGlobals();
});

describe('Apollo Client 4 link chain', () => {
  it('passes GraphQL results through the RxJS link and attaches the auth token', async () => {
    setAccessToken('test-access-token');
    const fetchMock = vi.fn(async (_url, options) => {
      const authorization = Object.entries(options.headers).find(
        ([name]) => name.toLowerCase() === 'authorization',
      )?.[1];
      expect(authorization).toBe('Bearer test-access-token');
      return new Response(JSON.stringify({ data: { health: 'ok' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apolloClient.query({ query: HEALTH_QUERY, fetchPolicy: 'no-cache' }),
    ).resolves.toMatchObject({ data: { health: 'ok' } });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('notifies the session handler for GraphQL authentication errors', async () => {
    const onExpired = vi.fn();
    setSessionExpiredHandler(onExpired);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            errors: [
              {
                message: 'Your session has expired.',
                extensions: { code: 'UNAUTHENTICATED' },
              },
            ],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      ),
    );

    await expect(
      apolloClient.query({ query: HEALTH_QUERY, fetchPolicy: 'no-cache' }),
    ).rejects.toThrow('Your session has expired.');
    expect(onExpired).toHaveBeenCalledOnce();
  });
});
