#!/usr/bin/env bun
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import {
  betterAuthSession,
  betterAuthUser,
  createDb,
} from '../src';

const databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('Set TEST_DATABASE_URL or DATABASE_URL to run the Better Auth DB smoke test.');
  process.exit(1);
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const db = createDb(databaseUrl, { max: 1 });
const userId = randomUUID();
const sessionId = randomUUID();
const token = `better-auth-smoke-${sessionId}`;
const now = new Date();
const email = `better-auth-smoke-${userId}@example.invalid`;

try {
  await db.insert(betterAuthUser).values({
    id: userId,
    name: 'Better Auth Smoke',
    email,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(betterAuthSession).values({
    id: sessionId,
    token,
    userId,
    expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    createdAt: now,
    updatedAt: now,
  });

  const rows = await db
    .select({
      userId: betterAuthUser.id,
      sessionId: betterAuthSession.id,
      email: betterAuthUser.email,
      token: betterAuthSession.token,
    })
    .from(betterAuthSession)
    .innerJoin(betterAuthUser, eq(betterAuthSession.userId, betterAuthUser.id))
    .where(eq(betterAuthSession.token, token));

  const row = rows[0];
  if (!row || row.userId !== userId || row.sessionId !== sessionId || row.email !== email) {
    throw new Error('Better Auth smoke read did not return the inserted user/session.');
  }
  if (!uuidPattern.test(row.userId) || !uuidPattern.test(row.sessionId)) {
    throw new Error('Better Auth smoke user/session IDs are not UUID-compatible.');
  }

  console.log(`Better Auth smoke ok: user=${row.userId} session=${row.sessionId}`);
} finally {
  await db.delete(betterAuthSession).where(eq(betterAuthSession.id, sessionId));
  await db.delete(betterAuthUser).where(eq(betterAuthUser.id, userId));
}

process.exit(0);
