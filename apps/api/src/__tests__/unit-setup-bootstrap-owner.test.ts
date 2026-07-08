import { beforeEach, describe, expect, mock, test } from 'bun:test';
import { accountMembers, accounts, betterAuthUser } from '@kortix/db';
import { Hono } from 'hono';

const OWNER_ID = '00000000-0000-4000-a000-000000000001';
const RECOVERED_ID = '00000000-0000-4000-a000-000000000002';
const GENERATED_ID = '00000000-0000-4000-a000-000000000003';

type BetterAuthUserRow = { id: string; email: string; role?: string | null };
type AccountRow = {
  accountId: string;
  name: string;
  setupCompleteAt: Date | null;
  setupWizardStep: number;
  updatedAt: Date;
};
type MemberRow = {
  userId: string;
  accountId: string;
  accountRole: 'owner' | 'admin' | 'member';
  isSuperAdmin: boolean;
  joinedAt: Date;
};

let betterAuthRows: BetterAuthUserRow[];
let accountRows: AccountRow[];
let memberRows: MemberRow[];
let createUserCalls: Array<{
  email: string;
  password: string;
  name: string;
  role?: string;
  data?: Record<string, unknown>;
}>;
let generatedIndex: number;
let transactionCount: number;
let transactionTail: Promise<unknown>;

type QueryRow = Record<string, unknown>;
type InsertValues = Record<string, unknown>;
type SelectQuery = {
  from: (nextTable: unknown) => SelectQuery;
  innerJoin: () => SelectQuery;
  where: (nextCondition: unknown) => SelectQuery;
  orderBy: () => SelectQuery;
  limit: (count: number) => Promise<QueryRow[]>;
};

function resetState() {
  betterAuthRows = [];
  accountRows = [];
  memberRows = [];
  createUserCalls = [];
  generatedIndex = 0;
  transactionCount = 0;
  transactionTail = Promise.resolve();
}

function collectConditionValues(condition: unknown): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  const visit = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (typeof node !== 'object') return;

    const record = node as Record<string, unknown>;
    if (record.queryChunks) visit(record.queryChunks);

    const encoder = record.encoder as { name?: string } | undefined;
    if (Object.prototype.hasOwnProperty.call(record, 'value') && encoder?.name) {
      values[encoder.name] = record.value;
    }
  };
  visit(condition);
  return values;
}

function selectRows(table: unknown, condition: unknown): QueryRow[] {
  const values = collectConditionValues(condition);
  const userId = values.user_id as string | undefined;
  const accountId = values.account_id as string | undefined;
  const email = values.email as string | undefined;
  const accountRole = values.account_role as MemberRow['accountRole'] | undefined;

  if (table === betterAuthUser) {
    return betterAuthRows.filter((row) => !email || row.email === email);
  }

  if (table === accountMembers) {
    return memberRows
      .filter(
        (row) =>
          (!userId || row.userId === userId) &&
          (!accountId || row.accountId === accountId) &&
          (!accountRole || row.accountRole === accountRole) &&
          accountRows.some((account) => account.accountId === row.accountId),
      )
      .map((row) => ({ ...row }));
  }

  if (table === accounts) {
    return accountRows
      .filter((row) => !accountId || row.accountId === accountId)
      .map((row) => ({ ...row }));
  }

  return [];
}

function createSelectQuery(_fields: Record<string, unknown> | undefined): SelectQuery {
  let table: unknown;
  let condition: unknown;
  const query: SelectQuery = {
    from(nextTable: unknown) {
      table = nextTable;
      return query;
    },
    innerJoin() {
      return query;
    },
    where(nextCondition: unknown) {
      condition = nextCondition;
      return query;
    },
    orderBy() {
      return query;
    },
    async limit(count: number) {
      return selectRows(table, condition).slice(0, count);
    },
  };
  return query;
}

