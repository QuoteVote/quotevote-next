import type { VoteTotalsChange, VoteTotalsPrisma, VoteTotalsReport } from '~/types/voteTotals';

type RawId = { $oid?: unknown } | string | null | undefined;

const idOf = (value: RawId): string | null => {
  if (typeof value === 'string') return value;
  const oid = value?.$oid;
  return typeof oid === 'string' ? oid : null;
};

/** Raw reads return Extended JSON, so numbers may arrive wrapped, e.g. `{ $numberInt }`. */
const countOf = (value: unknown): number => {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object') {
    const n = Number(Object.values(value)[0]);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};

/**
 * Compares every post's stored `upvotes` and `downvotes` with its live (not deleted) votes, and
 * with `write` sets the stored totals to the live counts (#881).
 *
 * The first version only ever added to the totals: removing a vote never subtracted, and one
 * path set `downvotes` from `upvotes`. 2.0 adjusts the stored totals relative to what's there, so
 * that drift stays until it's recounted. Each write only applies if the post's totals are still
 * what was read, so a vote cast during the run is never overwritten; that post is reported as
 * not written and a second run picks it up. `votedBy` is left as it is.
 */
export async function recountVoteTotals(
  prisma: VoteTotalsPrisma,
  { write = false }: { write?: boolean } = {}
): Promise<VoteTotalsReport> {
  const liveRows = (await prisma.vote.aggregateRaw({
    pipeline: [
      // Legacy votes may lack `deleted`, so match on "not true" rather than false.
      { $match: { deleted: { $ne: true }, type: { $in: ['up', 'down'] } } },
      { $group: { _id: { postId: '$postId', type: '$type' }, count: { $sum: 1 } } },
    ],
  })) as unknown as { _id: { postId: RawId; type: string }; count: unknown }[];

  const live = new Map<string, { up: number; down: number }>();
  for (const row of liveRows) {
    const postId = idOf(row._id.postId);
    if (!postId) continue;
    const entry = live.get(postId) ?? { up: 0, down: 0 };
    entry[row._id.type === 'up' ? 'up' : 'down'] += countOf(row.count);
    live.set(postId, entry);
  }

  const posts = (await prisma.post.findRaw({
    options: { projection: { _id: 1, upvotes: 1, downvotes: 1 } },
  })) as unknown as { _id: RawId; upvotes?: unknown; downvotes?: unknown }[];

  const changes: VoteTotalsChange[] = [];
  for (const post of posts) {
    const postId = idOf(post._id);
    if (!postId) continue;
    const stored = { up: countOf(post.upvotes), down: countOf(post.downvotes) };
    const counted = live.get(postId) ?? { up: 0, down: 0 };
    if (stored.up !== counted.up || stored.down !== counted.down) {
      changes.push({ postId, stored, live: counted });
    }
  }

  if (write) {
    for (const change of changes) {
      // Matches the stored values as read, including a missing field read as 0.
      const was = (field: string, value: number) =>
        value === 0
          ? { $or: [{ [field]: 0 }, { [field]: { $exists: false } }, { [field]: null }] }
          : { [field]: value };
      const result = (await prisma.$runCommandRaw({
        update: 'posts',
        updates: [
          {
            q: {
              _id: { $oid: change.postId },
              $and: [was('upvotes', change.stored.up), was('downvotes', change.stored.down)],
            },
            u: { $set: { upvotes: change.live.up, downvotes: change.live.down } },
          },
        ],
      })) as { n?: unknown; ok?: unknown; writeErrors?: unknown };
      if (Array.isArray(result.writeErrors) && result.writeErrors.length > 0) {
        throw new Error(`Writing the totals of post ${change.postId} failed`);
      }
      change.written = countOf(result.n) === 1;
    }
  }

  return { postsChecked: posts.length, changes, written: write };
}

/** The report as printed by `pnpm votes:recount`: ids and numbers only. */
export function formatVoteTotalsReport(report: VoteTotalsReport): string {
  const lines = [
    `${report.postsChecked} posts checked, ${report.changes.length} with totals that don't match their live votes.`,
  ];
  for (const c of report.changes) {
    const status = !report.written
      ? ''
      : c.written
        ? '  written'
        : '  changed meanwhile, not written';
    lines.push(
      `  ${c.postId}: stored ${c.stored.up} up / ${c.stored.down} down, live ${c.live.up} up / ${c.live.down} down${status}`
    );
  }
  if (!report.written && report.changes.length > 0) {
    lines.push('Dry run: nothing was written. Run with --write to set these totals.');
  }
  return lines.join('\n');
}
