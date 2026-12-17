import { markPostRoomRead } from '~/data/utils/postChatReads';
import { GraphQLError } from 'graphql';
import type { Prisma } from '@prisma/client';
import type * as Common from '~/types/common';
import {
  SUBSCRIPTION_EVENTS,
  type GraphQLContext,
  type MessagesArgs,
  type TypingPayload,
} from '~/types/graphql';
import type { MessageSearchResult } from '~/data/types/MessageSearch';
import { attachMessageAuthors, getReadableMessageRoom } from './utils/messages';
import { isLive } from '~/data/resolvers/utils/batchLoad';
import {
  MESSAGE_ROOM_SELECT,
  byLatestMessage,
  filterListedRooms,
  listRoomIdsForUser,
  loadRoomViews,
} from '~/data/resolvers/utils/chatRooms';
import {
  MESSAGE_RECORD_SELECT,
  REACTION_SELECT,
  toMessageEntity,
  withoutReads,
  toReaction,
  type MessageRecord,
} from '~/data/resolvers/utils/commentsQuotes';
import {
  DELETED_MESSAGE_TEXT,
  assertCanWrite,
  assertPostChatOpen,
  badInput,
  findRoom,
  forbidden,
  notFound,
  notifyPostAuthorOfMessage,
  requireUserId,
  resolveRoomForMessage,
  validEmoji,
} from '~/data/resolvers/utils/messageWrites';
import { addUserToPostRoom, findOldestRoom } from '~/data/resolvers/utils/messages';
import { toMessageRoom } from '~/data/resolvers/utils/chatRooms';
import { checkRateLimit } from '~/data/utils/rateLimiter';
import { escapeRegExp, isObjectId } from '~/data/resolvers/utils/common';

import {
  MESSAGE_SEARCH_DEFAULT_LIMIT,
  MESSAGE_SEARCH_MAX_LIMIT,
  MESSAGE_SEARCH_MAX_TEXT_LENGTH,
  MESSAGE_SEARCH_SELECT,
  buildSnippet,
  encodeSearchCursor,
  parseSearchCursor,
} from './utils/messageSearch';

import {
  PUBLIC_USER_SELECT,
  toPublicUser,
  type PrismaUserRecord,
} from '~/data/utils/userPrismaMapper';

/** Messages per member per minute, as legacy allowed. */
/** Longest chat message, in characters (#797). */
export const MESSAGE_MAX_LENGTH = 2000;

const MESSAGE_RATE_LIMIT = 10;
const MESSAGE_RATE_WINDOW_MS = 60_000;

/**
 * What a room's history shows. A deleted message in a post's chat stays in
 * place as a note that its author deleted it; direct messages can't be deleted,
 * and the few legacy ones that were stay hidden. A post's chat shows no read
 * receipts (#852).
 */
/** The most messages one page of chat history returns (#796). */
export const MAX_MESSAGE_PAGE = 100;

type RawId = { _id: { $oid: string } };

/** Loads the given messages, oldest first. */
async function loadMessagesById(context: GraphQLContext, rows: RawId[]): Promise<MessageRecord[]> {
  if (rows.length === 0) return [];
  return context.prisma.message.findMany({
    where: { id: { in: rows.map((row) => row._id.$oid) } },
    orderBy: [{ created: 'asc' }, { id: 'asc' }],
    select: MESSAGE_RECORD_SELECT,
  });
}

/**
 * One page of a room's history: the newest `limit` messages older than `before`, oldest first.
 * Direct chats leave deleted messages out, as the full history does; a post's chat keeps them
 * so they can show as a note. The filter is raw because `$ne: true` also keeps legacy messages
 * with no `deleted` field, which Prisma's filters drop.
 */