function insertAccount(values: InsertValues) {
  const accountId = String(values.accountId);
  const exists = accountRows.some((row) => row.accountId === accountId);
  if (!exists) {
    accountRows.push({
      accountId,
      name: String(values.name),
      setupCompleteAt: (values.setupCompleteAt as Date | null | undefined) ?? null,
      setupWizardStep: Number(values.setupWizardStep ?? 0),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
  }
  const inserted = exists ? [] : [{ accountId }];
  return {
    onConflictDoNothing: () => ({
      returning: async () => inserted,
    }),
  };
}

function insertMember(values: InsertValues) {
  const userId = String(values.userId);
  const accountId = String(values.accountId);
  if (!memberRows.some((row) => row.userId === userId && row.accountId === accountId)) {
    memberRows.push({
      userId,
      accountId,
      accountRole: (values.accountRole as MemberRow['accountRole'] | undefined) ?? 'owner',
      isSuperAdmin: Boolean(values.isSuperAdmin ?? false),
      joinedAt: new Date('2026-01-01T00:00:00Z'),
    });
  }
  return {
    onConflictDoNothing: async () => undefined,
  };
}

function createMockDb() {
  return {
    select: (fields?: Record<string, unknown>) => createSelectQuery(fields),
    insert: (table: unknown) => ({
      values: (values: InsertValues) => {
        if (table === accounts) return insertAccount(values);
        if (table === accountMembers) return insertMember(values);
        throw new Error('unexpected insert table');
      },
    }),
    update: (table: unknown) => ({
      set: (values: Partial<AccountRow>) => ({
        where: async (condition: unknown) => {
          if (table !== accounts) return;
          const accountId = collectConditionValues(condition).account_id as string | undefined;
          for (const row of accountRows) {
            if (!accountId || row.accountId === accountId) {
              Object.assign(row, values);
            }
          }
        },
      }),
    }),
    execute: async () => {
      throw new Error('legacy auth.users query should not run in Better Auth mode');
    },
    transaction: async <T>(fn: (tx: { execute: (query: unknown) => Promise<void> }) => Promise<T>) => {
      transactionCount += 1;
      const run = async () => fn({ execute: async () => undefined });
      const result = transactionTail.then(run, run);
      transactionTail = result.catch(() => undefined);
      return result;
    },
  };
}

mock.module('../config', () => ({
  config: {
    KORTIX_AUTH_PROVIDER: 'better_auth',
    KORTIX_BILLING_INTERNAL_ENABLED: false,
    ALLOWED_SANDBOX_PROVIDERS: [],
    isProviderEnabled: () => false,
    getDefaultProvider: () => 'daytona',
  },
}));

mock.module('../shared/db', () => ({
  db: createMockDb(),
  hasDatabase: true,
}));

mock.module('../shared/supabase', () => ({
  getSupabase: () => {
    throw new Error('Supabase admin API should not be used for Better Auth bootstrap');
  },
}));

mock.module('../auth/better-auth', () => ({
  getBetterAuthRuntime: () => ({
    api: {
      createUser: async ({ body }: { body: (typeof createUserCalls)[number] }) => {
        createUserCalls.push(body);
        const id =
          (body.data?.id as string | undefined) ??
          [GENERATED_ID, RECOVERED_ID][generatedIndex++] ??
          GENERATED_ID;
        betterAuthRows.push({ id, email: body.email, role: body.role });
        return { user: { id, email: body.email } };
      },
    },
  }),
}));

const { setupApp } = await import('../setup');

function createApp() {
  const app = new Hono();
  app.route('/v1/setup', setupApp);
  return app;
}

async function bootstrapOwner(email = 'owner@example.test') {
  return createApp().request('/v1/setup/bootstrap-owner', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'password123' }),
  });
}

beforeEach(() => {
  resetState();
});

