/**
 * Chat history in pages, and marking a chat read without reading its whole history (#796).
 *
 * Runs against a real MongoDB replica set, with legacy-shaped messages that have no `deleted`
 * or `readBy` field.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */

jest.mock('~/data/utils/rateLimiter', () => ({
  checkRateLimit: jest.fn().mockResolvedValue(true),
}));

import { PrismaClient } from '@prisma/client';
import { chatResolver } from '~/data/resolvers/chatResolver';
import { pubsub } from '~/data/utils/pubsub';
import type { GraphQLContext } from '~/types/graphql';

const prisma = new PrismaClient();

const hex = (n: number) => n.toString(16).padStart(24, '0');
const [me, them] = [1, 2].map((n) => hex(0x796000000 + n));
const roomId = hex(0x796000100);
const msg = (n: number) => hex(0x796000200 + n);

const contextFor = (id: string) =>
  ({
    prisma,
    pubsub,
    user: { _id: id, username: `pager-${id.slice(-1)}`, admin: false },
    userId: id,
  }) as unknown as GraphQLContext;

const at = (minute: number) => ({ $date: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString() });

// Oldest first. 3 and 4 share a timestamp; 5 is deleted; 1 and 2 are legacy, with no
// `deleted` or `readBy` field; 7 is mine.
const documents = [
  { _id: { $oid: msg(1) }, userId: { $oid: them }, text: 'one', created: at(1) },
  { _id: { $oid: msg(2) }, userId: { $oid: them }, text: 'two', created: at(2) },
  { _id: { $oid: msg(3) }, userId: { $oid: them }, text: 'three', created: at(3), deleted: false },
  { _id: { $oid: msg(4) }, userId: { $oid: them }, text: 'four', created: at(3), deleted: false },
  { _id: { $oid: msg(5) }, userId: { $oid: them }, text: 'five', created: at(5), deleted: true },
  { _id: { $oid: msg(6) }, userId: { $oid: them }, text: 'six', created: at(6), deleted: false },
  { _id: { $oid: msg(7) }, userId: { $oid: me }, text: 'seven', created: at(7), deleted: false },
].map((doc) => ({ ...doc, messageRoomId: { $oid: roomId }, title: 't', type: 'USER' }));

const cleanUp = () =>
  Promise.all([
    prisma.$runCommandRaw({
      delete: 'messages',
      deletes: [{ q: { messageRoomId: { $oid: roomId } }, limit: 0 }],
    }),
    prisma.$runCommandRaw({
      delete: 'messagerooms',
      deletes: [{ q: { _id: { $oid: roomId } }, limit: 0 }],
    }),
    prisma.$runCommandRaw({
      delete: 'users',
      deletes: [{ q: { _id: { $in: [me, them].map((id) => ({ $oid: id })) } }, limit: 0 }],
    }),
  ]);

const page = (limit?: number, before?: string) =>
  chatResolver.Query.messages(
    null,
    { messageRoomId: roomId, limit, before },
    contextFor(me)
  ) as Promise<{ _id: string; text: string }[]>;

const texts = (messages: { text?: string }[]) => messages.map((m) => m.text);

beforeAll(async () => {
  await cleanUp();
  await prisma.$runCommandRaw({
    insert: 'users',
    documents: [me, them].map((id, i) => ({
      _id: { $oid: id },
      username: `pager-${i}`,
      name: `Pager ${i}`,
      email: `pager-${i}@example.test`,
    })),
  });
  await prisma.$runCommandRaw({
    insert: 'messagerooms',
    documents: [
      {
        _id: { $oid: roomId },
        users: [{ $oid: me }, { $oid: them }],
        messageType: 'USER',
        created: at(0),
      },
    ],
  });
  await prisma.$runCommandRaw({ insert: 'messages', documents });
});

afterAll(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

describe('chat history in pages (#796)', () => {
  it('returns the whole history, oldest first, without a limit', async () => {
    expect(texts(await page())).toEqual(['one', 'two', 'three', 'four', 'six', 'seven']);
  });

  it('pages back through older messages with none skipped or repeated', async () => {
    const newest = await page(2);
    expect(texts(newest)).toEqual(['six', 'seven']);
    const older = await page(2, newest[0]._id);
    expect(texts(older)).toEqual(['three', 'four']);
    const oldest = await page(2, older[0]._id);
    expect(texts(oldest)).toEqual(['one', 'two']);
    await expect(page(2, oldest[0]._id)).resolves.toEqual([]);
  });

  it('refuses a cursor from another room or that is not an id', async () => {
    await expect(page(2, hex(0x796999999))).rejects.toThrow('Invalid message cursor');
    await expect(page(2, 'nope')).rejects.toThrow('Invalid message cursor');
  });
});

describe('marking a chat read (#796)', () => {
  it('marks only the unread messages, including legacy ones, and nothing the second time', async () => {
    const read = () =>
      chatResolver.Mutation.updateMessageReadBy(null, { messageRoomId: roomId }, contextFor(me));

    expect(texts(await read())).toEqual(['one', 'two', 'three', 'four', 'six']);
    await expect(read()).resolves.toEqual([]);

    const rows = (await prisma.message.findRaw({
      filter: { messageRoomId: { $oid: roomId }, readBy: { $oid: me } },
      options: { projection: { _id: 1 } },
    })) as unknown as unknown[];
    expect(rows).toHaveLength(5);
    const room = (await prisma.messageRoom.findRaw({
      filter: { _id: { $oid: roomId } },
      options: { projection: { lastSeenMessages: 1 } },
    })) as unknown as { lastSeenMessages: Record<string, { $oid: string }> }[];
    // Nothing was unread the second time, so the newest visible message is the last one seen.
    expect(room[0].lastSeenMessages[me].$oid).toBe(msg(7));
  });
});
