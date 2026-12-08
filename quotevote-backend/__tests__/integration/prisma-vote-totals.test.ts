/**
 * Recounting post vote totals from live votes on a real MongoDB (#881).
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { recountVoteTotals } from '~/data/utils/voteTotals';

const prisma = new PrismaClient();
const MARK = 'recount881';
const drifted = '6a0000000000000000008810';
const correct = '6a0000000000000000008811';
const noFields = '6a0000000000000000008812';
const noVotes = '6a0000000000000000008813';
const ours = [drifted, correct, noFields, noVotes];
const tagId = '6a0000000000000000008819';

const cleanup = async (): Promise<void> => {
  await prisma.$runCommandRaw({
    delete: 'posts',
    deletes: [{ q: { title: { $regex: `^${MARK}` } }, limit: 0 }],
  });
  await prisma.$runCommandRaw({
    delete: 'votes',
    deletes: [{ q: { postId: { $in: ours.map((id) => ({ $oid: id })) } }, limit: 0 }],
  });
};

const post = (id: string, totals: Record<string, number>) => ({
  _id: { $oid: id },
  title: `${MARK} ${id}`,
  text: 'body',
  userId: { $oid: tagId },
  groupId: { $oid: tagId },
  created: { $date: '2026-09-01T00:00:00.000Z' },
  ...totals,
});

let n = 0;
const vote = (postId: string, type: 'up' | 'down', extra: Record<string, unknown> = {}) => ({
  postId: { $oid: postId },
  userId: { $oid: `6a00000000000000000088${(20 + n++).toString().padStart(2, '0')}` },
  type,
  created: { $date: '2026-09-02T00:00:00.000Z' },
  ...extra,
});

const totals = async (id: string) => {
  const [row] = (await prisma.post.findRaw({
    filter: { _id: { $oid: id } },
    options: { projection: { upvotes: 1, downvotes: 1 } },
  })) as unknown as { upvotes?: number; downvotes?: number }[];
  return { up: row.upvotes, down: row.downvotes };
};

beforeAll(async () => {
  await cleanup();
  await prisma.$runCommandRaw({
    insert: 'posts',
    documents: [
      // The first version's drift: 8 / 6 stored, one live up vote.
      post(drifted, { upvotes: 8, downvotes: 6 }),
      post(correct, { upvotes: 2, downvotes: 1 }),
      // An older post with no totals at all, and live votes.
      post(noFields, {}),
      // Totals stored but no live votes left.
      post(noVotes, { upvotes: 0, downvotes: 1 }),
    ],
  });
  await prisma.$runCommandRaw({
    insert: 'votes',
    documents: [
      vote(drifted, 'up'),
      vote(drifted, 'up', { deleted: true }),
      vote(drifted, 'down', { deleted: true }),
      // Legacy votes may have no `deleted` field: they're live.
      vote(correct, 'up'),
      vote(correct, 'up', { deleted: false }),
      vote(correct, 'down'),
      vote(noFields, 'down'),
    ],
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

const ourChanges = (report: Awaited<ReturnType<typeof recountVoteTotals>>) =>
  report.changes
    .filter((c) => ours.includes(c.postId))
    .sort((a, b) => (a.postId < b.postId ? -1 : 1));

it('a dry run lists the posts that differ and writes nothing', async () => {
  const report = await recountVoteTotals(prisma);

  expect(report.written).toBe(false);
  expect(ourChanges(report)).toEqual([
    { postId: drifted, stored: { up: 8, down: 6 }, live: { up: 1, down: 0 } },
    { postId: noFields, stored: { up: 0, down: 0 }, live: { up: 0, down: 1 } },
    { postId: noVotes, stored: { up: 0, down: 1 }, live: { up: 0, down: 0 } },
  ]);
  await expect(totals(drifted)).resolves.toEqual({ up: 8, down: 6 });
});

it('a write run sets the live counts, and a second run finds nothing', async () => {
  const report = await recountVoteTotals(prisma, { write: true });

  expect(ourChanges(report).map((c) => c.written)).toEqual([true, true, true]);
  await expect(totals(drifted)).resolves.toEqual({ up: 1, down: 0 });
  await expect(totals(correct)).resolves.toEqual({ up: 2, down: 1 });
  await expect(totals(noFields)).resolves.toEqual({ up: 0, down: 1 });
  await expect(totals(noVotes)).resolves.toEqual({ up: 0, down: 0 });

  expect(ourChanges(await recountVoteTotals(prisma))).toEqual([]);
});