describe('Better Auth owner bootstrap', () => {
  test('creates the first Better Auth owner and Kortix personal account', async () => {
    const res = await bootstrapOwner();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, created: true, email: 'owner@example.test' });
    expect(createUserCalls).toHaveLength(1);
    expect(createUserCalls[0].role).toBe('admin');
    expect(transactionCount).toBe(1);
    expect(accountRows.map((row) => row.accountId)).toEqual([GENERATED_ID]);
    expect(memberRows).toContainEqual(
      expect.objectContaining({
        userId: GENERATED_ID,
        accountId: GENERATED_ID,
        accountRole: 'owner',
        isSuperAdmin: true,
      }),
    );
    expect(accountRows[0].setupWizardStep).toBe(2);
  });

  test('recovers when the Better Auth user exists but the Kortix account is missing', async () => {
    betterAuthRows.push({ id: OWNER_ID, email: 'owner@example.test', role: 'admin' });

    const res = await bootstrapOwner();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      created: false,
      email: 'owner@example.test',
    });
    expect(createUserCalls).toHaveLength(0);
    expect(accountRows.map((row) => row.accountId)).toEqual([OWNER_ID]);
    expect(memberRows).toContainEqual(
      expect.objectContaining({ userId: OWNER_ID, accountId: OWNER_ID }),
    );
  });

  test('rejects recovery for a pre-existing non-bootstrap Better Auth user', async () => {
    betterAuthRows.push({ id: OWNER_ID, email: 'owner@example.test', role: 'user' });

    const res = await bootstrapOwner();

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      success: false,
      error:
        'Existing Better Auth user was not created by owner bootstrap; complete setup recovery manually',
    });
    expect(createUserCalls).toHaveLength(0);
    expect(accountRows).toHaveLength(0);
    expect(memberRows).toHaveLength(0);
  });

  test('recovers when the Kortix personal owner exists but the Better Auth user is missing', async () => {
    accountRows.push({
      accountId: OWNER_ID,
      name: 'Owner Account',
      setupCompleteAt: null,
      setupWizardStep: 0,
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
    memberRows.push({
      userId: OWNER_ID,
      accountId: OWNER_ID,
      accountRole: 'owner',
      isSuperAdmin: true,
      joinedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const res = await bootstrapOwner();

    expect(res.status).toBe(200);
    expect(createUserCalls[0].data).toEqual({ id: OWNER_ID });
    expect(betterAuthRows).toContainEqual({
      id: OWNER_ID,
      email: 'owner@example.test',
      role: 'admin',
    });
    expect(accountRows[0].setupWizardStep).toBe(2);
  });

  test('rejects re-running bootstrap after a complete owner exists', async () => {
    betterAuthRows.push({ id: OWNER_ID, email: 'owner@example.test', role: 'admin' });
    accountRows.push({
      accountId: OWNER_ID,
      name: 'Owner Account',
      setupCompleteAt: null,
      setupWizardStep: 2,
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
    memberRows.push({
      userId: OWNER_ID,
      accountId: OWNER_ID,
      accountRole: 'owner',
      isSuperAdmin: true,
      joinedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const res = await bootstrapOwner();

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ success: false, error: 'Owner already exists' });
    expect(createUserCalls).toHaveLength(0);
  });

  test('serializes concurrent bootstrap attempts so only one owner is created', async () => {
    const [first, second] = await Promise.all([
      bootstrapOwner('race@example.test'),
      bootstrapOwner('race@example.test'),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
    expect(createUserCalls).toHaveLength(1);
    expect(accountRows).toHaveLength(1);
    expect(memberRows).toHaveLength(1);
    expect(transactionCount).toBe(2);
    const rejected = first.status === 409 ? first : second;
    expect(await rejected.json()).toEqual({ success: false, error: 'Owner already exists' });
  });

  test('rejects mismatched Better Auth user and Kortix orphan owner partial state', async () => {
    betterAuthRows.push({ id: OWNER_ID, email: 'owner@example.test', role: 'admin' });
    accountRows.push({
      accountId: RECOVERED_ID,
      name: 'Other Owner Account',
      setupCompleteAt: null,
      setupWizardStep: 0,
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
    memberRows.push({
      userId: RECOVERED_ID,
      accountId: RECOVERED_ID,
      accountRole: 'owner',
      isSuperAdmin: true,
      joinedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const res = await bootstrapOwner();

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      success: false,
      error:
        'Owner setup is in a partial state; inspect Better Auth users and Kortix account owners',
    });
    expect(createUserCalls).toHaveLength(0);
    expect(accountRows).toHaveLength(1);
  });

  test('reports install-status from complete Better Auth plus Kortix state', async () => {
    let res = await createApp().request('/v1/setup/install-status');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ installed: false });

    betterAuthRows.push({ id: OWNER_ID, email: 'owner@example.test', role: 'admin' });
    accountRows.push({
      accountId: OWNER_ID,
      name: 'Owner Account',
      setupCompleteAt: null,
      setupWizardStep: 2,
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
    memberRows.push({
      userId: OWNER_ID,
      accountId: OWNER_ID,
      accountRole: 'owner',
      isSuperAdmin: true,
      joinedAt: new Date('2026-01-01T00:00:00Z'),
    });

    res = await createApp().request('/v1/setup/install-status');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ installed: true });
  });
});
