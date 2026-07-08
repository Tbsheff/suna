'use client';

import { setBootstrapAuthToken, setCachedAuthToken } from '@/lib/auth-token';
import { clearLegacySupabaseAuthArtifacts } from '@/lib/auth/legacy-supabase-cleanup';
import {
  authApiBaseUrl,
  betterAuthErrorMessage,
  isFreshSelfHostBetterAuth,
} from '@/lib/auth/runtime';
import { getEnv } from '@/lib/env-config';
import { safeGetItem, safeRemoveItem, safeSetItem } from '@/lib/storage/managed-storage';
import { resetClientState } from '@/lib/utils/reset-client-state';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
// Auth tracking moved to AuthEventTracker component (handles OAuth redirects)

export const AUTH_SESSION_CHANGED_EVENT = 'kortix:auth-session-changed';

type AuthContextType = {
  supabase: SupabaseClient | null;
  session: AuthSession | null;
  user: User | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

type AuthSession = Omit<Partial<Session>, 'user'> & { user?: User | null };

type BetterAuthSessionResponse = {
  user?: {
    id?: string;
    email?: string | null;
    createdAt?: string | Date | null;
  } | null;
  session?: {
    id?: string;
    userId?: string;
    createdAt?: string | Date | null;
    expiresAt?: string | Date | null;
  } | null;
} | null;

function toIso(value: string | Date | null | undefined): string | undefined {
  if (!value) return undefined;
  return value instanceof Date ? value.toISOString() : value;
}

function betterAuthUser(data: BetterAuthSessionResponse): User | null {
  if (!data?.user?.id) return null;
  return {
    id: data.user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: data.user.email ?? undefined,
    created_at: toIso(data.user.createdAt) ?? new Date().toISOString(),
    user_metadata: {},
    app_metadata: { provider: 'better_auth' },
  };
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const runtimeEnv = useMemo(() => getEnv(), []);
  const betterAuthMode = isFreshSelfHostBetterAuth(runtimeEnv);
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshBetterAuthSession = useCallback(
    async ({ markLoading = false }: { markLoading?: boolean } = {}) => {
      if (!betterAuthMode) return;
      if (markLoading) setIsLoading(true);

      try {
        clearLegacySupabaseAuthArtifacts();
        const response = await fetch(`${authApiBaseUrl(runtimeEnv)}/get-session`, {
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
          if (response.status !== 401) {
            console.warn(
              '[AuthProvider] Better Auth session check failed:',
              await betterAuthErrorMessage(response, response.statusText),
            );
          }
          setSession(null);
          setUser(null);
          setCachedAuthToken(null);
          setBootstrapAuthToken(null);
          return;
        }

        const data = (await response.json()) as BetterAuthSessionResponse;
        const resolvedUser = betterAuthUser(data);
        setUser(resolvedUser);
        setSession(
          resolvedUser
            ? {
                user: resolvedUser,
                expires_at: data?.session?.expiresAt
                  ? Math.floor(new Date(data.session.expiresAt).getTime() / 1000)
                  : undefined,
              }
            : null,
        );
        setCachedAuthToken(null);
        setBootstrapAuthToken(null);
        if (resolvedUser?.id) {
          const prevUserId = safeGetItem('kortix-last-user-id');
          if (prevUserId && prevUserId !== resolvedUser.id) {
            await resetClientState();
          }
          safeSetItem('kortix-last-user-id', resolvedUser.id);
        }
      } catch (error) {
        console.warn('[AuthProvider] Failed to refresh Better Auth session:', error);
      } finally {
        if (markLoading) setIsLoading(false);
      }
    },
    [betterAuthMode, runtimeEnv],
  );

  useEffect(() => {
    if (betterAuthMode) return;
    let cancelled = false;
    import('@/lib/supabase/client').then(({ createClient }) => {
      if (!cancelled) setSupabase(createClient());
    });
    return () => {
      cancelled = true;
    };
  }, [betterAuthMode]);

  useEffect(() => {
    if (!betterAuthMode) return;

    let cancelled = false;
    async function getInitialBetterAuthSession() {
      await refreshBetterAuthSession({ markLoading: true });
      if (cancelled) setIsLoading(false);
    }

    getInitialBetterAuthSession();

    return () => {
      cancelled = true;
    };
  }, [betterAuthMode, refreshBetterAuthSession]);

  useEffect(() => {
    if (!betterAuthMode) return;
    const onSessionChanged = () => {
      void refreshBetterAuthSession();
    };
    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, onSessionChanged);
    return () => {
      window.removeEventListener(AUTH_SESSION_CHANGED_EVENT, onSessionChanged);
    };
  }, [betterAuthMode, refreshBetterAuthSession]);

  useEffect(() => {
    if (betterAuthMode || !supabase) return;
    const getInitialSession = async () => {
      try {
        const {
          data: { session: currentSession },
        } = await supabase.auth.getSession();

        if (currentSession) {
          // Validate the session against the auth server — catches stale
          // sessions after a DB reset where the JWT is valid but the user
          // no longer exists.
          const { error: userError } = await supabase.auth.getUser();
          if (userError) {
            console.warn('[AuthProvider] Stale session detected, signing out:', userError.message);
            await supabase.auth.signOut();
            setBootstrapAuthToken(null);
            setCachedAuthToken(null);
            setSession(null);
            setUser(null);
            return;
          }
        }

        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        if (currentSession?.access_token) {
          setCachedAuthToken(currentSession.access_token);
          setBootstrapAuthToken(null);
        }

        // Track user ID for cross-account localStorage cleanup
        if (currentSession?.user?.id) {
          const prevUserId = safeGetItem('kortix-last-user-id');
          if (prevUserId && prevUserId !== currentSession.user.id) {
            console.log('[Auth] Initial session: user changed, clearing stale client state');
            await resetClientState();
          }
          safeSetItem('kortix-last-user-id', currentSession.user.id);
        }
      } catch (error) {
        console.warn('[AuthProvider] Failed to bootstrap initial session:', error);
      } finally {
        setIsLoading(false);
      }
    };

    getInitialSession();

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);

      // Functional update: the previous `if (isLoading)` read a stale
      // `isLoading` captured at mount (the effect only depends on `supabase`),
      // so the guard never short-circuited. This is behavior-equivalent but
      // doesn't rely on a stale closure value.
      setIsLoading((prev) => (prev ? false : prev));
      switch (event) {
        case 'SIGNED_IN': {
          if (newSession?.access_token) {
            setCachedAuthToken(newSession.access_token);
            setBootstrapAuthToken(null);
          }
          // Clear stale sandbox/server state if a different user signs in
          // (e.g. signup in same browser without explicit logout first)
          const prevUserId = safeGetItem('kortix-last-user-id');
          const newUserId = newSession?.user?.id;
          if (newUserId && prevUserId && prevUserId !== newUserId) {
            console.log('[Auth] User changed, clearing stale client state');
            await resetClientState();
          }
          if (newUserId) {
            safeSetItem('kortix-last-user-id', newUserId);
          }
          break;
        }
        case 'SIGNED_OUT':
          setBootstrapAuthToken(null);
          setCachedAuthToken(null);
          await resetClientState();
          safeRemoveItem('kortix-last-user-id');
          break;
        case 'TOKEN_REFRESHED':
          if (newSession?.access_token) {
            setCachedAuthToken(newSession.access_token);
            setBootstrapAuthToken(null);
          }
          break;
        case 'MFA_CHALLENGE_VERIFIED':
          if (newSession?.access_token) {
            setCachedAuthToken(newSession.access_token);
            setBootstrapAuthToken(null);
          }
          break;
        default:
      }
    });

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, [betterAuthMode, supabase]);

  const signOut = useCallback(async () => {
    try {
      if (betterAuthMode) {
        await fetch(`${authApiBaseUrl(runtimeEnv)}/sign-out`, {
          method: 'POST',
          credentials: 'include',
        });
        setSession(null);
        setUser(null);
        setCachedAuthToken(null);
        setBootstrapAuthToken(null);
        clearLegacySupabaseAuthArtifacts();
        safeRemoveItem('kortix-last-user-id');
      } else {
        await supabase?.auth.signOut();
      }
      await resetClientState();
    } catch (error) {
      console.error('Error signing out:', error);
    }
  }, [betterAuthMode, runtimeEnv, supabase]);

  // Memoize the context value to prevent cascading re-renders of the entire
  // component tree on every auth state change (e.g. silent token refreshes).
  const value = useMemo<AuthContextType>(
    () => ({ supabase, session, user, isLoading, signOut }),
    [supabase, session, user, isLoading, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