async function loadMessagePage(
  context: GraphQLContext,
  room: { id: string; messageType: Common.MessageType },
  limit: number,
  before: string | null | undefined
): Promise<MessageRecord[]> {
  const take = Math.min(Math.max(Math.trunc(limit), 1), MAX_MESSAGE_PAGE);
  const filter: Prisma.InputJsonObject & Record<string, Prisma.InputJsonValue> = {
    messageRoomId: { $oid: room.id },
  };
  if (room.messageType !== 'POST') filter.deleted = { $ne: true };
  if (before) {
    const cursor = isObjectId(before)
      ? await context.prisma.message.findFirst({
          where: { id: before, messageRoomId: room.id },
          select: { id: true, created: true },
        })
      : null;
    if (!cursor) {
      throw new GraphQLError('Invalid message cursor', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    // Messages sent in the same millisecond are ordered by id, so none is skipped or repeated.
    const created = { $date: cursor.created.toISOString() };
    filter.$or = [{ created: { $lt: created } }, { created, _id: { $lt: { $oid: cursor.id } } }];
  }
  const rows = (await context.prisma.message.findRaw({
    filter,
    options: { sort: { created: -1, _id: -1 }, limit: take, projection: { _id: 1 } },
  })) as unknown as RawId[];
  return loadMessagesById(context, rows);
}

function visibleMessages(
  messages: MessageRecord[],
  messageType: Common.MessageType
): Common.Message[] {
  if (messageType !== 'POST') return messages.filter(isLive).map(toMessageEntity);
  return messages.map((record) =>
    withoutReads(
      isLive(record)
        ? toMessageEntity(record)
        : { ...toMessageEntity(record), title: undefined, text: DELETED_MESSAGE_TEXT }
    )
  );
}

type LoadedMessage = {
  message: MessageRecord;
  room: NonNullable<Awaited<ReturnType<typeof findRoom>>>;
};

/** A live message and its room. */
async function loadMessage(context: GraphQLContext, messageId: string): Promise<LoadedMessage> {
  const message = isObjectId(messageId)
    ? await context.prisma.message.findUnique({
        where: { id: messageId },
        select: MESSAGE_RECORD_SELECT,
      })
    : null;
  const room = message ? await findRoom(context.prisma, message.messageRoomId) : null;
  if (!message || !room || !isLive(message)) throw notFound('Message not found');
  return { message, room };
}

/** The message and its room, when the caller may write in that room. */
async function loadWritableMessage(
  context: GraphQLContext,
  messageId: string,
  userId: string
): Promise<LoadedMessage> {
  const loaded = await loadMessage(context, messageId);
  await assertCanWrite(context.prisma, loaded.room, userId);
  return loaded;
}

export const chatResolver = {
  Query: {
    messageRoom: async (
      _parent: unknown,
      args: { otherUserId: string },
      context: GraphQLContext
    ): Promise<Common.MessageRoomView | null> => {
      if (!context.userId || !isObjectId(args.otherUserId)) return null;
      // Legacy direct rooms are marked by messageType, not isDirect (false on all of them).
      // Legacy also created the room here when missing; that belongs with createMessage (#633).
      // The oldest, as when a message is sent, if the pair ever got two (#791).
      const room = await findOldestRoom(context.prisma, {
        userIds: { hasEvery: [context.userId, args.otherUserId] },
        messageType: 'USER',
      });
      if (!room) return null;
      const [view] = await loadRoomViews(context.prisma, [room], context.userId);
      return view;
    },

    messageRooms: async (
      _parent: unknown,
      _args: unknown,
      context: GraphQLContext
    ): Promise<Common.MessageRoomView[]> => {
      if (!context.userId) return [];
      const roomIds = await listRoomIdsForUser(context.prisma, context.userId);
      if (roomIds.length === 0) return [];
      const rooms = await context.prisma.messageRoom.findMany({
        where: { id: { in: roomIds } },
        select: MESSAGE_ROOM_SELECT,
      });
      const listed = await filterListedRooms(context.prisma, rooms, context.userId);
      const views = await loadRoomViews(context.prisma, listed, context.userId);
      return views.sort(byLatestMessage);
    },

    messages: async (
      _parent: unknown,
      args: MessagesArgs,
      context: GraphQLContext
    ): Promise<Common.MessageWithAuthor[]> => {
      const room = await getReadableMessageRoom(context.prisma, args.messageRoomId, context.userId);
      if (!room) return [];
      // Legacy messages have no createdAt/updatedAt and may lack `deleted`, so read
      // the safe columns and check the flag in code.
      const messages =
        args.limit == null
          ? await context.prisma.message.findMany({
              where: { messageRoomId: args.messageRoomId },
              orderBy: [{ created: 'asc' }, { id: 'asc' }],
              select: MESSAGE_RECORD_SELECT,
            })
          : await loadMessagePage(
              context,
              { id: args.messageRoomId, messageType: room.messageType },
              args.limit,
              args.before
            );
      return attachMessageAuthors(
        context.prisma,
        visibleMessages(messages, room.messageType),
        room.messageType
      );
    },

    messageReactions: async (
      _parent: unknown,
      args: { messageId: string },
      context: GraphQLContext
    ): Promise<Common.Reaction[]> => {
      // Only where the caller may read the message: a post's chat is public, a direct
      // conversation needs membership (#749).
      const message = isObjectId(args.messageId)
        ? await context.prisma.message.findUnique({
            where: { id: args.messageId },
            select: { messageRoomId: true },
          })
        : null;
      const room = message
        ? await getReadableMessageRoom(context.prisma, message.messageRoomId, context.userId)
        : null;
      if (!room) return [];
      // Legacy reactions have no createdAt/updatedAt, so select the safe fields.
      const reactions = await context.prisma.reaction.findMany({
        where: { messageId: args.messageId },
        select: REACTION_SELECT,
      });
      return reactions.map(toReaction);
    },

    searchMessages: async (
      _parent: unknown,
      args: { text: string; limit?: number | null; cursor?: string | null },
      context: GraphQLContext
    ): Promise<MessageSearchResult> => {
      if (!context.userId) {
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }

      const text = args.text.trim();
      if (text.length > MESSAGE_SEARCH_MAX_TEXT_LENGTH) {
        throw new GraphQLError('Search text is too long', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      const limit = args.limit ?? MESSAGE_SEARCH_DEFAULT_LIMIT;
      if (!Number.isInteger(limit) || limit < 1) {
        throw new GraphQLError('limit must be a positive integer', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      const cursor = args.cursor ? parseSearchCursor(args.cursor) : null;
      if (args.cursor && !cursor) {
        throw new GraphQLError('Invalid cursor', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      if (!text) return { results: [], nextCursor: null };

      const rooms = await context.prisma.messageRoom.findMany({
        where: { userIds: { has: context.userId } },
        select: { id: true },
      });
      if (rooms.length === 0) return { results: [], nextCursor: null };

      const pageSize = Math.min(limit, MESSAGE_SEARCH_MAX_LIMIT);
      const rows = await context.prisma.message.findMany({
        where: {
          messageRoomId: { in: rooms.map((room) => room.id) },
          text: { contains: escapeRegExp(text), mode: 'insensitive' },
          ...(cursor
            ? {
                OR: [
                  { created: { lt: cursor.created } },
                  { created: cursor.created, id: { lt: cursor.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ created: 'desc' }, { id: 'desc' }],
        take: pageSize + 1,
        select: MESSAGE_SEARCH_SELECT,
      });

      const page = rows.slice(0, pageSize);
      const lastRead = page[page.length - 1];
      // The cursor follows the last row read, not the last one returned, so
      // skipped deleted messages never stall pagination. Short pages are fine.
      const nextCursor =
        rows.length > pageSize ? encodeSearchCursor(lastRead.created, lastRead.id) : null;
      // `deleted: { not: true }` would drop legacy messages that lack the field,
      // so deleted messages are filtered in code, as `messages` does.
      const live = page.filter(isLive);
      const authorIds = [...new Set(live.map((message) => message.userId))];
      const authors = authorIds.length
        ? await context.prisma.user.findMany({
            where: { id: { in: authorIds } },
            select: PUBLIC_USER_SELECT,
          })
        : [];
      const authorsById = new Map(authors.map((u) => [u.id, toPublicUser(u as PrismaUserRecord)]));

      return {
        results: live.map((message) => ({
          _id: message.id,
          messageRoomId: message.messageRoomId,
          created: message.created,
          snippet: buildSnippet(message.text, text),
          user: authorsById.get(message.userId) ?? null,
        })),
        nextCursor,
      };
    },
  },
  Mutation: {
    createMessage: async (
      _parent: unknown,
      args: {
        message: {
          messageRoomId?: string | null;
          componentId?: string | null;
          title?: string | null;
          text?: string | null;
          type?: string | null;
        };
      },
      context: GraphQLContext
    ): Promise<Common.MessageWithAuthor> => {
      const userId = requireUserId(context);
      const text = args.message.text?.trim();
      if (!text) throw badInput('Message text is required');
      if (text.length > MESSAGE_MAX_LENGTH) {
        throw badInput('Messages can be up to 2,000 characters.');
      }
      try {
        await checkRateLimit(
          context.prisma,
          userId,
          'sendMessage',
          MESSAGE_RATE_LIMIT,
          MESSAGE_RATE_WINDOW_MS
        );
      } catch {
        throw new GraphQLError('Too many messages. Please try again later.', {
          extensions: { code: 'TOO_MANY_REQUESTS' },
        });
      }

      const room = await resolveRoomForMessage(context.prisma, userId, args.message);
      const now = new Date();
      // updateMany and deleteMany don't read the record back; legacy rooms have
      // no createdAt, so `update` would fail on them.
      const [stoppedTyping] = await Promise.all([
        context.prisma.typing.deleteMany({ where: { messageRoomId: room.id, userId } }),
        context.prisma.messageRoom.updateMany({
          where: { id: room.id },
          data: { lastActivity: now },
        }),
      ]);
      const created = await context.prisma.message.create({
        data: {
          messageRoomId: room.id,
          userId,
          title: args.message.title ?? undefined,
          text,
          created: now,
        },
        select: MESSAGE_RECORD_SELECT,
      });

      const [message] = await attachMessageAuthors(
        context.prisma,
        [toMessageEntity(created)],
        room.messageType
      );
      // Legacy marks new-message events with mutation_type 'CREATED'.
      const event = { ...message, mutation_type: 'CREATED' };
      await context.pubsub.publish(SUBSCRIPTION_EVENTS.MESSAGE_CREATED, { message: event });
      // Sending ends typing: tell the room, so the indicator clears without waiting for
      // its timeout (#795).
      if (stoppedTyping.count > 0) {
        const typing: TypingPayload = {
          messageRoomId: room.id,
          userId,
          isTyping: false,
          timestamp: now.getTime(),
        };
        await context.pubsub.publish(SUBSCRIPTION_EVENTS.TYPING_UPDATED, { typing });
      }
      await notifyPostAuthorOfMessage(context.prisma, room, userId, text);
      return event;
    },

    deleteMessage: async (
      _parent: unknown,
      args: { messageId: string },
      context: GraphQLContext
    ): Promise<{ _id: string }> => {
      const userId = requireUserId(context);
      // Not loadWritableMessage: a deleted post closes its chat to new messages, but authors
      // can still delete what they wrote there (#576 D4, #664).
      const { message, room } = await loadMessage(context, args.messageId);
      if (room.messageType !== 'POST') throw forbidden("Direct messages can't be deleted");
      if (message.userId !== userId) throw forbidden('Only the author can delete this message');

      await context.prisma.message.updateMany({
        where: { id: message.id },
        data: { deleted: true },
      });
      // Open chats replace it with the note the history shows, without a reload (#794).
      const [note] = await attachMessageAuthors(
        context.prisma,
        visibleMessages([{ ...message, deleted: true }], room.messageType),
        room.messageType
      );
      await context.pubsub.publish(SUBSCRIPTION_EVENTS.MESSAGE_DELETED, {
        message: { ...note, mutation_type: 'DELETED' },
      });
      return { _id: message.id };
    },

    createPostMessageRoom: async (
      _parent: unknown,
      args: { postId: string },
      context: GraphQLContext
    ): Promise<Common.MessageRoom> => {
      const userId = requireUserId(context);
      if (!isObjectId(args.postId)) throw badInput('Invalid post id');
      await assertPostChatOpen(context.prisma, args.postId);
      return toMessageRoom(await addUserToPostRoom(context.prisma, args.postId, userId));
    },

    updateMessageReadBy: async (
      _parent: unknown,
      args: { messageRoomId: string },
      context: GraphQLContext
    ): Promise<Common.Message[]> => {
      const userId = requireUserId(context);
      const room = await findRoom(context.prisma, args.messageRoomId);
      if (!room || !room.userIds.includes(userId)) return [];

      // A post's discussion is public: nothing is written on its messages, only the
      // reader's own position moves forward, for their unread count (#943).
      if (room.messageType === 'POST') {
        const read = await loadMessagesById(
          context,
          await markPostRoomRead(context.prisma, room.id, userId)
        );
        return read.map((m) => withoutReads(toMessageEntity(m)));
      }

      // Only the messages the reader hasn't read, not the whole history (#796). Raw, because
      // `$ne` also matches legacy messages with no `readBy` or `deleted` field at all, which
      // Prisma's filters don't.
      const unreadRows = (await context.prisma.message.findRaw({
        filter: {
          messageRoomId: { $oid: room.id },
          userId: { $ne: { $oid: userId } },
          readBy: { $ne: { $oid: userId } },
          deleted: { $ne: true },
        },
        options: { projection: { _id: 1 } },
      })) as unknown as RawId[];
      const unread = await loadMessagesById(context, unreadRows);
      // When it was read goes next to who read it (`readByDetailed`, the legacy field), so a
      // conversation can say "Seen" with the time. Earlier entries stay as they are.
      const readAt = new Date();
      if (unread.length > 0) {
        // Only messages that don't list the reader yet, so several tabs marking the room read
        // at once record them once (#792). Raw, because `$ne` also matches messages with no
        // `readBy` at all, which is every message nobody has read yet; Prisma's list filters
        // don't match a missing field.
        await context.prisma.$runCommandRaw({
          update: 'messages',
          updates: [
            {
              q: {
                _id: { $in: unread.map((message) => ({ $oid: message.id })) },
                readBy: { $ne: { $oid: userId } },
              },
              u: {
                $push: {
                  readBy: { $oid: userId },
                  readByDetailed: {
                    userId: { $oid: userId },
                    readAt: { $date: readAt.toISOString() },
                  },
                },
                $currentDate: { updatedAt: true },
              },
              multi: true,
            },
          ],
        });
      }

      // With nothing unread, the newest message the reader can see.
      const [newest] = unread.length
        ? []
        : ((await context.prisma.message.findRaw({
            filter: { messageRoomId: { $oid: room.id }, deleted: { $ne: true } },
            options: { sort: { created: -1, _id: -1 }, limit: 1, projection: { _id: 1 } },
          })) as unknown as RawId[]);
      const lastSeenId = unread[unread.length - 1]?.id ?? newest?._id.$oid;
      if (lastSeenId) {
        // lastSeenMessages is a map keyed by member id; legacy rooms may not have it.
        await context.prisma.$runCommandRaw({
          update: 'messagerooms',
          updates: [
            {
              q: { _id: { $oid: room.id } },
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
                        { [userId]: { $oid: lastSeenId } },
                      ],
                    },
                  },
                },
              ],
            },
          ],
        });
      }

      return unread.map((message) => {
        const entity = toMessageEntity(message);
        return {
          ...entity,
          readBy: [...(message.readBy ?? []), userId],
          readByDetailed: [...(entity.readByDetailed ?? []), { userId, readAt }],
        };
      });
    },

    addMessageReaction: async (
      _parent: unknown,
      args: { reaction: { messageId?: string | null; emoji?: string | null } },
      context: GraphQLContext
    ): Promise<Common.Reaction> => {
      const userId = requireUserId(context);
      const emoji = validEmoji(args.reaction.emoji);
      const { message } = await loadWritableMessage(context, args.reaction.messageId ?? '', userId);

      // One reaction per member per message: reacting again changes the emoji.
      const existing = await context.prisma.reaction.findFirst({
        where: { userId, messageId: message.id },
        select: REACTION_SELECT,
      });
      const reaction = existing
        ? await context.prisma.reaction.update({
            where: { id: existing.id },
            data: { emoji },
            select: REACTION_SELECT,
          })
        : await context.prisma.reaction.create({
            data: { userId, messageId: message.id, emoji },
            select: REACTION_SELECT,
          });
      return toReaction(reaction);
    },

    updateReaction: async (
      _parent: unknown,
      args: { _id: string; emoji: string },
      context: GraphQLContext
    ): Promise<Common.Reaction> => {
      const userId = requireUserId(context);
      const emoji = validEmoji(args.emoji);
      const existing = isObjectId(args._id)
        ? await context.prisma.reaction.findUnique({
            where: { id: args._id },
            select: REACTION_SELECT,
          })
        : null;
      if (!existing) throw notFound('Reaction not found');
      if (existing.userId !== userId) throw forbidden('Not authorized');
      if (existing.messageId) await loadWritableMessage(context, existing.messageId, userId);

      const reaction = await context.prisma.reaction.update({
        where: { id: existing.id },
        data: { emoji },
        select: REACTION_SELECT,
      });
      return toReaction(reaction);
    },
  },
  MessageRoom: {
    // The room queries load this in a batch; other parents load it here.
    postDetails: async (
      parent: Common.MessageRoom & { postDetails?: Common.MessageRoomPostDetails | null },
      _args: unknown,
      context: GraphQLContext
    ): Promise<Common.MessageRoomPostDetails | null> => {
      if (parent.postDetails !== undefined) return parent.postDetails;
      if (!parent.postId) return null;
      const post = await context.prisma.post.findUnique({
        where: { id: parent.postId },
        select: { id: true, title: true, text: true, userId: true, url: true },
      });
      if (!post) return null;
      return {
        _id: post.id,
        title: post.title ?? '',
        text: post.text ?? '',
        userId: post.userId,
        url: post.url ?? '',
      };
    },
    messages: async (
      parent: Common.MessageRoom,
      _args: unknown,
      context: GraphQLContext
    ): Promise<Common.MessageWithAuthor[]> => {
      const room = await getReadableMessageRoom(context.prisma, parent._id, context.userId);
      if (!room) return [];
      // Legacy messages have no createdAt/updatedAt and may lack `deleted`, so read
      // the safe columns and check the flag in code.
      const messages = await context.prisma.message.findMany({
        where: { messageRoomId: parent._id },
        orderBy: [{ created: 'asc' }, { id: 'asc' }],
        select: MESSAGE_RECORD_SELECT,
      });
      return attachMessageAuthors(
        context.prisma,
        visibleMessages(messages, room.messageType),
        room.messageType
      );
    },
  },
};
