/**
 * A post's chat is public, so who read each message and when stays private there (#852).
 * Direct chats keep their read receipts for their members.
 */
import type { GraphQLFieldResolver } from 'graphql';
import { chatResolver } from '~/data/resolvers/chatResolver';
import { ReactionType } from '~/data/types/Reaction';

const me = '60d5ec49ad414d7a8d5464a0';
const bobId = '60d5ec49ad414d7a8d5464a1';
const carolId = '60d5ec49ad414d7a8d5464a2';
const dmId = '60d5ec49ad414d7a8d5464c1';
const postRoomId = '60d5ec49ad414d7a8d5464c3';
const postId = '60d5ec49ad414d7a8d5464b1';
const messageId = '60d5ec49ad414d7a8d5464d1';
const date = new Date('2026-01-01T00:00:00.000Z');
const readAt = new Date('2026-01-02T00:00:00.000Z');

const room = (overrides: Record<string, unknown> = {}) => ({
  id: dmId,
  userIds: [me, bobId],
  postId: null,
  messageType: 'USER',
  isDirect: false,
  title: null,
  avatar: null,
  lastMessageTime: null,
  lastActivity: date,
  created: date,
  ...overrides,
});

const postRoom = () =>
  room({ id: postRoomId, userIds: [me, bobId, carolId], postId, messageType: 'POST' });

/** Bob's message, which Carol has read. */
const record = (overrides: Record<string, unknown> = {}) => ({
  id: messageId,
  messageRoomId: postRoomId,
  userId: bobId,
  userName: null,
  title: null,
  text: 'Hello',
  type: null,
  mutationType: null,
  deleted: false,
  readBy: [carolId],
  readByDetailed: [{ userId: carolId, readAt }],
  deliveredTo: [],
  created: date,
  ...overrides,
});

const createContext = (userId: string | null = me) => ({
  userId,
  user: userId ? { _id: userId } : undefined,
  prisma: {
    messageRoom: {
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findRaw: jest.fn().mockResolvedValue([]),
    },
    message: {
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      findRaw: jest.fn().mockResolvedValue([]),
      groupBy: jest.fn().mockResolvedValue([]),
    },
    post: { findMany: jest.fn().mockResolvedValue([]) },
    comment: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    $runCommandRaw: jest.fn().mockResolvedValue({ ok: 1 }),
  },
  pubsub: { publish: jest.fn() },
});

type Context = ReturnType<typeof createContext>;

const history = (context: Context, roomId: string) =>
  chatResolver.Query.messages({}, { messageRoomId: roomId }, context as never);

const reads = (messages: { readBy?: string[]; readByDetailed?: unknown[] }[]) =>
  messages.map((message) => [message.readBy, message.readByDetailed]);

