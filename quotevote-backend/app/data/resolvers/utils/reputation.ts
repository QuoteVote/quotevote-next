import type { PrismaClient } from '@prisma/client';
import { logger } from '~/data/utils/logger';
import { FINISHED_SIGNUP_WHERE } from '~/data/utils/userPrismaMapper';
import type { Reputation, ReputationMetrics } from '~/types/common';

// ============================================================================
// Types
// ============================================================================

export type ReputationPrisma = Pick<
  PrismaClient,
  'user' | 'post' | 'comment' | 'vote' | 'userInvite' | 'userReputation'
>;

export interface ReputationData {
  _userId: string;
  overallScore: number;
  inviteNetworkScore: number;
  conductScore: number;
  activityScore: number;
  metrics: ReputationMetrics;
  lastCalculated: Date;
}

interface RecalculationResult {
  userId: string;
  success: boolean;
  reputation?: ReputationData;
  error?: string;
}

// ============================================================================
// Score Weights
// ============================================================================

const WEIGHTS = {
  INVITE_NETWORK: 0.4,
  CONDUCT: 0.4,
  ACTIVITY: 0.2,
} as const;

/** Legacy user docs lack createdAt/updatedAt — do not select those fields. */
const USER_AGE_SELECT = {
  id: true,
  joined: true,
} as const;

// ============================================================================
// Internal Helpers
// ============================================================================

const countVotesByType = async (
  prisma: ReputationPrisma,
  userId: string
): Promise<{ upvoteCount: number; downvoteCount: number; totalVotes: number }> => {
  // Live votes only: switching a passage response soft-deletes the old one (#542), so
  // counting deleted votes would grow with every switch. Raw, because Prisma can't filter
  // `deleted` and keep legacy votes that never received the field.
  const rows = (await prisma.vote.aggregateRaw({
    pipeline: [
      { $match: { userId: { $oid: userId }, deleted: { $ne: true } } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ],
  })) as unknown as { _id: unknown; count: unknown }[];

  const countOf = (type: string): number => {
    const count = rows.find((row) => row._id === type)?.count;
    return typeof count === 'number' ? count : 0;
  };
  const upvoteCount = countOf('up');
  const downvoteCount = countOf('down');
  return { upvoteCount, downvoteCount, totalVotes: upvoteCount + downvoteCount };
};

const countUserContent = async (
  prisma: ReputationPrisma,
  userId: string
): Promise<{ postCount: number; commentCount: number }> => {
  const [postCount, commentCount] = await Promise.all([
    prisma.post.count({ where: { userId } }),
    prisma.comment.count({ where: { userId } }),
  ]);
  return { postCount, commentCount };
};

// ============================================================================
// Reputation Calculator
// ============================================================================

/**
 * Calculate reputation for a specific user.
 * Overall score = inviteNetwork (40%) + conduct (40%) + activity (20%)
 */
export const calculateUserReputation = async (
  prisma: ReputationPrisma,
  userId: string
): Promise<ReputationData> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new Error('User not found');
    }

    const inviteNetworkScore = await calculateInviteNetworkScore(prisma, userId);
    const conductScore = await calculateConductScore(prisma, userId);
    const activityScore = await calculateActivityScore(prisma, userId);

    const overallScore = Math.round(
      inviteNetworkScore * WEIGHTS.INVITE_NETWORK +
        conductScore * WEIGHTS.CONDUCT +
        activityScore * WEIGHTS.ACTIVITY
    );

    const metrics = await getDetailedMetrics(prisma, userId);

    return {
      _userId: userId,
      overallScore,
      inviteNetworkScore,
      conductScore,
      activityScore,
      metrics,
      lastCalculated: new Date(),
    };
  } catch (error: unknown) {
    const err = error instanceof Error ? error : new Error(String(error));
    logger.error('Error calculating user reputation', {
      error: err.message,
      stack: err.stack,
      userId,
    });
    throw err;
  }
};

/** The highest overall reputation: each part is 0-500 and the weights add up to 1. */
const MAX_OVERALL_SCORE = 500;

/**
 * Calculate invite network score (0-500), from the invites the member sent (#884).
 * Ported from the first version's reputationCalculator, mapped to 2.0's invite records:
 *  - acceptance rate (0-200): accepted invites out of all invites sent
 *  - invitee quality (0-200): the average stored overall reputation of the members who joined
 *  - network size (0-100): 10 points per member who joined, up to 100
 *
 * An invite is `accepted` once its signup is finished; the invitee is the account recorded on
 * the invite when it was accepted, never whoever has its email address now (#944). Invites
 * accepted before that was recorded still count as accepted, but aren't linked to anyone. An invitee's quality is their stored overall score, or for a member with no
 * stored row, their conduct and activity scores. The first version divided the invitee average by 1000, which capped the
 * quality bonus at 100 on a 0-500 overall scale; it's divided by the real maximum here.
 */
