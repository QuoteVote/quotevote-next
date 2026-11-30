/**
 * Terms re-acceptance against a real MongoDB (#723): accepting twice keeps one record,
 * earlier versions' records stay, and the version check reads stored acceptances.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test
 * drops the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { termsResolver } from '~/data/resolvers/termsResolver';
import { hasAcceptedTerms } from '~/data/utils/termsAcceptance';
import { CURRENT_TERMS_VERSION } from '~/data/utils/termsPolicy';
import type { GraphQLContext } from '~/types/graphql';

const prisma = new PrismaClient();
const EMAIL = 'member@terms-723.test';
let userId: string;

const cleanUp = async () => {
  const user = await prisma.user.findFirst({ where: { email: EMAIL }, select: { id: true } });
  if (user) await prisma.termsAcceptance.deleteMany({ where: { userId: user.id } });
  await prisma.$runCommandRaw({ delete: 'users', deletes: [{ q: { email: EMAIL }, limit: 0 }] });
};

beforeAll(async () => {
  await cleanUp();
  // The schema's unique index, as `pnpm db:unique-indexes` creates it on a real database.
  await prisma.$runCommandRaw({
    createIndexes: 'terms_acceptances',
    indexes: [
      {
        key: { userId: 1, termsVersion: 1 },
        name: 'terms_acceptances_userId_termsVersion_key',
        unique: true,
      },
    ],
  });
  const user = await prisma.user.create({
    data: { email: EMAIL, username: 'terms723member' },
    select: { id: true },
  });
  userId = user.id;
  // Accepted at signup, under an earlier version.
  await prisma.termsAcceptance.create({
    data: { userId, termsVersion: '2026-01-01', termsHash: 'old', source: 'invite_completion' },
  });
});

afterAll(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

const context = () => ({ user: { _id: userId }, prisma }) as unknown as GraphQLContext;

it('keeps one record when the member accepts twice, and the earlier one stays', async () => {
  const accept = () =>
    termsResolver.Mutation.acceptTerms(null, { termsVersion: CURRENT_TERMS_VERSION }, context());
  await Promise.all([accept(), accept()]);
  await accept();

  const records = await prisma.termsAcceptance.findMany({
    where: { userId },
    select: { termsVersion: true, source: true },
    orderBy: { termsVersion: 'asc' },
  });
  expect(records).toEqual([
    { termsVersion: '2026-01-01', source: 'invite_completion' },
    { termsVersion: CURRENT_TERMS_VERSION, source: 'reacceptance' },
  ]);
});

it('counts the required version or a later one, and not an earlier one', async () => {
  const at = (version: string) => ({ version, effectiveFrom: new Date('2026-01-01') });
  await expect(hasAcceptedTerms(prisma, userId, at(CURRENT_TERMS_VERSION))).resolves.toBe(true);
  await expect(hasAcceptedTerms(prisma, userId, at('2026-01-01'))).resolves.toBe(true);
  await expect(hasAcceptedTerms(prisma, userId, at('2099-01-01'))).resolves.toBe(false);
});
