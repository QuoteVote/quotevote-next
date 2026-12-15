import {
  GraphQLBoolean,
  GraphQLInt,
  GraphQLList,
  GraphQLObjectType,
  GraphQLString,
  type GraphQLFieldConfigMap,
} from 'graphql';
import type { GraphQLContext } from '~/types/graphql';
import type * as Common from '~/types/common';
import { DateScalar } from './scalars';
import { UserType } from './User';
import { CommentType } from './Comment';
import { VoteType } from './Vote';
import { QuoteType } from './Quote';
import { MessageRoomType } from './MessageRoom';

import {
  COMMENT_SELECT,
  NOT_DELETED,
  QUOTE_SELECT,
  toComment,
  toQuote,
} from '~/data/resolvers/utils/commentsQuotes';

interface PostShape extends Common.Post {
  creator?: Common.User;
  comments?: Common.Comment[];
  votes?: Common.Vote[];
  quotes?: Common.Quote[];
  messageRoom?: Common.MessageRoom;
  dayPoints?: number;
  pointTimestamp?: string;
}

export const PostType: GraphQLObjectType<PostShape, GraphQLContext> = new GraphQLObjectType<
  PostShape,
  GraphQLContext
>({
  name: 'Post',
  description: 'A user post, aligned with Prisma Post / Mongoose Post model.',
  fields: (): GraphQLFieldConfigMap<PostShape, GraphQLContext> => ({
    _id: { type: GraphQLString },
    userId: { type: GraphQLString },
    created: { type: DateScalar },
    tagId: { type: GraphQLString },
    title: { type: GraphQLString },
    text: { type: GraphQLString },
    citationUrl: { type: GraphQLString },
    attribution: { type: GraphQLString },
    url: { type: GraphQLString },
    deleted: { type: GraphQLBoolean },
    upvotes: { type: GraphQLInt },
    downvotes: { type: GraphQLInt },
    // Resolved in postsResolver: moderators and admins see every reporter, anyone else
    // only themselves (#748).
    reportedBy: { type: new GraphQLList(GraphQLString) },
    reportCount: { type: GraphQLInt, description: 'How many members reported the post' },
    approvedBy: {
      type: new GraphQLList(GraphQLString),
      resolve: (p) => p.approvedBy ?? [],
    },
    rejectedBy: {
      type: new GraphQLList(GraphQLString),
      resolve: (p) => p.rejectedBy ?? [],
    },
    votedBy: {
      type: new GraphQLList(GraphQLString),
      resolve: (p) => p.votedBy ?? [],
    },
    bookmarkedBy: {
      type: new GraphQLList(GraphQLString),
      resolve: (p) => p.bookmarkedBy ?? [],
    },
    dayPoints: { type: GraphQLInt },
    pointTimestamp: { type: GraphQLString },
    featuredSlot: { type: GraphQLInt },
    enable_voting: { type: GraphQLBoolean },
    creator: {
      type: UserType,
    },
    comments: {
      type: new GraphQLList(CommentType),
      resolve: async (p, _args, context) => {
        if (p.comments) return p.comments;
        const comments = await context.prisma.comment.findMany({
          where: { postId: p._id, ...NOT_DELETED },
          orderBy: { created: 'asc' },
          select: COMMENT_SELECT,
        });
        return comments.map(toComment);
      },
    },
    votes: {
      type: new GraphQLList(VoteType),
    },
    quotes: {
      type: new GraphQLList(QuoteType),
      resolve: async (p, _args, context) => {
        if (p.quotes) return p.quotes;
        const quotes = await context.prisma.quote.findMany({
          where: { postId: p._id, ...NOT_DELETED },
          orderBy: { created: 'asc' },
          select: QUOTE_SELECT,
        });
        return quotes.map(toQuote);
      },
    },
    messageRoom: {
      type: MessageRoomType,
    },
    commentCount: {
      type: GraphQLInt,
      description:
        'How many comments the post has, counting plain comments posted in its discussion',
      // Older records may have no `deleted` field, which Prisma filters drop, so count in code.
      resolve: async (p, _args, context) => {
        const [comments, rooms] = await Promise.all([
          context.prisma.comment.findMany({
            where: { postId: p._id },
            select: { deleted: true },
          }),
          context.prisma.messageRoom.findMany({ where: { postId: p._id }, select: { id: true } }),
        ]);
        const messages = rooms.length
          ? await context.prisma.message.findMany({
              where: { messageRoomId: { in: rooms.map((r) => r.id) } },
              select: { deleted: true },
            })
          : [];
        return [...comments, ...messages].filter((row) => row.deleted !== true).length;
      },
    },
  }),
});

export const Post = PostType;
