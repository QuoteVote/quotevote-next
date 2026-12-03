import type { PrismaClient } from '@prisma/client';

type BrokenRoomsPrisma = Pick<PrismaClient, 'messageRoom' | 'message'>;

/** Counts of rooms saved with an empty member (#713). No ids, names or emails. */
export interface BrokenRoomsSummary {
  rooms: number;
  byType: Record<string, number>;
  /** How many of those rooms hold at least one message. */
  withMessages: number;
  messages: number;
  /** Direct rooms with no other member (#848), counted the same way. */
  noOtherMember: {
    rooms: number;
    withMessages: number;
    messages: number;
  };
}

/**
 * Rooms whose `users` holds a null. The current API saved first direct messages from a
 * profile as `[sender, null]` before #713. Prisma can't read them, so the new backend
 * skips them when listing rooms; this lists them for the switch checks.
 */
export const BROKEN_ROOM_FILTER = {
  $and: [{ users: { $exists: true } }, { users: null }],
} as const;

/**
 * Direct rooms whose members are all the same account, or that have no members (#848).
 * The 2.0 backend can't create one ("Cannot message yourself"), so these are older rooms.
 * The chat list leaves them out; this counts them for the switch checks. Rooms with an
 * empty member are counted above, so they're left out here.
 */
export const NO_OTHER_MEMBER_ROOM_FILTER = {
  messageType: 'USER',
  users: { $type: 'array', $ne: null },
  $expr: { $lte: [{ $size: { $setUnion: ['$users', []] } }, 1] },
} as const;

type RoomRow = { _id?: { $oid?: unknown }; messageType?: unknown };

const idsOf = (rows: RoomRow[]): string[] =>
  rows.map((row) => row._id?.$oid).filter((id): id is string => typeof id === 'string');

/** How many of the rooms hold messages, and how many messages they hold. */
async function countMessages(
  prisma: BrokenRoomsPrisma,
  ids: string[]
): Promise<{ withMessages: number; messages: number }> {
  const perRoom =
    ids.length === 0
      ? []
      : await prisma.message.groupBy({
          by: ['messageRoomId'],
          where: { messageRoomId: { in: ids } },
          _count: { _all: true },
        });
  return {
    withMessages: perRoom.length,
    messages: perRoom.reduce((sum, row) => sum + row._count._all, 0),
  };
}

export async function summarizeBrokenRooms(prisma: BrokenRoomsPrisma): Promise<BrokenRoomsSummary> {
  const rows = (await prisma.messageRoom.findRaw({
    filter: BROKEN_ROOM_FILTER,
    options: { projection: { _id: 1, messageType: 1 } },
  })) as unknown as RoomRow[];

  const byType: Record<string, number> = {};
  for (const row of rows) {
    const type = typeof row.messageType === 'string' ? row.messageType : 'unknown';
    byType[type] = (byType[type] ?? 0) + 1;
  }

  const selfRows = (await prisma.messageRoom.findRaw({
    filter: NO_OTHER_MEMBER_ROOM_FILTER,
    options: { projection: { _id: 1 } },
  })) as unknown as RoomRow[];

  return {
    rooms: rows.length,
    byType,
    ...(await countMessages(prisma, idsOf(rows))),
    noOtherMember: { rooms: selfRows.length, ...(await countMessages(prisma, idsOf(selfRows))) },
  };
}
