import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const betterAuthSchema = pgSchema('better_auth');

const betterAuthTimestamp = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' });

export const betterAuthUser = betterAuthSchema.table(
  'user',
  {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    image: text('image'),
    createdAt: betterAuthTimestamp('created_at').defaultNow().notNull(),
    updatedAt: betterAuthTimestamp('updated_at').defaultNow().notNull(),
    role: text('role'),
    banned: boolean('banned').default(false),
    banReason: text('ban_reason'),
    banExpires: betterAuthTimestamp('ban_expires'),
  },
  (table) => [
    uniqueIndex('idx_better_auth_user_email').on(table.email),
  ],
);

export const betterAuthSession = betterAuthSchema.table(
  'session',
  {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    expiresAt: betterAuthTimestamp('expires_at').notNull(),
    token: text('token').notNull(),
    createdAt: betterAuthTimestamp('created_at').defaultNow().notNull(),
    updatedAt: betterAuthTimestamp('updated_at').defaultNow().notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: uuid('user_id')
      .notNull()
      .references(() => betterAuthUser.id, { onDelete: 'cascade' }),
    impersonatedBy: uuid('impersonated_by').references(() => betterAuthUser.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    uniqueIndex('idx_better_auth_session_token').on(table.token),
    index('idx_better_auth_session_user_id').on(table.userId),
  ],
);

export const betterAuthAccount = betterAuthSchema.table(
  'account',
  {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => betterAuthUser.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: betterAuthTimestamp('access_token_expires_at'),
    refreshTokenExpiresAt: betterAuthTimestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: betterAuthTimestamp('created_at').defaultNow().notNull(),
    updatedAt: betterAuthTimestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_better_auth_account_user_id').on(table.userId),
    uniqueIndex('idx_better_auth_account_provider_account').on(table.providerId, table.accountId),
  ],
);

export const betterAuthVerification = betterAuthSchema.table(
  'verification',
  {
    id: uuid('id').primaryKey().defaultRandom().notNull(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: betterAuthTimestamp('expires_at').notNull(),
    createdAt: betterAuthTimestamp('created_at').defaultNow().notNull(),
    updatedAt: betterAuthTimestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_better_auth_verification_identifier').on(table.identifier),
  ],
);

export const betterAuthJwks = betterAuthSchema.table('jwks', {
  id: uuid('id').primaryKey().defaultRandom().notNull(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: betterAuthTimestamp('created_at').defaultNow().notNull(),
  expiresAt: betterAuthTimestamp('expires_at'),
});

export const betterAuthAdapterSchema = {
  user: betterAuthUser,
  session: betterAuthSession,
  account: betterAuthAccount,
  verification: betterAuthVerification,
  jwks: betterAuthJwks,
} as const;

export const betterAuthUserRelations = relations(betterAuthUser, ({ many }) => ({
  sessions: many(betterAuthSession),
  accounts: many(betterAuthAccount),
}));

export const betterAuthSessionRelations = relations(betterAuthSession, ({ one }) => ({
  user: one(betterAuthUser, {
    fields: [betterAuthSession.userId],
    references: [betterAuthUser.id],
  }),
  impersonatedUser: one(betterAuthUser, {
    fields: [betterAuthSession.impersonatedBy],
    references: [betterAuthUser.id],
  }),
}));

export const betterAuthAccountRelations = relations(betterAuthAccount, ({ one }) => ({
  user: one(betterAuthUser, {
    fields: [betterAuthAccount.userId],
    references: [betterAuthUser.id],
  }),
}));
