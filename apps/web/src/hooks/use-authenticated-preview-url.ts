'use client';

import { getAuthToken } from '@/lib/auth-token';
import { isFreshSelfHostBetterAuth } from '@/lib/auth/runtime';
import { getEnv } from '@/lib/env-config';
import { useServerStore } from '@/stores/server-store';
import {
  appendPreviewToken,
  buildPreviewAuthEndpoint,
  isSubdomainPreviewUrl,
} from '@kortix/sdk/session';
import { useEffect, useState } from 'react';

// The preview-proxy auth helpers now live in the SDK (single source of truth,
// verified against the current `/proxy` + `/v1/p/` surface). Re-exported here so
// existing import sites keep resolving.
export { appendPreviewToken, buildPreviewAuthEndpoint, isSubdomainPreviewUrl };

type PreviewAuthResponse = {
  ok?: boolean;
  preview_token?: string;
};

async function mintPreviewCredential(
  authEndpoint: string,
  token: string | null,
): Promise<string | null> {
  const response = await fetch(authEndpoint, {
    method: 'POST',
    credentials: 'include',
    headers: token
      ? {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        }
      : { 'Content-Type': 'application/json' },
  });
  if (!response.ok) return null;
  try {
    const data = (await response.json()) as PreviewAuthResponse;
    return typeof data.preview_token === 'string' ? data.preview_token : null;
  } catch {
    return null;
  }
}

/**
 * Pre-authenticates preview proxy URLs via cookie-based auth.
 *
 * Returns `null` while authentication is in progress.
 * Consumers MUST check for `null` and show a loading state — never render an
 * iframe with a null or unauthenticated URL.
 *
 * Flow:
 *   1. Fetch Supabase JWT via `getAuthToken()`.
 *   2. Call `POST /v1/p/auth` with `Authorization: Bearer <jwt>` — the backend
 *      validates the token and sets a `__preview_session` HttpOnly cookie.
 *   3. Return the bare preview URL (no `?token=` appended). The cookie handles
 *      auth for all subsequent requests (iframe loads, sub-resources, WS).
 *
 * The cookie is refreshed every 55 seconds to stay ahead of the 1-hour expiry.
 * Also re-authenticates the subdomain map for local-mode previews.
 *
 * @param previewUrl - The proxy URL for the preview iframe (or empty string)
 * @returns The bare preview URL once authenticated, or `null` while loading
 */
export function useAuthenticatedPreviewUrl(previewUrl: string): string | null {
  const [authenticatedUrl, setAuthenticatedUrl] = useState<string | null>(null);
  const serverUrl = useServerStore((s) => s.getActiveServerUrl());

  useEffect(() => {
    if (!previewUrl) {
      setAuthenticatedUrl(null);
      return;
    }

    let cancelled = false;

    async function authenticateAndExpose() {
      const betterAuthMode = isFreshSelfHostBetterAuth(getEnv());
      const token = await getAuthToken();
      if (cancelled) return;

      if (!token && !betterAuthMode) {
        // No token available — expose bare URL (will likely 401, but nothing
        // we can do). Better than hanging in loading state forever.
        setAuthenticatedUrl(previewUrl);
        return;
      }

      const authEndpoint = buildPreviewAuthEndpoint(previewUrl, serverUrl);
      if (!authEndpoint) {
        setAuthenticatedUrl(previewUrl);
        return;
      }

      let previewCredential: string | null = null;

      // Authenticate via POST — sets __preview_session cookie and returns the
      // opaque preview credential for subdomain first-request auth.
      try {
        previewCredential = await mintPreviewCredential(authEndpoint, token);
      } catch {
        // Auth endpoint failed — expose bare URL anyway (will 401 on load,
        // but better than hanging forever).
      }

      // Subdomain previews (p{port}-{sandbox}.host/) cannot receive the host-only
      // /v1/p/ cookie, so pass the opaque preview credential as a one-shot token.
      if (isSubdomainPreviewUrl(previewUrl) && previewCredential) {
        setAuthenticatedUrl(appendPreviewToken(previewUrl, previewCredential));
        return;
      }

      // Also pre-authenticate the subdomain (local mode uses an in-memory
      // map keyed by subdomain, authenticated via a HEAD request with Bearer)
      try {
        await fetch(previewUrl, {
          method: 'HEAD',
          credentials: 'include',
          ...(previewCredential ? { headers: { Authorization: `Bearer ${previewCredential}` } } : {}),
        });
      } catch {
        // Pre-auth failed — proceed anyway, cookie should handle it.
      }

      if (cancelled) return;
      // Path-based previews authenticate via the cookie set above; subdomain
      // previews returned earlier with a ?token.
      setAuthenticatedUrl(previewUrl);
    }

    // Reset to null on every previewUrl change so consumers show loading
    setAuthenticatedUrl(null);
    authenticateAndExpose();

    // Refresh cookie periodically (cookie has 1-hour Max-Age; refresh every 55s)
    const interval = setInterval(() => {
      (async () => {
        const betterAuthMode = isFreshSelfHostBetterAuth(getEnv());
        const token = await getAuthToken();
        if (cancelled || (!token && !betterAuthMode)) return;

        const authEndpoint = buildPreviewAuthEndpoint(previewUrl, serverUrl);
        if (!authEndpoint) {
          return;
        }

        try {
          await mintPreviewCredential(authEndpoint, token);
        } catch {
          // Refresh failed — cookie is still valid for a while
        }
      })();
    }, 55_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [previewUrl, serverUrl]);

  return authenticatedUrl;
}
