/**
 * Field resolvers for the domain types (#842).
 *
 * The schema is built from the printed type definitions in `app/data/types`, which drops the
 * `resolve` functions written there. This map puts back the ones the API needs:
 * - `KEPT_FROM_TYPE_FILES`: resolvers used as written there. They either don't touch the
 *   database (defaults, dates, ID aliases) or already read through Prisma.
 * - `PRISMA_FIELD_RESOLVERS`: relations whose type-file versions read through Mongoose,
 *   rewritten against Prisma. Each one keeps whatever the root resolver already loaded.
 *
 * The schema test fails when a type-file field has a resolver that the schema doesn't use.
 */
import { isObjectType, type GraphQLFieldResolver, type GraphQLObjectType } from 'graphql';
import * as domainTypes from '~/data/types';
import type * as Common from '~/types/common';
import type { GraphQLContext } from '~/types/graphql';
import type {
  ActivityFieldParent,
  AuthoredFieldParent,
  PostFieldParent,
  UserFieldParent,
} from '~/types/fieldResolvers';
import { POST_RECORD_SELECT, toGraphQLPost } from '~/data/utils/postPrismaMapper';
import {
  PUBLIC_USER_SELECT,
  toPublicUser,
  type PrismaUserRecord,
} from '~/data/utils/userPrismaMapper';
import { isLive, VOTE_SELECT } from '~/data/resolvers/utils/batchLoad';
import { heartbeatResolver } from '~/data/resolvers/heartbeatResolver';

type FieldResolver = GraphQLFieldResolver<unknown, GraphQLContext>;
type ResolverMap = Record<string, Record<string, FieldResolver>>;

/** How many of a member's posts `User.posts` returns, newest first. */
export const USER_POSTS_LIMIT = 100;

/** Type-file resolvers the schema uses as they are, by type. */
export const KEPT_FROM_TYPE_FILES: Readonly<Record<string, readonly string[]>> = {
  Activities: ['entities'],
  Activity: ['comment', 'quote'],
  ChatRoom: ['users'],
  Comment: ['post'],
  Message: ['readBy', 'readByDetailed', 'userAvatar', 'reactions'],
  MessageRoom: ['users'],
  Post: [
    'approvedBy',
    'bookmarkedBy',
    'rejectedBy',
    'votedBy',
    'comments',
    'quotes',
    'discussionCount',
  ],
  Posts: ['entities'],
  Quote: ['quoter', 'post'],
  Reaction: ['user', 'message'],
  Roster: ['initiatedBy', 'updated'],
  Tag: ['created', 'description', 'pendingUsers', 'url'],
  User: [
    '_followersId',
    '_followingId',
    '_votesId',
    '_wallet',
    'favorited',
    'joined',
    'lastBotReportDate',
    'themePreference',
    'userId',
    'comments',
  ],
  UserInvite: ['_userId', 'joined'],
  UserReport: ['_reportedUserId', '_reporterId', 'createdAt', 'severity', 'status', 'updatedAt'],
  UserReputation: ['_userId', 'createdAt', 'history', 'lastCalculated', 'updatedAt'],
};

function typeFileResolvers(): ResolverMap {
  const byName = new Map<string, GraphQLObjectType>();
  for (const type of Object.values(domainTypes)) {
    if (isObjectType(type)) byName.set(type.name, type);
  }
  const map: ResolverMap = {};
  for (const [typeName, fieldNames] of Object.entries(KEPT_FROM_TYPE_FILES)) {
    const fields = byName.get(typeName)?.getFields() ?? {};
    for (const fieldName of fieldNames) {
      const resolve = fields[fieldName]?.resolve;
      if (!resolve) throw new Error(`${typeName}.${fieldName} has no resolver in app/data/types`);
      map[typeName] = { ...map[typeName], [fieldName]: resolve as FieldResolver };
    }
  }
  return map;
}

async function publicUser(
  context: GraphQLContext,
  userId: string | null | undefined
): Promise<Common.User | null> {
  if (!userId) return null;
  const user = await context.prisma.user.findUnique({
    where: { id: userId },
    select: PUBLIC_USER_SELECT,
  });
  return user ? toPublicUser(user as PrismaUserRecord) : null;
}

