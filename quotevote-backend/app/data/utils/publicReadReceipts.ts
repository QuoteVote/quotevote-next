/**
 * Remove the per-message read receipts already stored in posts' discussions (#943).
 *
 * Before #943, reading a post's discussion added the reader and the time to every message.
 * This turns those into one position per reader (the newest message they had read, kept
 * only if it's ahead of their current one), so no unread badge comes back, then empties
 * `readBy` and `readByDetailed` on those messages. Direct chats are not touched.
 *
 * Counts only in the report. Safe to run again: positions only move forward, and emptied
 * messages no longer match.
 */
import type { PrismaClient } from '@prisma/client';
import type { PublicReceiptsReport } from '~/types/publicReadReceipts';

type ReceiptsPrisma = Pick<PrismaClient, 'messageRoom' | 'message' | '$runCommandRaw'>;

type RawId = { _id: { $oid: string } };
type NewestRead = {
  _id: { room: { $oid: string }; user: { $oid: string } };
  last: { $oid: string };
};

/** Messages that still carry a reader or a read time. */
const HAS_RECEIPTS = {
  $or: [{ 'readBy.0': { $exists: true } }, { 'readByDetailed.0': { $exists: true } }],
};

async function postRoomIds(prisma: ReceiptsPrisma): Promise<string[]> {
  const rows = (await prisma.messageRoom.findRaw({
    filter: { messageType: 'POST' },
    options: { projection: { _id: 1 } },
  })) as unknown as RawId[];
  return rows.map((row) => row._id.$oid);
}

/** Rooms that have a post but aren't marked as a post's discussion: reported, left alone. */
async function unclassifiedRooms(prisma: ReceiptsPrisma): Promise<number> {
  const rows = (await prisma.messageRoom.findRaw({
    filter: { postId: { $type: 'objectId' }, messageType: { $ne: 'POST' } },
    options: { projection: { _id: 1 } },
  })) as unknown as RawId[];
  return rows.length;
}

export async function clearPublicReadReceipts(
  prisma: ReceiptsPrisma,
  options: { write?: boolean } = {}
): Promise<PublicReceiptsReport> {
  const roomIds = await postRoomIds(prisma);
  const inPostRooms = { messageRoomId: { $in: roomIds.map((id) => ({ $oid: id })) } };

  const withReceipts = roomIds.length
    ? (
        (await prisma.message.findRaw({
          filter: { ...inPostRooms, ...HAS_RECEIPTS },
          options: { projection: { _id: 1 } },
        })) as unknown as RawId[]
      ).length
    : 0;

  const report: PublicReceiptsReport = {
    write: Boolean(options.write),
    postRooms: roomIds.length,
    unclassifiedRooms: await unclassifiedRooms(prisma),
    messagesWithReceipts: withReceipts,
    positionsSaved: 0,
    messagesCleared: 0,
  };
  if (!options.write || withReceipts === 0) return report;

  // The newest message each reader had read in each discussion.
  const newest = (await prisma.message.aggregateRaw({
    pipeline: [
      { $match: { ...inPostRooms, 'readBy.0': { $exists: true } } },
      { $unwind: '$readBy' },
      { $group: { _id: { room: '$messageRoomId', user: '$readBy' }, last: { $max: '$_id' } } },
    ],
  })) as unknown as NewestRead[];

  for (const row of newest) {
    const user = row._id.user.$oid;
    if (!/^[a-f0-9]{24}$/i.test(user)) continue;
    const current = { $ifNull: [`$lastSeenMessages.${user}`, null] };
    const last = { $toObjectId: row.last.$oid };
    await prisma.$runCommandRaw({
      update: 'messagerooms',
      updates: [
        {
          q: { _id: row._id.room },
          u: [
            {
              $set: {
                lastSeenMessages: {
                  $mergeObjects: [
                    {
                      $cond: [
                        { $eq: [{ $type: '$lastSeenMessages' }, 'object'] },
                        '$lastSeenMessages',
                        {},
                      ],
                    },
                    {
                      [user]: {
                        $cond: [
                          {
                            $and: [
                              { $eq: [{ $type: current }, 'objectId'] },
                              { $gt: [current, last] },
                            ],
                          },
                          current,
                          last,
                        ],
                      },
                    },
                  ],
                },
              },
            },
          ],
        },
      ],
    });
    report.positionsSaved += 1;
  }

  const result = (await prisma.$runCommandRaw({
    update: 'messages',
    updates: [
      {
        q: { ...inPostRooms, ...HAS_RECEIPTS },
        u: { $set: { readBy: [], readByDetailed: [] } },
        multi: true,
      },
    ],
  })) as { nModified?: number; n?: number };
  report.messagesCleared = result.nModified ?? result.n ?? 0;
  return report;
}

/** The report as printed: counts only. */
export function formatPublicReceiptsReport(report: PublicReceiptsReport): string {
  const lines = [
    report.write
      ? "Read receipts in posts' discussions: cleared"
      : "Read receipts in posts' discussions: dry run, nothing changed",
    `Post discussions: ${report.postRooms}`,
    `Messages that still record who read them: ${report.messagesWithReceipts}`,
    `Rooms with a post that aren't marked as its discussion (left alone): ${report.unclassifiedRooms}`,
  ];
  if (report.write) {
    lines.push(
      `Read positions saved: ${report.positionsSaved}`,
      `Messages cleared: ${report.messagesCleared}`
    );
  } else if (report.messagesWithReceipts > 0) {
    lines.push('Run with --write to clear them.');
  }
  return lines.join('\n');
}
