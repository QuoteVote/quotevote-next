/**
 * What a member has read in a post's discussion (#943).
 *
 * A post's discussion is public, so it doesn't record who read each message. Each member
 * has one position per discussion instead: the newest message they've seen, kept in the
 * room's `lastSeenMessages` under their id. It only moves forward, and it's used for
 * nothing but that member's own unread count. Direct chats still keep per-message reads.
 */
import type { PrismaClient } from '@prisma/client';

type ReadsPrisma = Pick<PrismaClient, 'message' | 'messageRoom' | '$runCommandRaw'>;

const OBJECT_ID = /^[a-f0-9]{24}$/i;

type RawId = { _id: { $oid: string } };
type RawRoomPositions = { _id: { $oid: string }; lastSeenMessages?: Record<string, unknown> };

/** The id stored for a position: a plain string or an `{ $oid }` from the raw driver. */
function positionId(value: unknown): string | null {
  if (typeof value === 'string' && OBJECT_ID.test(value)) return value;
  if (value && typeof value === 'object' && '$oid' in value) {
    const oid = (value as { $oid: unknown }).$oid;
    return typeof oid === 'string' && OBJECT_ID.test(oid) ? oid : null;
  }
  return null;
}

/** Messages from others in the room after `after` (all of them without it), live only. */
function unreadFilter(roomId: string, viewerId: string, after: string | null) {
  return {
    messageRoomId: { $oid: roomId },
    userId: { $ne: { $oid: viewerId } },
    deleted: { $ne: true },
    ...(after ? { _id: { $gt: { $oid: after } } } : {}),
  };
}

/** This member's position in each of these discussions, by room id. */
export async function readPositions(
  prisma: Pick<PrismaClient, 'messageRoom'>,
  roomIds: string[],
  viewerId: string
): Promise<Map<string, string>> {
  const positions = new Map<string, string>();
  if (roomIds.length === 0 || !OBJECT_ID.test(viewerId)) return positions;
  const rows = (await prisma.messageRoom.findRaw({
    filter: { _id: { $in: roomIds.map((id) => ({ $oid: id })) } },
    options: { projection: { [`lastSeenMessages.${viewerId}`]: 1 } },
  })) as unknown as RawRoomPositions[];
  for (const row of rows) {
    const id = positionId(row.lastSeenMessages?.[viewerId]);
    if (id) positions.set(row._id.$oid, id);
  }
  return positions;
}

/** How many messages from others each discussion has after this member's position. */
export async function countPostRoomUnread(
  prisma: Pick<PrismaClient, 'message' | 'messageRoom'>,
  roomIds: string[],
  viewerId: string
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (roomIds.length === 0) return counts;
  const positions = await readPositions(prisma, roomIds, viewerId);
  const rows = (await prisma.message.findRaw({
    filter: {
      $or: roomIds.map((roomId) => unreadFilter(roomId, viewerId, positions.get(roomId) ?? null)),
    },
    options: { projection: { messageRoomId: 1 } },
  })) as unknown as { messageRoomId: { $oid: string } }[];
  for (const row of rows) {
    const roomId = row.messageRoomId.$oid;
    counts.set(roomId, (counts.get(roomId) ?? 0) + 1);
  }
  return counts;
}

/**
 * Marks a discussion read for this member: moves their position to the newest message, and
 * never back, so a second tab with an older view can't undo it. Returns the ids of the
 * messages that were unread. Nothing is written on the messages themselves.
 */
export async function markPostRoomRead(
  prisma: ReadsPrisma,
  roomId: string,
  viewerId: string
): Promise<RawId[]> {
  if (!OBJECT_ID.test(roomId) || !OBJECT_ID.test(viewerId)) return [];
  const positions = await readPositions(prisma, [roomId], viewerId);
  const unread = (await prisma.message.findRaw({
    filter: unreadFilter(roomId, viewerId, positions.get(roomId) ?? null),
    options: { sort: { _id: 1 }, projection: { _id: 1 } },
  })) as unknown as RawId[];

  const [newest] = (await prisma.message.findRaw({
    filter: { messageRoomId: { $oid: roomId }, deleted: { $ne: true } },
    options: { sort: { _id: -1 }, limit: 1, projection: { _id: 1 } },
  })) as unknown as RawId[];
  if (!newest) return unread;

  const key = `$lastSeenMessages.${viewerId}`;
  const current = { $ifNull: [key, null] };
  await prisma.$runCommandRaw({
    update: 'messagerooms',
    updates: [
      {
        q: { _id: { $oid: roomId } },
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
                    [viewerId]: {
                      // Only forward: keep the stored position if it's newer.
                      $cond: [
                        {
                          $and: [
                            { $eq: [{ $type: current }, 'objectId'] },
                            { $gt: [current, { $toObjectId: newest._id.$oid }] },
                          ],
                        },
                        current,
                        { $toObjectId: newest._id.$oid },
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
  return unread;
}
