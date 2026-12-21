/**
 * Erasing a closed account's reputation and invitation links on a real MongoDB (#944).
 *
 * A invites B. B closes the account. C later signs up with B's old address. After the erasure:
 * B's stored and embedded scores are gone, no invite links to B or carries B's address, A keeps
 * the accepted count but B and C never count towards A's network, post vote totals are
 * unchanged, and running it again (or replaying it after a restore) changes nothing.
 *
 * Covers both invite shapes: 2.0's `invitedBy` / `acceptedBy` and the first version's
 * `_inviterId` / `_invitedUserId` with status `joined`.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { calculateInviteNetworkScore } from '~/data/resolvers/utils/reputation';
import { eraseAccountReputation } from '~/data/utils/reputationErasure';

const prisma = new PrismaClient();
const SUFFIX = '@erase-944.test';
const inviterA = '6a0000000000000000000a44';
const departedB = '6a0000000000000000000b44';
const newcomerC = '6a0000000000000000000c44';
const inviteeE = '6a0000000000000000000e44';
const otherD = '6a0000000000000000000d44';
const postId = '6a0000000000000000000f44';
const bEmail = `b${SUFFIX}`;

type Doc = Record<string, unknown>;
const oid = (id: string) => ({ $oid: id });
const now = () => ({ $date: new Date().toISOString() });
const ids = [inviterA, departedB, newcomerC, inviteeE, otherD];

const cleanup = async (): Promise<void> => {
  const mine = { $in: ids.map(oid) };
  const byEmail = { $regex: `${SUFFIX.replace('.', '\\.')}$`, $options: 'i' };
  await prisma.$runCommandRaw({
    delete: 'userinvites',
    deletes: [
      {
        q: {
          $or: [
            { email: byEmail },
            { invitedBy: mine },
            { _inviterId: mine },
            { tag: 'erase-944' },
          ],
        },
        limit: 0,
      },
    ],
  });
  await prisma.$runCommandRaw({ delete: 'users', deletes: [{ q: { _id: mine }, limit: 0 }] });
  await prisma.$runCommandRaw({
    delete: 'userreputations',
    deletes: [{ q: { $or: [{ _userId: mine }, { userId: mine }] }, limit: 0 }],
  });
  await prisma.$runCommandRaw({
    delete: 'posts',
    deletes: [{ q: { _id: oid(postId) }, limit: 0 }],
  });
};

const user = (id: string, name: string, extra: Doc = {}) => ({
  _id: oid(id),
  username: `${name}944`,
  email: `${name}${SUFFIX}`,
  hash_password: 'x',
  joined: now(),
  _followingId: [],
  _followersId: [],
  ...extra,
});

const invite = (fields: Doc) => ({
  tag: 'erase-944',
  created: now(),
  createdAt: now(),
  updatedAt: now(),
  ...fields,
});

const invites = (filter: Doc) =>
  prisma.userInvite.findRaw({ filter: { tag: 'erase-944', ...filter } }) as unknown as Promise<
    Doc[]
  >;

beforeAll(async () => {
  await cleanup();
  await prisma.$runCommandRaw({
    insert: 'users',
    documents: [
      user(inviterA, 'a'),
      user(departedB, 'b', { reputation: { overallScore: 320, conductScore: 300 } }),
      user(inviteeE, 'e'),
      user(otherD, 'd'),
    ],
  });
  await prisma.$runCommandRaw({
    insert: 'userinvites',
    documents: [
      // A invited B (2.0 shape).
      invite({
        email: bEmail,
        invitedBy: oid(inviterA),
        acceptedBy: oid(departedB),
        status: 'accepted',
      }),
      // The same in the first version's shape.
      invite({
        email: bEmail,
        _inviterId: oid(inviterA),
        _invitedUserId: oid(departedB),
        status: 'joined',
      }),
      // Accepted before the account was recorded, under a capitalised address.
      invite({ email: bEmail.toUpperCase(), invitedBy: oid(inviterA), status: 'accepted' }),
      // Still waiting, addressed to B.
      invite({ email: bEmail, invitedBy: oid(otherD), status: 'pending' }),
      // B invited E (accepted) and someone else (pending).
      invite({
        email: `e${SUFFIX}`,
        invitedBy: oid(departedB),
        acceptedBy: oid(inviteeE),
        status: 'accepted',
      }),
      invite({ email: `f${SUFFIX}`, invitedBy: oid(departedB), status: 'pending' }),
      // A's other invitee, untouched.
      invite({
        email: `d${SUFFIX}`,
        invitedBy: oid(inviterA),
        acceptedBy: oid(otherD),
        status: 'accepted',
      }),
    ],
  });
  await prisma.$runCommandRaw({
    insert: 'userreputations',
    documents: [
      // B's score in both shapes.
      { _userId: oid(departedB), overallScore: 320 },
      { userId: oid(departedB), overallScore: 320, lastCalculated: now() },
      // A's stored score, still counting B.
      {
        userId: oid(inviterA),
        overallScore: 450,
        inviteNetworkScore: 500,
        lastCalculated: { $date: '2026-01-01T00:00:00.000Z' },
      },
    ],
  });
  await prisma.$runCommandRaw({
    insert: 'posts',
    documents: [
      {
        _id: oid(postId),
        userId: oid(departedB),
        title: 'kept',
        text: 'kept',
        upvotes: 3,
        downvotes: 1,
        created: now(),
      },
    ],
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

it('counts what it would change and changes nothing on a dry run', async () => {
  const report = await eraseAccountReputation(prisma, departedB);
  expect(report).toEqual({
    write: false,
    accountFound: true,
    storedScores: 2,
    embeddedScores: 1,
    acceptedInvites: 2,
    unlinkedAcceptedInvites: 1,
    pendingInvitesReceived: 1,
    invitesSent: 2,
    pendingInvitesSent: 1,
    invitersRefreshed: 1,
  });
  expect(await invites({ acceptedBy: oid(departedB) })).toHaveLength(1);
});

it("erases B's scores and every link and address, and refreshes A without B", async () => {
  await eraseAccountReputation(prisma, departedB, { write: true });

  const scores = (await prisma.userReputation.findRaw({
    filter: { $or: [{ _userId: oid(departedB) }, { userId: oid(departedB) }] },
  })) as unknown as Doc[];
  expect(scores).toHaveLength(0);
  const [b] = (await prisma.user.findRaw({ filter: { _id: oid(departedB) } })) as unknown as Doc[];
  expect(b).not.toHaveProperty('reputation');

  const linked = await invites({
    $or: [
      { acceptedBy: oid(departedB) },
      { _invitedUserId: oid(departedB) },
      { invitedBy: oid(departedB) },
      { _inviterId: oid(departedB) },
      { email: { $regex: `^${bEmail.replace('.', '\\.')}$`, $options: 'i' } },
      { email: `f${SUFFIX}` },
    ],
  });
  expect(linked).toHaveLength(0);

  // Accepted stays accepted (A keeps the count); pending ones are cancelled.
  const fromA = await invites({ invitedBy: oid(inviterA) });
  expect(fromA.map((i) => i.status).sort()).toEqual(['accepted', 'accepted', 'accepted']);
  expect(await invites({ status: 'pending' })).toHaveLength(0);
  expect(await invites({ status: 'expired' })).toHaveLength(2);
  // E's own acceptance is kept; only the link to B as sender is gone.
  expect(await invites({ acceptedBy: oid(inviteeE) })).toHaveLength(1);

  const [aScore] = (await prisma.userReputation.findRaw({
    filter: { userId: oid(inviterA) },
  })) as unknown as Doc[];
  // 3 of 3 accepted: 200. Only D is still linked: conduct 300 * 0.4 = 120 of 500 -> 48. One joined: 10.
  expect(aScore.inviteNetworkScore).toBe(258);
  expect(aScore.lastCalculated).not.toEqual({ $date: '2026-01-01T00:00:00.000Z' });

  const [post] = (await prisma.post.findRaw({ filter: { _id: oid(postId) } })) as unknown as Doc[];
  expect([post.upvotes, post.downvotes]).toEqual([3, 1]);
});

it("never lets a new account with B's old address count towards A", async () => {
  await prisma.$runCommandRaw({
    delete: 'users',
    deletes: [{ q: { _id: oid(departedB) }, limit: 0 }],
  });
  await prisma.$runCommandRaw({
    insert: 'users',
    documents: [user(newcomerC, 'c', { email: bEmail })],
  });
  await prisma.$runCommandRaw({
    insert: 'userreputations',
    documents: [{ userId: oid(newcomerC), overallScore: 500 }],
  });

  await expect(calculateInviteNetworkScore(prisma, inviterA)).resolves.toBe(258);
});

it('changes nothing when run again, or replayed by address after a restore', async () => {
  const again = await eraseAccountReputation(prisma, departedB, { write: true, email: bEmail });
  expect(again).toEqual({
    write: true,
    accountFound: false,
    storedScores: 0,
    embeddedScores: 0,
    acceptedInvites: 0,
    unlinkedAcceptedInvites: 0,
    pendingInvitesReceived: 0,
    invitesSent: 0,
    pendingInvitesSent: 0,
    invitersRefreshed: 0,
  });
});

it('refuses anything that is not an account id', async () => {
  await expect(eraseAccountReputation(prisma, '$where')).rejects.toThrow('Not an account id');
});
