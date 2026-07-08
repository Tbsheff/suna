import { KORTIX_SUPABASE_AUTH_COOKIE } from '@/lib/supabase/constants';

const LEGACY_SUPABASE_COOKIE_PREFIX = 'sb-';
const LEGACY_SUPABASE_AUTH_FRAGMENT = 'auth-token';

function expireCookie(name: string) {
  document.cookie = `${encodeURIComponent(name)}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function clearLegacySupabaseAuthArtifacts(): void {
  if (typeof document !== 'undefined') {
    for (const rawCookie of document.cookie.split(';')) {
      const name = decodeURIComponent(rawCookie.split('=')[0]?.trim() || '');
      if (
        name === KORTIX_SUPABASE_AUTH_COOKIE ||
        (name.startsWith(LEGACY_SUPABASE_COOKIE_PREFIX) &&
          name.includes(LEGACY_SUPABASE_AUTH_FRAGMENT))
      ) {
        expireCookie(name);
      }
    }
  }

  if (typeof window === 'undefined') return;

  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (
          key &&
          key.startsWith(LEGACY_SUPABASE_COOKIE_PREFIX) &&
          key.includes(LEGACY_SUPABASE_AUTH_FRAGMENT)
        ) {
          storage.removeItem(key);
        }
      }
    } catch {
      // Storage can be unavailable in restricted browser contexts.
    }
  }
}
