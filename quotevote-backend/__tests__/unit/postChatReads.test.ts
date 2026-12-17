import { countPostRoomUnread, markPostRoomRead, readPositions } from '~/data/utils/postChatReads';
import {
  clearPublicReadReceipts,
  formatPublicReceiptsReport,
} from '~/data/utils/publicReadReceipts';

const me = '6b0000000000000000000a01';
const roomA = '6b00000000000000000000f1';
const roomB = '6b00000000000000000000f2';
const msg = (n: number) => `6b00000000000000000010${n.toString().padStart(2, '0')}`;
const oid = (id: string) => ({ $oid: id });

function fakePrisma() {
  return {
    messageRoom: { findRaw: jest.fn().mockResolvedValue([]) },
    message: {
      findRaw: jest.fn().mockResolvedValue([]),
      aggregateRaw: jest.fn().mockResolvedValue([]),
    },
    $runCommandRaw: jest.fn().mockResolvedValue({ ok: 1, n: 0, nModified: 0 }),
  };
}

describe("read positions in posts' discussions (#943)", () => {
  it("reads only this member's position, as an id, whatever form it's stored in", async () => {
    const prisma = fakePrisma();
    prisma.messageRoom.findRaw.mockResolvedValue([
      { _id: oid(roomA), lastSeenMessages: { [me]: oid(msg(3)) } },
      { _id: oid(roomB), lastSeenMessages: { [me]: msg(7) } },
    ]);

    const positions = await readPositions(prisma as never, [roomA, roomB], me);

    expect([...positions]).toEqual([
      [roomA, msg(3)],
      [roomB, msg(7)],
    ]);
    expect(prisma.messageRoom.findRaw).toHaveBeenCalledWith({
      filter: { _id: { $in: [oid(roomA), oid(roomB)] } },
      options: { projection: { [`lastSeenMessages.${me}`]: 1 } },
    });
  });

  it('never reads positions for an id that could change the query', async () => {
    const prisma = fakePrisma();
    expect((await readPositions(prisma as never, [roomA], '$where')).size).toBe(0);
    expect(prisma.messageRoom.findRaw).not.toHaveBeenCalled();
  });

  it("counts others' live messages after the position, or all of them without one", async () => {
    const prisma = fakePrisma();
    prisma.messageRoom.findRaw.mockResolvedValue([
      { _id: oid(roomA), lastSeenMessages: { [me]: oid(msg(3)) } },
    ]);
    prisma.message.findRaw.mockResolvedValue([
      { messageRoomId: oid(roomA) },
      { messageRoomId: oid(roomB) },
      { messageRoomId: oid(roomB) },
    ]);

    const counts = await countPostRoomUnread(prisma as never, [roomA, roomB], me);

    expect([...counts]).toEqual([
      [roomA, 1],
      [roomB, 2],
    ]);
    expect(prisma.message.findRaw).toHaveBeenCalledWith({
      filter: {
        $or: [
          {
            messageRoomId: oid(roomA),
            userId: { $ne: oid(me) },
            deleted: { $ne: true },
            _id: { $gt: oid(msg(3)) },
          },
          { messageRoomId: oid(roomB), userId: { $ne: oid(me) }, deleted: { $ne: true } },
        ],
      },
      options: { projection: { messageRoomId: 1 } },
    });
  });

  it('marks read by moving only the room position forward, and never writes on messages', async () => {
    const prisma = fakePrisma();
    prisma.message.findRaw
      .mockResolvedValueOnce([{ _id: oid(msg(4)) }, { _id: oid(msg(5)) }])
      .mockResolvedValueOnce([{ _id: oid(msg(6)) }]);

    const unread = await markPostRoomRead(prisma as never, roomA, me);

    expect(unread).toEqual([{ _id: oid(msg(4)) }, { _id: oid(msg(5)) }]);
    expect(prisma.$runCommandRaw).toHaveBeenCalledTimes(1);
    const [command] = prisma.$runCommandRaw.mock.calls[0];
    expect(command.update).toBe('messagerooms');
    expect(command.updates[0].q).toEqual({ _id: oid(roomA) });
    const text = JSON.stringify(command.updates[0].u);
    // Keeps a newer stored position: only forward.
    expect(text).toContain('"$gt"');
    expect(text).toContain(msg(6));
    expect(text).not.toMatch(/readBy/);
  });

  it('writes nothing for a discussion with no live messages', async () => {
    const prisma = fakePrisma();
    expect(await markPostRoomRead(prisma as never, roomA, me)).toEqual([]);
    expect(prisma.$runCommandRaw).not.toHaveBeenCalled();
  });
});

