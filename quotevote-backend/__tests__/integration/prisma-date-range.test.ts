/**
 * The date filter includes the "To" day on a real MongoDB (#882).
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { postsResolver } from '~/data/resolvers/postsResolver';
import type { GraphQLContext } from '~/types/graphql';

const prisma = new PrismaClient();
const context = { prisma } as unknown as GraphQLContext;
const MARK = 'range882';

const cleanup = () =>
  prisma.$runCommandRaw({
    delete: 'posts',
    deletes: [{ q: { title: { $regex: `^${MARK}` } }, limit: 0 }],
  });

const titles = async (startDateRange: string, endDateRange: string): Promise<string[]> => {
  const result = await postsResolver.Query.posts(
    null,
    { searchKey: MARK, startDateRange, endDateRange, limit: 50 },
    context
  );
  return (result.entities ?? []).map((p) => p?.title ?? '').sort();
};

beforeAll(async () => {
  await cleanup();
  const post = (title: string, created: string) => ({
    title,
    text: 'body',
    userId: { $oid: '6a0000000000000000000882' },
    groupId: { $oid: '6a0000000000000000000883' },
    created: { $date: created },
    pointTimestamp: { $date: created },
    deleted: false,
  });
  await prisma.$runCommandRaw({
    insert: 'posts',
    documents: [
      post(`${MARK} morning`, '2026-09-12T00:00:00.000Z'),
      post(`${MARK} late`, '2026-09-12T23:05:16.000Z'),
      post(`${MARK} next`, '2026-09-13T00:00:00.000Z'),
    ],
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

it('a one-day range returns every post from that day and none from the next (#882)', async () => {
  await expect(titles('2026-09-12', '2026-09-12')).resolves.toEqual([
    `${MARK} late`,
    `${MARK} morning`,
  ]);
});

it('a full timestamp end still cuts off at that moment', async () => {
  await expect(titles('2026-09-12', '2026-09-12T12:00:00.000Z')).resolves.toEqual([
    `${MARK} morning`,
  ]);
});
