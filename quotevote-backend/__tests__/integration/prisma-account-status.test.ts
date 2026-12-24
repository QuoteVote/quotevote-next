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

let adminId: string;
let targetId: string;

const cleanUp = async (): Promise<void> => {
  const users = await prisma.user.findMany({
    where: { email: { in: [ADMIN_EMAIL, TARGET_EMAIL] } },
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
    deletes: [{ q: { email: { $in: [ADMIN_EMAIL, TARGET_EMAIL] } }, limit: 0 }],
  });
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
