/**
 * Erase a closed account's reputation and invitation links (#944).
 *
 * A member's score is personal data derived from their activity and their invitations, so when
 * their account is closed:
 *  - their stored score (old `_userId` rows and new `userId` rows) and any score embedded on
 *    their own record are removed, so it can't be returned or rebuilt;
 *  - invites they accepted lose the link to their account and their email address. The invite
 *    stays accepted, so the sender keeps the count but nothing ties it to a person;
 *  - older accepted invites with no account link, found only by their email address, lose
 *    that address. They are never linked to anyone, now or later;
 *  - pending invites addressed to them, and pending invites they sent, are cancelled and lose
 *    the address;
 *  - every invite they sent loses the link to them;
 *  - members who invited them and have a stored score get it recalculated without them.
 *
 * Votes and posts are not touched: vote totals on posts stay as they are.
 *
 * Both invite shapes are handled: 2.0's `invitedBy` / `acceptedBy` and the first version's
 * `_inviterId` / `_invitedUserId` (whose accepted status was `joined` or `approved`).
 *
 * Counts only in the report. Safe to run again, including after a restore: each step only
 * matches records that still carry the account's id or address.
 */
import type { PrismaClient } from '@prisma/client';
import { escapeRegExp } from '~/data/resolvers/utils/common';
import { calculateUserReputation, type ReputationPrisma } from '~/data/resolvers/utils/reputation';
import type { ReputationErasureOptions, ReputationErasureReport } from '~/types/accountErasure';

export type ErasurePrisma = ReputationPrisma & Pick<PrismaClient, '$runCommandRaw'>;

type RawId = { _id: { $oid: string } };
type RawInvite = RawId & { invitedBy?: unknown; _inviterId?: unknown };

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Accepted in 2.0 (`accepted`) or in the first version (`joined`, `approved`). */
const ACCEPTED_STATUSES = ['accepted', 'joined', 'approved'];

const oid = (id: string) => ({ $oid: id });

const rawId = (value: unknown): string | null => {
  if (typeof value === 'string') return OBJECT_ID.test(value) ? value : null;
  if (value && typeof value === 'object' && '$oid' in value) {
    const inner = (value as { $oid: unknown }).$oid;
    return typeof inner === 'string' ? inner : null;
  }
  return null;
};

/** An exact, case-insensitive match on the whole address. */
const sameEmail = (email: string) => ({
  $regex: `^${escapeRegExp(email.trim())}$`,
  $options: 'i',
});

async function countRaw(
  find: (args: { filter: object; options: object }) => Promise<unknown>,
  filter: object
): Promise<RawId[]> {
  return (await find({ filter, options: { projection: { _id: 1 } } })) as RawId[];
}

async function update(
  prisma: ErasurePrisma,
  collection: string,
  q: object,
  u: object
): Promise<void> {
  await prisma.$runCommandRaw({
    update: collection,
    updates: [{ q, u, multi: true }],
  } as never);
}