export const calculateInviteNetworkScore = async (
  prisma: ReputationPrisma,
  userId: string
): Promise<number> => {
  const invites = await prisma.userInvite.findMany({
    where: { invitedById: userId },
    select: { status: true, acceptedById: true },
  });
  if (invites.length === 0) return 0;

  const accepted = invites.filter((i) => i.status === 'accepted');
  const acceptedIds = [
    ...new Set(accepted.flatMap((i) => (i.acceptedById ? [i.acceptedById] : []))),
  ];
  // Only accounts that are still finished: a closed or reset account isn't counted.
  const joined =
    acceptedIds.length === 0
      ? []
      : await prisma.user.findMany({
          where: { id: { in: acceptedIds }, ...FINISHED_SIGNUP_WHERE },
          select: { id: true },
        });

  let score = Math.round((accepted.length / invites.length) * 200);

  if (joined.length > 0) {
    const ids = joined.map((u) => u.id);
    // Stored rows from the first version keep the owner in `_userId`, so read raw (see
    // loadUserReputation). Nothing in 2.0 writes these rows yet.
    const rows = (await prisma.userReputation.findRaw({
      filter: {
        $or: [
          { _userId: { $in: ids.map((id) => ({ $oid: id })) } },
          { userId: { $in: ids.map((id) => ({ $oid: id })) } },
        ],
      },
      options: { projection: { _userId: 1, userId: 1, overallScore: 1 } },
    })) as unknown as { _userId?: unknown; userId?: unknown; overallScore?: unknown }[];
    const stored = new Map<string, number>();
    for (const row of rows) {
      const owner = rawId(row._userId) ?? rawId(row.userId);
      if (owner) stored.set(owner, rawNumber(row.overallScore));
    }
    // A member with no stored row is scored on conduct and activity only, leaving out their
    // own invite network so the calculation can't recurse through the invite tree.
    const inviteeScores = await Promise.all(
      ids.map(async (id) => {
        const kept = stored.get(id);
        if (kept !== undefined) return kept;
        const [conduct, activity] = await Promise.all([
          calculateConductScore(prisma, id),
          calculateActivityScore(prisma, id),
        ]);
        return conduct * WEIGHTS.CONDUCT + activity * WEIGHTS.ACTIVITY;
      })
    );
    const average = inviteeScores.reduce((sum, v) => sum + v, 0) / ids.length;
    score += Math.round((Math.min(average, MAX_OVERALL_SCORE) / MAX_OVERALL_SCORE) * 200);
  }

  score += Math.min(joined.length * 10, 100);
  return Math.min(score, 500);
};

/**
 * Calculate conduct score (0-500).
 * Based on reports received, voting behavior, and content quality.
 */
export const calculateConductScore = async (
  prisma: ReputationPrisma,
  userId: string
): Promise<number> => {
  let score = 300; // Neutral baseline

  const { upvoteCount, downvoteCount } = await countVotesByType(prisma, userId);

  if (upvoteCount > downvoteCount) {
    score += Math.min((upvoteCount - downvoteCount) * 2, 100);
  }

  const { postCount, commentCount } = await countUserContent(prisma, userId);

  score += Math.min(postCount * 5, 50);
  score += Math.min(commentCount * 2, 50);

  return Math.max(0, Math.min(score, 500));
};

/**
 * Calculate activity score (0-200).
 * Based on posts, comments, votes, and account age.
 */
export const calculateActivityScore = async (
  prisma: ReputationPrisma,
  userId: string
): Promise<number> => {
  let score = 0;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: USER_AGE_SELECT,
  });
  if (!user) return 0;

  const [{ postCount, commentCount }, { totalVotes }] = await Promise.all([
    countUserContent(prisma, userId),
    countVotesByType(prisma, userId),
  ]);

  score += Math.min(postCount * 10, 100);
  score += Math.min(commentCount * 5, 50);
  score += Math.min(totalVotes * 2, 50);

  // Account age bonus (legacy users only have `joined`, not createdAt)
  const joined = user.joined;
  if (joined) {
    const daysSinceJoined = (Date.now() - new Date(joined).getTime()) / (1000 * 60 * 60 * 24);
    score += Math.min(daysSinceJoined * 0.5, 20);
  }

  return Math.min(score, 200);
};

/**
 * Get detailed metrics for a user's reputation dashboard.
 */
export const getDetailedMetrics = async (
  prisma: ReputationPrisma,
  userId: string
): Promise<ReputationMetrics> => {
  const [{ postCount, commentCount }, { upvoteCount, downvoteCount }] = await Promise.all([
    countUserContent(prisma, userId),
    countVotesByType(prisma, userId),
  ]);

  return {
    totalInvitesSent: 0, // TODO: Implement with UserInviteModel
    totalInvitesAccepted: 0, // TODO: Implement with UserInviteModel
    totalInvitesDeclined: 0, // TODO: Implement with UserInviteModel
    averageInviteeReputation: 0, // TODO: Implement with UserReputationModel
    totalReportsReceived: 0, // TODO: Implement with UserReportModel
    totalReportsResolved: 0, // TODO: Implement with UserReportModel
    totalUpvotes: upvoteCount,
    totalDownvotes: downvoteCount,
    totalPosts: postCount,
    totalComments: commentCount,
  };
};