describe("clearing old receipts in posts' discussions (#943)", () => {
  it('only counts on a dry run', async () => {
    const prisma = fakePrisma();
    prisma.messageRoom.findRaw
      .mockResolvedValueOnce([{ _id: oid(roomA) }])
      .mockResolvedValueOnce([{ _id: oid(roomB) }]);
    prisma.message.findRaw.mockResolvedValue([{ _id: oid(msg(1)) }, { _id: oid(msg(2)) }]);

    const report = await clearPublicReadReceipts(prisma as never);

    expect(report).toEqual({
      write: false,
      postRooms: 1,
      unclassifiedRooms: 1,
      messagesWithReceipts: 2,
      positionsSaved: 0,
      messagesCleared: 0,
    });
    expect(prisma.$runCommandRaw).not.toHaveBeenCalled();
    expect(prisma.message.findRaw.mock.calls[0][0].filter.messageRoomId).toEqual({
      $in: [oid(roomA)],
    });
  });

  it("saves each reader's position before clearing, and clears only post discussions", async () => {
    const prisma = fakePrisma();
    prisma.messageRoom.findRaw
      .mockResolvedValueOnce([{ _id: oid(roomA) }])
      .mockResolvedValueOnce([]);
    prisma.message.findRaw.mockResolvedValue([{ _id: oid(msg(1)) }]);
    prisma.message.aggregateRaw.mockResolvedValue([
      { _id: { room: oid(roomA), user: oid(me) }, last: oid(msg(2)) },
      { _id: { room: oid(roomA), user: oid('not-an-id') }, last: oid(msg(2)) },
    ]);
    prisma.$runCommandRaw.mockResolvedValue({ ok: 1, n: 1, nModified: 1 });

    const report = await clearPublicReadReceipts(prisma as never, { write: true });

    expect(report).toMatchObject({ positionsSaved: 1, messagesCleared: 1 });
    const updates = prisma.$runCommandRaw.mock.calls.map(([c]) => c);
    expect(updates.map((c) => c.update)).toEqual(['messagerooms', 'messages']);
    expect(JSON.stringify(updates[0].updates[0].u)).toContain('"$gt"');
    expect(updates[1].updates[0]).toMatchObject({
      q: { messageRoomId: { $in: [oid(roomA)] } },
      u: { $set: { readBy: [], readByDetailed: [] } },
      multi: true,
    });
  });

  it('does nothing when no discussion has receipts left (a rerun)', async () => {
    const prisma = fakePrisma();
    prisma.messageRoom.findRaw
      .mockResolvedValueOnce([{ _id: oid(roomA) }])
      .mockResolvedValueOnce([]);

    const report = await clearPublicReadReceipts(prisma as never, { write: true });

    expect(report).toMatchObject({ messagesWithReceipts: 0, messagesCleared: 0 });
    expect(prisma.$runCommandRaw).not.toHaveBeenCalled();
  });

  it('prints counts only', () => {
    const text = formatPublicReceiptsReport({
      write: true,
      postRooms: 3,
      unclassifiedRooms: 0,
      messagesWithReceipts: 5,
      positionsSaved: 4,
      messagesCleared: 5,
    });
    expect(text).toContain('Messages cleared: 5');
    expect(text).not.toMatch(/[a-f0-9]{24}/);
  });
});