async function liveVotes(
  context: GraphQLContext,
  where: { postId: string } | { id: string }
): Promise<Common.Vote[]> {
  const votes = await context.prisma.vote.findMany({
    where,
    select: VOTE_SELECT,
    orderBy: { created: 'asc' },
  });
  return votes.filter(isLive).map((v) => ({
    _id: v.id,
    userId: v.userId,
    postId: v.postId,
    type: v.type,
    startWordIndex: v.startWordIndex ?? undefined,
    endWordIndex: v.endWordIndex ?? undefined,
    created: v.created,
  }));
}

async function livePost(
  context: GraphQLContext,
  postId: string | null | undefined
): Promise<Common.Post | null> {
  if (!postId) return null;
  const post = await context.prisma.post.findUnique({
    where: { id: postId },
    select: POST_RECORD_SELECT,
  });
  return post && post.deleted !== true ? toGraphQLPost(post, null) : null;
}

/** Relations rewritten against Prisma. Each keeps what the root resolver already loaded. */
export const PRISMA_FIELD_RESOLVERS = {
  Post: {
    creator: (post: PostFieldParent, _args: unknown, context: GraphQLContext) =>
      post.creator ?? publicUser(context, post.userId),
    votes: (post: PostFieldParent, _args: unknown, context: GraphQLContext) =>
      post.votes ?? liveVotes(context, { postId: post._id }),
    messageRoom: async (post: PostFieldParent, _args: unknown, context: GraphQLContext) => {
      if (post.messageRoom !== undefined) return post.messageRoom;
      // The first (oldest) room wins, as in attachPostDetail.
      const room = await context.prisma.messageRoom.findFirst({
        where: { postId: post._id },
        orderBy: { id: 'asc' },
        select: { id: true },
      });
      return room ? { _id: room.id, postId: post._id } : null;
    },
  },
  Activity: {
    user: (act: ActivityFieldParent, _args: unknown, context: GraphQLContext) =>
      act.user ?? publicUser(context, act.userId),
    post: (act: ActivityFieldParent, _args: unknown, context: GraphQLContext) =>
      act.post ?? livePost(context, act.postId),
    vote: async (act: ActivityFieldParent, _args: unknown, context: GraphQLContext) => {
      if (act.vote) return act.vote;
      if (!act.voteId) return null;
      const [vote] = await liveVotes(context, { id: act.voteId });
      return vote ?? null;
    },
  },
  Message: {
    user: (msg: AuthoredFieldParent, _args: unknown, context: GraphQLContext) =>
      msg.user ?? publicUser(context, msg.userId),
  },
  TypingIndicator: {
    user: (typing: AuthoredFieldParent, _args: unknown, context: GraphQLContext) =>
      typing.user ?? publicUser(context, typing.userId),
  },
  Vote: {
    user: (vote: AuthoredFieldParent, _args: unknown, context: GraphQLContext) =>
      vote.user ?? publicUser(context, vote.userId),
  },
  User: {
    posts: async (user: UserFieldParent, _args: unknown, context: GraphQLContext) => {
      const posts = await context.prisma.post.findMany({
        where: { userId: user._id },
        orderBy: { created: 'desc' },
        take: USER_POSTS_LIMIT,
        select: POST_RECORD_SELECT,
      });
      return posts.filter(isLive).map((post) => toGraphQLPost(post, null));
    },
    // The same rules as `getPresence`: signed-in members only, nothing across a block, and
    // an Invisible member looks offline. No record means no presence to show.
    presence: async (user: UserFieldParent, _args: unknown, context: GraphQLContext) => {
      if (!context.userId) return null;
      const presence = await heartbeatResolver.Query.getPresence(
        null,
        { userId: user._id },
        context
      );
      return '_id' in presence && presence._id ? presence : null;
    },
  },
};

/** Everything above, for `makeExecutableSchema`. Root resolver files listed later win. */
export const fieldResolvers: ResolverMap[] = [
  typeFileResolvers(),
  PRISMA_FIELD_RESOLVERS as unknown as ResolverMap,
];
