import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  betterAuthAccount,
  betterAuthAdapterSchema,
  betterAuthJwks,
  betterAuthSession,
  betterAuthUser,
  betterAuthVerification,
} from './better-auth';

describe('better_auth schema contract', () => {
  test('keeps Better Auth tables in the better_auth schema with adapter model names', () => {
    expect(Object.keys(betterAuthAdapterSchema).sort()).toEqual([
      'account',
      'jwks',
      'session',
      'user',
      'verification',
    ]);

    expect(getTableConfig(betterAuthUser).schema).toBe('better_auth');
    expect(getTableConfig(betterAuthUser).name).toBe('user');
    expect(getTableConfig(betterAuthSession).name).toBe('session');
    expect(getTableConfig(betterAuthAccount).name).toBe('account');
    expect(getTableConfig(betterAuthVerification).name).toBe('verification');
    expect(getTableConfig(betterAuthJwks).name).toBe('jwks');
  });

  test('uses UUID primary keys for Better Auth identity tables', () => {
    for (const table of [
      betterAuthUser,
      betterAuthSession,
      betterAuthAccount,
      betterAuthVerification,
      betterAuthJwks,
    ]) {
      const id = getTableConfig(table).columns.find((column) => column.name === 'id');
      expect(id?.dataType).toBe('string');
      expect(id?.columnType).toBe('PgUUID');
      expect(id?.primary).toBe(true);
    }
  });
});