export async function eraseAccountReputation(
  prisma: ErasurePrisma,
  userId: string,
  options: ReputationErasureOptions = {}
): Promise<ReputationErasureReport> {
  if (!OBJECT_ID.test(userId)) throw new Error('Not an account id');
  const id = oid(userId);

  const account = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, reputation: true },
  });
  const email = (options.email ?? account?.email ?? '').trim();

  const scoreFilter = { $or: [{ _userId: id }, { userId: id }] };
  const acceptedFilter = { $or: [{ acceptedBy: id }, { _invitedUserId: id }] };
  const sentFilter = { $or: [{ invitedBy: id }, { _inviterId: id }] };
  const pendingSentFilter = { ...sentFilter, status: 'pending' };
  // Without an address there is nothing to match by email; `$in: []` matches nothing.
  const byEmail = email ? sameEmail(email) : { $in: [] };
  const unlinkedFilter = {
    status: { $in: ACCEPTED_STATUSES },
    email: byEmail,
    acceptedBy: { $in: [null] },
    _invitedUserId: { $in: [null] },
  };
  const pendingReceivedFilter = { status: 'pending', email: byEmail };

  const findInvites = (args: { filter: object; options: object }) =>
    prisma.userInvite.findRaw(args as never);

  const [stored, accepted, unlinked, pendingReceived, sent, pendingSent] = await Promise.all([
    countRaw((args) => prisma.userReputation.findRaw(args as never), scoreFilter),
    findInvites({
      filter: acceptedFilter,
      options: { projection: { _id: 1, invitedBy: 1, _inviterId: 1 } },
    }) as Promise<unknown> as Promise<RawInvite[]>,
    email ? countRaw(findInvites, unlinkedFilter) : Promise.resolve([]),
    email ? countRaw(findInvites, pendingReceivedFilter) : Promise.resolve([]),
    countRaw(findInvites, sentFilter),
    countRaw(findInvites, pendingSentFilter),
  ]);

  // Members who invited this account, other than the account itself.
  const inviterIds = [
    ...new Set(accepted.flatMap((row) => rawId(row.invitedBy) ?? rawId(row._inviterId) ?? [])),
  ].filter((inviter) => inviter !== userId);
  const invitersWithScores = inviterIds.length
    ? ((await prisma.userReputation.findRaw({
        filter: {
          $or: [
            { _userId: { $in: inviterIds.map(oid) } },
            { userId: { $in: inviterIds.map(oid) } },
          ],
        },
        options: { projection: { _id: 1, _userId: 1, userId: 1 } },
      } as never)) as unknown as (RawId & { _userId?: unknown; userId?: unknown })[])
    : [];

  const report: ReputationErasureReport = {
    write: Boolean(options.write),
    accountFound: Boolean(account),
    storedScores: stored.length,
    embeddedScores: account?.reputation ? 1 : 0,
    acceptedInvites: accepted.length,
    unlinkedAcceptedInvites: unlinked.length,
    pendingInvitesReceived: pendingReceived.length,
    invitesSent: sent.length,
    pendingInvitesSent: pendingSent.length,
    invitersRefreshed: invitersWithScores.length,
  };
  if (!options.write) return report;

  if (stored.length) {
    await prisma.$runCommandRaw({
      delete: 'userreputations',
      deletes: [{ q: scoreFilter, limit: 0 }],
    } as never);
  }
  if (account?.reputation) {
    await update(prisma, 'users', { _id: id }, { $unset: { reputation: '' } });
  }
  // Pending first, so the sender link is still there to find them by.
  if (pendingSent.length) {
    await update(prisma, 'userinvites', pendingSentFilter, {
      $set: { status: 'expired', email: '' },
    });
  }
  if (sent.length) {
    await update(prisma, 'userinvites', sentFilter, { $unset: { invitedBy: '', _inviterId: '' } });
  }
  if (accepted.length) {
    await update(prisma, 'userinvites', acceptedFilter, {
      $set: { email: '' },
      $unset: { acceptedBy: '', _invitedUserId: '' },
    });
  }
  if (unlinked.length) {
    await update(prisma, 'userinvites', unlinkedFilter, { $set: { email: '' } });
  }
  if (pendingReceived.length) {
    await update(prisma, 'userinvites', pendingReceivedFilter, {
      $set: { status: 'expired', email: '' },
    });
  }

  // The invites above no longer point at this account, so the new scores leave it out.
  for (const row of invitersWithScores) {
    const inviter = rawId(row._userId) ?? rawId(row.userId);
    if (!inviter) continue;
    const fresh = await calculateUserReputation(prisma, inviter);
    await update(
      prisma,
      'userreputations',
      { _id: oid(row._id.$oid) },
      {
        $set: {
          overallScore: fresh.overallScore,
          inviteNetworkScore: fresh.inviteNetworkScore,
          conductScore: fresh.conductScore,
          activityScore: fresh.activityScore,
          metrics: fresh.metrics,
          lastCalculated: { $date: fresh.lastCalculated.toISOString() },
        },
      }
    );
  }

  return report;
}

export function formatReputationErasureReport(report: ReputationErasureReport): string {
  return [
    report.write ? 'Erased:' : 'Dry run (nothing changed). Would erase:',
    `  account record found:            ${report.accountFound ? 'yes' : 'no'}`,
    `  stored scores:                   ${report.storedScores}`,
    `  score on the account record:     ${report.embeddedScores}`,
    `  accepted invites (linked):       ${report.acceptedInvites}`,
    `  accepted invites (by email):     ${report.unlinkedAcceptedInvites}`,
    `  pending invites to the account:  ${report.pendingInvitesReceived}`,
    `  invites sent:                    ${report.invitesSent}`,
    `  pending invites sent:            ${report.pendingInvitesSent}`,
    `  inviters' scores refreshed:      ${report.invitersRefreshed}`,
  ].join('\n');
}