/**
 * Recalculate reputation for all users (admin function).
 */
export const recalculateAllReputations = async (
  prisma: ReputationPrisma
): Promise<RecalculationResult[]> => {
  const users = await prisma.user.findMany({
    select: { id: true },
  });
  const results: RecalculationResult[] = [];

  for (const user of users) {
    try {
      const reputation = await calculateUserReputation(prisma, user.id);
      results.push({ userId: user.id, success: true, reputation });
    } catch (error: unknown) {
      // calculateUserReputation always wraps non-Error throws into Error
      const err = error as Error;
      results.push({ userId: user.id, success: false, error: err.message });
    }
  }

  return results;
};

// ============================================================================
// Profile Reputation
// ============================================================================

export type ProfileReputationPrisma = ReputationPrisma & Pick<PrismaClient, 'userReputation'>;

interface RawReputation {
  _id?: unknown;
  overallScore?: unknown;
  inviteNetworkScore?: unknown;
  conductScore?: unknown;
  activityScore?: unknown;
  metrics?: Record<string, unknown>;
  lastCalculated?: unknown;
}

const METRIC_KEYS = [
  'totalInvitesSent',
  'totalInvitesAccepted',
  'totalInvitesDeclined',
  'averageInviteeReputation',
  'totalReportsReceived',
  'totalReportsResolved',
  'totalUpvotes',
  'totalDownvotes',
  'totalPosts',
  'totalComments',
] as const satisfies readonly (keyof ReputationMetrics)[];

/** Raw reads return Extended JSON, so numbers may arrive wrapped, e.g. `{ $numberDouble }`. */
const rawNumber = (value: unknown): number => {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object') {
    const wrapped = Object.values(value)[0];
    const parsed = Number(wrapped);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const rawDate = (value: unknown): Date | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const inner =
    value && typeof value === 'object' && '$date' in value
      ? (value as { $date: unknown }).$date
      : value;
  const date =
    inner && typeof inner === 'object'
      ? new Date(rawNumber(inner))
      : new Date(inner as string | number);
  return Number.isNaN(date.getTime()) ? null : date;
};

const rawId = (value: unknown): string | null => {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && '$oid' in value) {
    const oid = (value as { $oid: unknown }).$oid;
    return typeof oid === 'string' ? oid : null;
  }
  return null;
};

export type ProfileReputation = Reputation & { _userId: string };

// Field resolvers on the UserReputation type don't run, so the shape is final
// here. The schema declares scores and metrics as Int, and legacy stores fractions.
const toProfileReputation = (
  id: string,
  userId: string,
  source: RawReputation | ReputationData
): ProfileReputation => ({
  _id: id,
  _userId: userId,
  userId,
  overallScore: Math.round(rawNumber(source.overallScore)),
  inviteNetworkScore: Math.round(rawNumber(source.inviteNetworkScore)),
  conductScore: Math.round(rawNumber(source.conductScore)),
  activityScore: Math.round(rawNumber(source.activityScore)),
  metrics: Object.fromEntries(
    METRIC_KEYS.map((key) => [
      key,
      Math.round(rawNumber((source.metrics as Record<string, unknown> | undefined)?.[key])),
    ])
  ) as unknown as ReputationMetrics,
  lastCalculated: (rawDate(source.lastCalculated) ?? new Date()).toISOString(),
});

/**
 * Reputation shown on a profile. Legacy keeps one stored row per user and
 * refreshes it daily; its owner field is `_userId`, which the Prisma model
 * reads as `userId`, so the row is read raw. A user with no stored row gets a
 * calculated one, which is not saved. Null when the user doesn't exist.
 */
export const loadUserReputation = async (
  prisma: ProfileReputationPrisma,
  userId: string
): Promise<ProfileReputation | null> => {
  try {
    const rows = (await prisma.userReputation.findRaw({
      filter: { $or: [{ _userId: { $oid: userId } }, { userId: { $oid: userId } }] },
      options: { limit: 1 },
    })) as unknown as RawReputation[];
    const stored = rows[0];
    if (stored) {
      return toProfileReputation(rawId(stored._id) ?? userId, userId, stored);
    }
    return toProfileReputation(userId, userId, await calculateUserReputation(prisma, userId));
  } catch (error: unknown) {
    logger.error('Error loading user reputation', {
      error: error instanceof Error ? error.message : String(error),
      userId,
    });
    return null;
  }
};
