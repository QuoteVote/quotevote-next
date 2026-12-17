/**
 * The invite network score on a real MongoDB (#884).
 *
 * Checks the queries the unit tests mock: invites by `invitedBy`, invitees by the account recorded
 * on the invite when it was accepted (never by email, #944) among finished accounts, and stored
 * reputation rows read by the first version's `_userId` as well as `userId`.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { calculateInviteNetworkScore } from '~/data/resolvers/utils/reputation';

const prisma = new PrismaClient();
const SUFFIX = '@invite-884.test';
const inviter = '6a0000000000000000000884';
const legacyInvitee = '6a0000000000000000000885';
const newInvitee = '6a0000000000000000000886';
const unfinished = '6a0000000000000000000887';
/** Has the address of an invite accepted before the accepting account was recorded. */
const addressReuser = '6a0000000000000000000888';

const cleanup = async (): Promise<void> => {
  const byEmail = { email: { $regex: `${SUFFIX.replace('.', '\\.')}$` } };
  await prisma.$runCommandRaw({ delete: 'userinvites', deletes: [{ q: byEmail, limit: 0 }] });
  await prisma.$runCommandRaw({ delete: 'users', deletes: [{ q: byEmail, limit: 0 }] });
  await prisma.$runCommandRaw({
    delete: 'userreputations',
    deletes: [
      { q: { _userId: { $in: [{ $oid: legacyInvitee }, { $oid: addressReuser }] } }, limit: 0 },
    ],
  });
};

const user = (id: string, name: string, finished: boolean) => ({
  _id: { $oid: id },
  username: `${name}884`,
  email: `${name}${SUFFIX}`,
  ...(finished ? { hash_password: 'x' } : {}),
  joined: { $date: new Date().toISOString() },
  _followingId: [],
  _followersId: [],
});

const invite = (name: string, status: string, acceptedBy?: string) => ({
  email: `${name}${SUFFIX}`,
  invitedBy: { $oid: inviter },
  ...(acceptedBy ? { acceptedBy: { $oid: acceptedBy } } : {}),
  status,
  created: { $date: new Date().toISOString() },
  createdAt: { $date: new Date().toISOString() },
  updatedAt: { $date: new Date().toISOString() },
});

beforeAll(async () => {
  await cleanup();
  await prisma.$runCommandRaw({
    insert: 'users',
    documents: [
      user(legacyInvitee, 'legacy', true),
      user(newInvitee, 'fresh', true),
      user(unfinished, 'unfinished', false),
      user(addressReuser, 'reused', true),
    ],
  });
  await prisma.$runCommandRaw({
    insert: 'userinvites',
    documents: [
      invite('legacy', 'accepted', legacyInvitee),
      invite('fresh', 'accepted', newInvitee),
      invite('unfinished', 'accepted', unfinished),
      // Accepted before the account was recorded; its address now belongs to someone else.
      invite('reused', 'accepted'),
      invite('waiting', 'pending'),
    ],
  });
  // A stored row in the first version's shape: the owner in `_userId`.
  await prisma.$runCommandRaw({
    insert: 'userreputations',
    documents: [
      { _userId: { $oid: legacyInvitee }, overallScore: 400 },
      { _userId: { $oid: addressReuser }, overallScore: 500 },
    ],
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

it('scores invites, recorded finished invitees and stored rows by _userId (#884, #944)', async () => {
  // 4 of 5 accepted: 160. Joined: only the recorded, finished accounts, legacy (stored 400) and
  // fresh (no row: conduct 300 * 0.4 = 120). Average 260 of 500: 104. Two joined: 20.
  // The account that now has the unrecorded invite's address (stored 500) is never used.
  await expect(calculateInviteNetworkScore(prisma, inviter)).resolves.toBe(284);
});
