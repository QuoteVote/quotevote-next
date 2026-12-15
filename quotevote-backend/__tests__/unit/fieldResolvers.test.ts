process.env.JWT_SECRET = 'test_secret';
process.env.NODE_ENV = 'test';

import { isObjectType, type GraphQLFieldResolver, type GraphQLObjectType } from 'graphql';
import { schema } from '~/data/schema';
import * as domainTypes from '~/data/types';
import { USER_POSTS_LIMIT } from '~/data/resolvers/fieldResolvers';
import type { GraphQLContext } from '~/types/graphql';

jest.mock('~/data/utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

// #842: the schema is built from printed type definitions, which drops the resolvers
// written in app/data/types. These tests run the resolvers the schema actually uses.

const userId = '60d5ec49ad414d7a8d5464a1';
const viewerId = '60d5ec49ad414d7a8d5464a2';
const postId = '60d5ec49ad414d7a8d5464b1';
const now = new Date('2026-01-15T12:00:00.000Z');

function liveResolver(typeName: string, fieldName: string): GraphQLFieldResolver<unknown, unknown> {
  const type = schema.getType(typeName) as GraphQLObjectType;
  const resolve = type.getFields()[fieldName]?.resolve;
  if (!resolve) throw new Error(`${typeName}.${fieldName} has no resolver in the schema`);
  return resolve;
}

const run = (
  typeName: string,
  fieldName: string,
  parent: unknown,
  context: Partial<GraphQLContext> = {}
): unknown => liveResolver(typeName, fieldName)(parent, {}, context, {} as never);

const publicUser = { id: userId, name: 'Alice', username: 'alice', avatar: null, bio: null };

function contextWith(prisma: Record<string, unknown>, viewer: string | null = viewerId) {
  return {
    prisma: prisma as unknown as GraphQLContext['prisma'],
    user: viewer ? ({ _id: viewer } as GraphQLContext['user']) : null,
    userId: viewer,
  } as Partial<GraphQLContext>;
}

describe('domain type field resolvers (#842)', () => {
  it('uses every resolver written in app/data/types', () => {
    const missing: string[] = [];
    for (const type of Object.values(domainTypes)) {
      if (!isObjectType(type)) continue;
      const live = schema.getType(type.name);
      for (const [name, field] of Object.entries(type.getFields())) {
        if (!field.resolve) continue;
        const liveField = live && isObjectType(live) ? live.getFields()[name] : undefined;
        if (!liveField?.resolve) missing.push(`${type.name}.${name}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('gives User.userId the account id', async () => {
    expect(await run('User', 'userId', { _id: userId })).toBe(userId);
  });

  it("loads a member's posts newest first, without deleted ones", async () => {
    const findMany = jest.fn().mockResolvedValue([
      { id: postId, userId, title: 'Kept', text: 'x', created: now, deleted: false },
      { id: 'gone', userId, title: 'Gone', text: 'x', created: now, deleted: true },
    ]);
    const posts = (await run(
      'User',
      'posts',
      { _id: userId },
      contextWith({ post: { findMany } })
    )) as { _id: string }[];

    expect(posts.map((p) => p._id)).toEqual([postId]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId },
        orderBy: { created: 'desc' },
        take: USER_POSTS_LIMIT,
      })
    );
  });

  it("shows a member's presence to signed-in members, with the getPresence rules", async () => {
    const presence = {
      id: 'p1',
      userId,
      status: 'invisible',
      statusMessage: 'Reading',
      lastHeartbeat: now,
      lastSeen: now,
    };
    const prisma = {
      presence: { findUnique: jest.fn().mockResolvedValue(presence) },
      userBlock: { findMany: jest.fn().mockResolvedValue([]) },
    };
    jest.useFakeTimers().setSystemTime(now);
    try {
      expect(await run('User', 'presence', { _id: userId }, contextWith(prisma))).toMatchObject({
        userId,
        status: 'offline',
        statusMessage: '',
      });
      expect(await run('User', 'presence', { _id: userId }, contextWith(prisma, null))).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('returns no presence for a member with no presence record', async () => {
    const prisma = {
      presence: { findUnique: jest.fn().mockResolvedValue(null) },
      userBlock: { findMany: jest.fn().mockResolvedValue([]) },
    };
    expect(await run('User', 'presence', { _id: userId }, contextWith(prisma))).toBeNull();
  });

  it('names who is typing, since typing events only carry the user id', async () => {
    const findUnique = jest.fn().mockResolvedValue(publicUser);
    const user = await run(
      'TypingIndicator',
      'user',
      { messageRoomId: 'room', userId, isTyping: true },
      contextWith({ user: { findUnique } })
    );
    expect(user).toMatchObject({ _id: userId, username: 'alice' });
  });

  it('keeps a relation the root resolver already loaded, without a query', async () => {
    const findUnique = jest.fn();
    const creator = { _id: userId, username: 'alice' };
    expect(
      await run(
        'Post',
        'creator',
        { _id: postId, userId, creator },
        contextWith({ user: { findUnique } })
      )
    ).toBe(creator);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("loads a post's author and live votes when they weren't loaded", async () => {
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(publicUser) },
      vote: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'v1', userId, postId, type: 'up', deleted: false, created: now },
          { id: 'v2', userId, postId, type: 'down', deleted: true, created: now },
        ]),
      },
    };
    const ctx = contextWith(prisma);
    expect(await run('Post', 'creator', { _id: postId, userId }, ctx)).toMatchObject({
      username: 'alice',
    });
    const votes = (await run('Post', 'votes', { _id: postId, userId }, ctx)) as { _id: string }[];
    expect(votes.map((v) => v._id)).toEqual(['v1']);
  });

  it('returns stored dates as ISO strings, like the rest of the API', async () => {
    expect(await run('User', 'joined', { _id: userId, joined: now })).toBe(now.toISOString());
    expect(await run('Tag', 'created', { _id: 't1', created: now })).toBe(now.toISOString());
  });

  it('returns an empty list for list fields a legacy record leaves out', async () => {
    expect(await run('Post', 'approvedBy', { _id: postId })).toEqual([]);
    expect(await run('Message', 'readBy', { _id: 'm1' })).toEqual([]);
    expect(await run('User', '_followingId', { _id: userId })).toEqual([]);
  });

  it('loads a notification sender and post through Prisma when they were not loaded', async () => {
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(publicUser) },
      post: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: postId, title: 'A post', text: 'Body', url: '/post/a/1' }),
      },
    };
    const ctx = contextWith(prisma);
    const notif = { _id: 'n1', userId: viewerId, userIdBy: userId, postId };
    expect(await run('Notification', 'userBy', notif, ctx)).toMatchObject({ username: 'alice' });
    expect(await run('Notification', 'post', notif, ctx)).toMatchObject({ _id: postId });
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: userId } })
    );
    expect(prisma.post.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: postId } })
    );
  });

  it('returns no sender for a legacy notification without userIdBy, without a query', async () => {
    const prisma = { user: { findUnique: jest.fn() } };
    const legacy = { _id: 'n1', userId: viewerId, status: 'new', created: now };
    expect(await run('Notification', 'userBy', legacy, contextWith(prisma))).toBeNull();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("keeps a notification's sender and post when the query already loaded them", async () => {
    const prisma = { user: { findUnique: jest.fn() }, post: { findUnique: jest.fn() } };
    const ctx = contextWith(prisma);
    const loaded = { _id: 'n1', userIdBy: userId, postId, userBy: { _id: userId }, post: null };
    expect(await run('Notification', 'userBy', loaded, ctx)).toEqual({ _id: userId });
    expect(await run('Notification', 'post', loaded, ctx)).toBeNull();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.post.findUnique).not.toHaveBeenCalled();
  });

  it("returns no messages for a room the viewer isn't in, without reading them", async () => {
    const prisma = {
      messageRoom: {
        findUnique: jest.fn().mockResolvedValue({
          messageType: 'USER',
          userIds: [userId, '60d5ec49ad414d7a8d5464a9'],
        }),
      },
      message: { findMany: jest.fn() },
    };
    const room = { _id: 'r1', messages: [{ _id: 'm1', text: 'not for the viewer' }] };
    expect(await run('MessageRoom', 'messages', room, contextWith(prisma))).toEqual([]);
    expect(prisma.message.findMany).not.toHaveBeenCalled();
  });
});

describe('Post.discussionCount', () => {
  it('counts live comments, votes, quotes and plain comments in the discussion', async () => {
    const findRooms = jest.fn().mockResolvedValue([{ id: 'room1' }]);
    const findMessages = jest.fn().mockResolvedValue([{ deleted: false }, { deleted: true }, {}]);
    const ctx = contextWith({
      // One live, one deleted, one older record with no deleted field
      comment: {
        findMany: jest.fn().mockResolvedValue([{ deleted: false }, { deleted: true }, {}]),
      },
      vote: { findMany: jest.fn().mockResolvedValue([{ deleted: false }, { deleted: true }]) },
      quote: { findMany: jest.fn().mockResolvedValue([{ deleted: false }]) },
      messageRoom: { findMany: findRooms },
      message: { findMany: findMessages },
    });

    // 2 comments + 1 vote + 1 quote + 2 messages
    await expect(run('Post', 'discussionCount', { _id: postId }, ctx)).resolves.toBe(6);
    expect(findRooms).toHaveBeenCalledWith({ where: { postId }, select: { id: true } });
    expect(findMessages).toHaveBeenCalledWith({
      where: { messageRoomId: { in: ['room1'] } },
      select: { deleted: true },
    });
  });

  it('skips the discussion messages when the post has no discussion room yet', async () => {
    const findMessages = jest.fn();
    const none = { findMany: jest.fn().mockResolvedValue([]) };
    const ctx = contextWith({
      comment: { findMany: jest.fn().mockResolvedValue([{ deleted: false }]) },
      vote: none,
      quote: none,
      messageRoom: none,
      message: { findMany: findMessages },
    });

    await expect(run('Post', 'discussionCount', { _id: postId }, ctx)).resolves.toBe(1);
    expect(findMessages).not.toHaveBeenCalled();
  });
});
