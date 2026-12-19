import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router-dom';
import {
  CURRENT_USER_QUERY,
  LOGIN_MUTATION,
  REGISTER_MUTATION,
} from '../graphql/operations.js';
import { setAccessToken, setSessionExpiredHandler } from '../apollo/client.js';
import { AuthContext } from './auth-context.js';

export function AuthProvider({ children }) {
  const client = useApolloClient();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [sessionToken, setSessionToken] = useState(() =>
    window.sessionStorage.getItem('educonnect-access-token'),
  );
  const {
    data: currentUserData,
    loading: currentUserLoading,
    error: currentUserError,
    refetch: refetchCurrentUser,
  } = useQuery(CURRENT_USER_QUERY, {
    skip: !sessionToken,
    fetchPolicy: 'network-only',
  });
  const [loginRequest] = useMutation(LOGIN_MUTATION);
  const [registerRequest] = useMutation(REGISTER_MUTATION);

  const currentUser = sessionToken ? user ?? currentUserData?.me ?? null : null;
  const isRestoring = Boolean(sessionToken && currentUserLoading);
  const authError = sessionToken && !currentUserLoading ? currentUserError : null;

  const acceptSession = useCallback(
    async ({ token, user: authenticatedUser }) => {
      setAccessToken(token);
      window.sessionStorage.setItem('educonnect-access-token', token);
      setSessionToken(token);
      setUser(authenticatedUser);
      await client.clearStore();
      navigate('/dashboard');
    },
    [client, navigate],
  );

  const logout = useCallback(async () => {
    setAccessToken(null);
    window.sessionStorage.removeItem('educonnect-access-token');
    setSessionToken(null);
    setUser(null);
    await client.clearStore();
    navigate('/');
  }, [client, navigate]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      void logout();
    });
    return () => setSessionExpiredHandler(null);
  }, [logout]);

  const login = useCallback(
    async (input) => {
      const { data } = await loginRequest({ variables: { input } });
      await acceptSession(data.login);
    },
    [acceptSession, loginRequest],
  );

  const register = useCallback(
    async (input) => {
      const { data } = await registerRequest({ variables: { input } });
      await acceptSession(data.register);
    },
    [acceptSession, registerRequest],
  );

  const value = useMemo(
    () => ({
      user: currentUser,
      login,
      register,
      logout,
      isRestoring,
      authError,
      retrySession: refetchCurrentUser,
    }),
    [
      currentUser,
      login,
      register,
      logout,
      isRestoring,
      authError,
      refetchCurrentUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
