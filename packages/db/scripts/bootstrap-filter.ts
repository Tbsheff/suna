import type { AuthBootstrapMode } from './migrate';

export function isOptionalFreshSelfHostBootstrapStatement(
  stmt: string,
  authMode: AuthBootstrapMode,
): boolean {
  if (authMode !== 'better_auth_fresh_self_host') return false;

  return /\bcreate\s+extension\s+if\s+not\s+exists\s+pg_net\b/i.test(stmt);
}
