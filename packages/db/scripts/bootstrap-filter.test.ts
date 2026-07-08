import { describe, expect, test } from 'bun:test';
import { isOptionalFreshSelfHostBootstrapStatement } from './bootstrap-filter';

describe('isOptionalFreshSelfHostBootstrapStatement', () => {
  test('skips pg_net extension creation for Better Auth fresh self-host', () => {
    expect(
      isOptionalFreshSelfHostBootstrapStatement(
        'create extension if not exists pg_net;',
        'better_auth_fresh_self_host',
      ),
    ).toBe(true);
  });

  test('keeps pg_net required for Supabase-compatible bootstraps', () => {
    expect(
      isOptionalFreshSelfHostBootstrapStatement(
        'create extension if not exists pg_net;',
        'supabase_compatible',
      ),
    ).toBe(false);
  });

  test('does not skip unrelated bootstrap statements', () => {
    expect(
      isOptionalFreshSelfHostBootstrapStatement(
        'create extension if not exists pgcrypto;',
        'better_auth_fresh_self_host',
      ),
    ).toBe(false);
  });
});
