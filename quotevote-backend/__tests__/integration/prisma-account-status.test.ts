/**
 * Deletion-state staff-transition guards against a real MongoDB (#818).
 *
 * The unit tests prove the resolver predicates; these tests prove those predicates work
 * with Prisma/MongoDB and that a racing enable/disable cannot leave the account active.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * only the synthetic users and staff-action rows it creates.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { userResolver } from '~/data/resolvers/userResolver';
import type { GraphQLContext } from '~/types/graphql';

const prisma = new PrismaClient();
const ADMIN_EMAIL = 'admin@account-status-818.test';
const TARGET_EMAIL = 'target@account-status-818.test';
const LEGACY_EMAIL = 'legacy@account-status-818.test';
const LEGACY_ENABLE_EMAIL = 'legacy-enable@account-status-818.test';

let adminId: string;
let targetId: string;
let legacyId: string;
let legacyEnableId: string;

const cleanUp = async (): Promise<void> => {
  const users = await prisma.user.findMany({
    where: { email: { in: [ADMIN_EMAIL, TARGET_EMAIL, LEGACY_EMAIL, LEGACY_ENABLE_EMAIL] } },
    select: { id: true },
  });
  const ids = users.map((user) => user.id);
  if (ids.length > 0) {
    await prisma.staffAction.deleteMany({
      where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] },
    });
  }
  await prisma.$runCommandRaw({
    delete: 'users',
    deletes: [
      {
        q: { email: { $in: [ADMIN_EMAIL, TARGET_EMAIL, LEGACY_EMAIL, LEGACY_ENABLE_EMAIL] } },
        limit: 0,
      },
    ],
  });
};

/** Creates a user the way legacy did: no accountStatus field on the document at all. */
const createLegacyUser = async (email: string, username: string): Promise<string> => {
  const created = await prisma.user.create({
    data: { email, username, password: 'synthetic-hash' },
    select: { id: true },
  });
  await prisma.$runCommandRaw({
    update: 'users',
    updates: [{ q: { _id: { $oid: created.id } }, u: { $unset: { accountStatus: '' } } }],
  });
  return created.id;
};

beforeAll(async () => {
  await cleanUp();
  const admin = await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      username: 'accountstatus818admin',
      password: 'synthetic-hash',
      isAdmin: true,
      accountStatus: 'active',
    },
    select: { id: true },
  });
  const target = await prisma.user.create({
    data: {
      email: TARGET_EMAIL,
      username: 'accountstatus818target',
      password: 'synthetic-hash',
      accountStatus: 'deletion_in_progress',
    },
    select: { id: true },
  });
  // Legacy accounts, created before accountStatus existed. The field is removed after the
  // insert, because Prisma's @default(active) would otherwise write it.
  legacyId = await createLegacyUser(LEGACY_EMAIL, 'accountstatus818legacy');
  legacyEnableId = await createLegacyUser(LEGACY_ENABLE_EMAIL, 'accountstatus818legacyenable');
  adminId = admin.id;
  targetId = target.id;
});

afterAll(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

const context = (): GraphQLContext =>
  ({
    prisma,
    user: { _id: adminId, admin: true, accountStatus: 'active' },
  }) as unknown as GraphQLContext;

const storedStatus = async (): Promise<string | null | undefined> =>
  (
    await prisma.user.findUnique({
      where: { id: targetId },
      select: { accountStatus: true },
    })
  )?.accountStatus;

/** Reads a user as a raw document, so a missing field stays missing. */
const rawDocument = async (userId: string): Promise<Record<string, unknown>> => {
  const reply = (await prisma.$runCommandRaw({
    find: 'users',
    filter: { _id: { $oid: userId } },
    limit: 1,
  })) as { cursor?: { firstBatch?: Record<string, unknown>[] } };
  return reply.cursor?.firstBatch?.[0] ?? {};
};

/** Milliseconds from a raw Mongo date reply, which arrives as extended JSON or a Date. */
const asMillis = (value: unknown): number => {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object' && value !== null && '$date' in value) {
    return new Date(String((value as { $date: unknown }).$date)).getTime();
  }
  return new Date(String(value)).getTime();
};

it('neither staff mutation overwrites an account already pending deletion', async () => {
  await expect(
    userResolver.Mutation.disableUser(null, { userId: targetId }, context())
  ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  await expect(
    userResolver.Mutation.enableUser(null, { userId: targetId }, context())
  ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });

  await expect(storedStatus()).resolves.toBe('deletion_in_progress');
});

it.each([
  { operation: 'disableUser' as const, initialStatus: 'active' as const },
  { operation: 'enableUser' as const, initialStatus: 'disabled' as const },
])(
  '$operation cannot leave the account accessible when it races deletion',
  async ({ operation, initialStatus }) => {
    await prisma.user.update({
      where: { id: targetId },
      data: { accountStatus: initialStatus },
    });

    const [staffResult, deletionResult] = await Promise.allSettled([
      userResolver.Mutation[operation](null, { userId: targetId }, context()),
      prisma.user.update({
        where: { id: targetId },
        data: { accountStatus: 'deletion_in_progress' },
      }),
    ]);

    expect(deletionResult.status).toBe('fulfilled');
    if (staffResult.status === 'rejected') {
      expect(staffResult.reason).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    } else {
      expect(staffResult.value._id).toBe(targetId);
    }
    await expect(storedStatus()).resolves.toBe('deletion_in_progress');
  }
);

it('disables a legacy account that has no accountStatus field', async () => {
  const before = await rawDocument(legacyId);
  expect(before).not.toHaveProperty('accountStatus');

  const startedAt = Date.now();
  const disabled = await userResolver.Mutation.disableUser(null, { userId: legacyId }, context());
  expect(disabled._id).toBe(legacyId);

  const after = await rawDocument(legacyId);
  expect(after.accountStatus).toBe('disabled');
  // The conditional write sets updatedAt itself, because a raw update bypasses @updatedAt.
  expect(after.updatedAt).toBeDefined();
  expect(asMillis(after.updatedAt)).toBeGreaterThanOrEqual(startedAt - 1000);
});

it('refuses to re-enable a legacy account, because only disabled accounts can be reactivated', async () => {
  await expect(rawDocument(legacyEnableId)).resolves.not.toHaveProperty('accountStatus');

  await expect(
    userResolver.Mutation.enableUser(null, { userId: legacyEnableId }, context())
  ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });

  await expect(rawDocument(legacyEnableId)).resolves.not.toHaveProperty('accountStatus');
});