describe('post chat read receipts (#852)', () => {
  it("returns no readers or read times in a post's chat, to a visitor or a member", async () => {
    for (const viewer of [null, me]) {
      const context = createContext(viewer);
      context.prisma.messageRoom.findUnique.mockResolvedValue(postRoom());
      context.prisma.message.findMany.mockResolvedValue([
        record(),
        record({ id: 'gone', deleted: true }),
      ]);

      expect(reads(await history(context, postRoomId))).toEqual([
        [[], []],
        [[], []],
      ]);
    }
  });

  it('keeps read receipts in a direct chat for its members', async () => {
    const context = createContext(me);
    context.prisma.messageRoom.findUnique.mockResolvedValue(room());
    context.prisma.message.findMany.mockResolvedValue([record({ messageRoomId: dmId })]);

    expect(reads(await history(context, dmId))).toEqual([
      [[carolId], [{ userId: carolId, readAt }]],
    ]);
  });

  it("returns no reads in a post chat's messages nested under the room", async () => {
    const context = createContext(null);
    context.prisma.messageRoom.findUnique.mockResolvedValue(postRoom());
    context.prisma.message.findMany.mockResolvedValue([record()]);

    const messages = await chatResolver.MessageRoom.messages(
      { _id: postRoomId } as never,
      {},
      context as never
    );

    expect(reads(messages)).toEqual([[[], []]]);
  });

  it("marks a post chat read by moving the member's own position, writing nothing on messages (#943)", async () => {
    const context = createContext(me);
    context.prisma.messageRoom.findUnique.mockResolvedValue(postRoom());
    context.prisma.message.findRaw.mockResolvedValue([{ _id: { $oid: messageId } }]);
    context.prisma.message.findMany.mockResolvedValue([record()]);

    const result = await chatResolver.Mutation.updateMessageReadBy(
      {},
      { messageRoomId: postRoomId },
      context as never
    );

    expect(reads(result)).toEqual([[[], []]]);
    const commands = context.prisma.$runCommandRaw.mock.calls.map(
      ([command]: [{ update: string }]) => command.update
    );
    expect(commands).toEqual(['messagerooms']);
    expect(commands).not.toContain('messages');
  });

  it("shows no ✓✓ on a post chat's last message in the chat list, and keeps it for direct chats", async () => {
    const context = createContext(me);
    context.prisma.messageRoom.findMany.mockResolvedValue([
      room({ id: dmId, lastActivity: new Date('2026-01-03') }),
      postRoom(),
    ]);
    context.prisma.messageRoom.findRaw.mockResolvedValue([
      { _id: { $oid: dmId } },
      { _id: { $oid: postRoomId } },
    ]);
    context.prisma.post.findMany.mockResolvedValue([{ id: postId, userId: me, title: 'Mine' }]);
    context.prisma.message.groupBy.mockResolvedValue([
      { messageRoomId: dmId, _max: { created: date } },
      { messageRoomId: postRoomId, _max: { created: date } },
    ]);
    const mine = { userId: me, userName: null, text: 'Hi', created: date, deleted: false };
    context.prisma.message.findMany.mockImplementation(({ where }: { where: { OR?: unknown } }) =>
      Promise.resolve(
        where.OR
          ? [
              { ...mine, messageRoomId: dmId, readBy: [bobId] },
              { ...mine, messageRoomId: postRoomId, readBy: [carolId] },
            ]
          : []
      )
    );

    const rooms = await chatResolver.Query.messageRooms({}, {}, context as never);
    const byId = new Map(rooms.map((r) => [r._id, r.lastMessage?.readByOther]));

    expect(byId.get(dmId)).toBe(true);
    expect(byId.get(postRoomId)).toBe(false);
  });

  describe("a reaction's message", () => {
    const resolve = ReactionType.getFields().message.resolve as GraphQLFieldResolver<
      unknown,
      unknown
    >;
    const messageOf = (context: Context) =>
      resolve({ messageId } as never, {}, context as never, {} as never) as Promise<{
        readBy?: string[];
        readByDetailed?: unknown[];
      }>;

    it("has no reads in a post's chat", async () => {
      const context = createContext(null);
      context.prisma.message.findUnique.mockResolvedValue(record());
      context.prisma.messageRoom.findUnique.mockResolvedValue({ messageType: 'POST' });

      expect(reads([await messageOf(context)])).toEqual([[[], []]]);
    });

    it('keeps its reads in a direct chat', async () => {
      const context = createContext(me);
      context.prisma.message.findUnique.mockResolvedValue(record({ messageRoomId: dmId }));
      context.prisma.messageRoom.findUnique.mockResolvedValue({ messageType: 'USER' });

      expect((await messageOf(context)).readBy).toEqual([carolId]);
    });
  });
});

describe('one page of chat history (#796)', () => {
  const pageOf = (context: Context, roomId: string, limit: number) =>
    chatResolver.Query.messages({}, { messageRoomId: roomId, limit }, context as never);

  it("keeps a post chat's deleted messages, as notes, and caps a page at 100", async () => {
    const context = createContext(me);
    context.prisma.messageRoom.findUnique.mockResolvedValue(postRoom());

    await pageOf(context, postRoomId, 500);

    expect(context.prisma.message.findRaw).toHaveBeenCalledWith({
      filter: { messageRoomId: { $oid: postRoomId } },
      options: { sort: { created: -1, _id: -1 }, limit: 100, projection: { _id: 1 } },
    });
  });

  it('leaves deleted messages out of a direct chat and returns at least one message', async () => {
    const context = createContext(me);
    context.prisma.messageRoom.findUnique.mockResolvedValue(room());

    await pageOf(context, dmId, 0);

    expect(context.prisma.message.findRaw).toHaveBeenCalledWith({
      filter: { messageRoomId: { $oid: dmId }, deleted: { $ne: true } },
      options: { sort: { created: -1, _id: -1 }, limit: 1, projection: { _id: 1 } },
    });
  });

  it("returns nothing for a direct chat the caller isn't in", async () => {
    const context = createContext(carolId);
    context.prisma.messageRoom.findUnique.mockResolvedValue(room());

    await expect(pageOf(context, dmId, 20)).resolves.toEqual([]);
    expect(context.prisma.message.findRaw).not.toHaveBeenCalled();
  });
});
