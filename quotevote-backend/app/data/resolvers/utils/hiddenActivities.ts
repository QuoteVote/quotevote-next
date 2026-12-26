import type { Prisma, PrismaClient } from '@prisma/client';
import { isLive, unique, whenAny } from '~/data/resolvers/utils/batchLoad';

type HiddenActivitiesPrisma = Pick<PrismaClient, 'post' | 'vote' | 'comment' | 'quote'>;

/** What an activity points at, which decides whether it can still be shown. */
export const ACTIVITY_REF_SELECT = {
  id: true,
  postId: true,
  voteId: true,
  commentId: true,
  quoteId: true,
} as const satisfies Prisma.ActivitySelect;

export type ActivityRef = Prisma.ActivityGetPayload<{ select: typeof ACTIVITY_REF_SELECT }>;

const ID_AND_DELETED = { id: true, deleted: true } as const;

const liveIds = (rows: { id: string; deleted?: boolean | null }[]): Set<string> =>
  new Set(rows.filter(isLive).map((row) => row.id));

/**
 * Activities stay in the database when their post, vote, comment or quote is
 * deleted (deletes are soft) or goes missing, but the activity list has nothing
 * to show for them. Returns the ids of those activities, so the count and the
 * pages leave them out too. Deleted flags are read in code, since legacy records
 * may not have the field and a `deleted` filter in the query would skip them.
 */
export async function findHiddenActivityIds(
  prisma: HiddenActivitiesPrisma,
  refs: ActivityRef[]
): Promise<string[]> {
  if (refs.length === 0) return [];

  const [posts, votes, comments, quotes] = await Promise.all([
    whenAny(unique(refs.map((r) => r.postId)), (ids) =>
      prisma.post.findMany({ where: { id: { in: ids } }, select: ID_AND_DELETED })
    ),
    whenAny(unique(refs.map((r) => r.voteId)), (ids) =>
      prisma.vote.findMany({ where: { id: { in: ids } }, select: ID_AND_DELETED })
    ),
    whenAny(unique(refs.map((r) => r.commentId)), (ids) =>
      prisma.comment.findMany({ where: { id: { in: ids } }, select: ID_AND_DELETED })
    ),
    whenAny(unique(refs.map((r) => r.quoteId)), (ids) =>
      prisma.quote.findMany({ where: { id: { in: ids } }, select: ID_AND_DELETED })
    ),
  ]);

  const livePosts = liveIds(posts);
  const liveVotes = liveIds(votes);
  const liveComments = liveIds(comments);
  const liveQuotes = liveIds(quotes);

  return refs
    .filter(
      (r) =>
        !r.postId ||
        !livePosts.has(r.postId) ||
        (r.voteId != null && !liveVotes.has(r.voteId)) ||
        (r.commentId != null && !liveComments.has(r.commentId)) ||
        (r.quoteId != null && !liveQuotes.has(r.quoteId))
    )
    .map((r) => r.id);
}
