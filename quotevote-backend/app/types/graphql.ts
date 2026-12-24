/**
 * GraphQL Types
 * Types for GraphQL context, resolvers, and subscriptions
 */

import type { Request, Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import type * as Common from '~/types/common';
import type { GraphQLPost } from '~/data/utils/postPrismaMapper';

/**
 * PubSub type from graphql-subscriptions
 * Using generic type to avoid requiring the package as a dependency
 */
/** Arguments of the `messages` query (#796). */
export interface MessagesArgs {
  messageRoomId: string;
  limit?: number | null;
  before?: string | null;
}

export interface PubSub {
  publish(triggerName: string, payload: unknown): Promise<void>;
  subscribe(triggerName: string, onMessage: (message: unknown) => void): Promise<number>;
  unsubscribe(subId: number): void;
  asyncIterableIterator<T>(triggers: string | string[]): AsyncIterableIterator<T>;
}

// ============================================================================
// GraphQL Context
// ============================================================================

/**
 * Canonical GraphQL context available in all resolvers.
 *
 * Contains the shared runtime dependencies needed by resolvers:
 * Prisma Client, authenticated user, Express request/response,
 * PubSub, DataLoaders, and request metadata.
 *
 * Prisma Client uses an application-level lifecycle (singleton)
 * and is injected through this context — resolvers should never
 * instantiate their own PrismaClient.
 *
 * @see app/lib/prisma.ts  — Prisma Client singleton
 * @see app/context.ts     — Context factory
 */
export interface GraphQLContext {
  /** Application-level Prisma Client — shared singleton, never per-request */
  prisma: PrismaClient;
  /** Express request object */
  req: Request;
  /** Express response object */
  res: Response;
  /** Currently authenticated user, or null when unauthenticated */
  user: Common.User | null;
  /** Authenticated user ID as string, or null when unauthenticated (derived from user._id) */
  userId: string | null;
  /** PubSub instance for subscriptions */
  pubsub: PubSub;
  /** Data loaders for batching/caching */
  loaders?: DataLoaders;
  /** Request ID for tracing — always present (from x-request-id header or generated UUID) */
  requestId: string;
}

/**
 * HTTP-specific context — identical to base GraphQLContext.
 * Express req/res are always present for HTTP operations.
 */
export type HttpGraphQLContext = GraphQLContext;

/**
 * WebSocket-specific context for subscription runtime (see #147).
 * Express req/res are not available over WebSocket connections;
 * authentication comes through connectionParams instead.
 */
export interface WsGraphQLContext {
  /** Application-level Prisma Client — shared singleton */
  prisma: PrismaClient;
  /** Currently authenticated user, or null when unauthenticated */
  user: Common.User | null;
  /** Authenticated user ID as string, or null when unauthenticated */
  userId: string | null;
  /** PubSub instance for subscriptions */
  pubsub: PubSub;
  /** Data loaders for batching/caching */
  loaders?: DataLoaders;
  /** Request ID for tracing — always present */
  requestId: string;
  /** Parameters passed during WebSocket handshake */
  connectionParams?: Record<string, unknown>;
}

// ============================================================================
// Data Loaders
// ============================================================================

/** DataLoader type for batch loading */
export interface DataLoader<K, V> {
  load(key: K): Promise<V>;
  loadMany(keys: K[]): Promise<(V | Error)[]>;
  clear(key: K): this;
  clearAll(): this;
  prime(key: K, value: V): this;
}

export interface DataLoaders {
  userLoader: DataLoader<string, Common.User | null>;
  postLoader: DataLoader<string, Common.Post | null>;
  commentLoader: DataLoader<string, Common.Comment | null>;
  voteLoader: DataLoader<string, Common.Vote | null>;
  quoteLoader: DataLoader<string, Common.Quote | null>;
  messageRoomLoader: DataLoader<string, Common.MessageRoom | null>;
  notificationLoader: DataLoader<string, Common.Notification | null>;
}

// ============================================================================
// Resolver Types
// ============================================================================

/** GraphQL resolve info type */
export interface GraphQLResolveInfo {
  fieldName: string;
  fieldNodes: readonly unknown[];
  returnType: unknown;
  parentType: unknown;
  path: { key: string | number; prev?: unknown };
  schema: unknown;
  fragments: Record<string, unknown>;
  rootValue: unknown;
  operation: unknown;
  variableValues: Record<string, unknown>;
}

/**
 * Base resolver function type
 */
export type ResolverFn<TResult, TParent = unknown, TArgs = Record<string, unknown>> = (
  parent: TParent,
  args: TArgs,
  context: GraphQLContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

/**
 * Resolver map for a specific type
 */
export type TypeResolvers<TSource = unknown> = {
  [field: string]: ResolverFn<unknown, TSource, Record<string, unknown>>;
};

// ============================================================================
// Query Resolvers
// ============================================================================

/**
 * Query resolver types
 * @note When implementing resolvers, ensure return types match these definitions.
 * Use `satisfies QueryResolvers` to verify type compatibility.
 */
export interface QueryResolvers {
  // User queries
  user: ResolverFn<Common.User | null, unknown, { username: string }>;
  users: ResolverFn<Common.User[], unknown, { limit?: number; offset?: number }>;
  searchUser: ResolverFn<Common.User[], unknown, { queryName: string }>;
  getUserFollowInfo: ResolverFn<
    FollowInfoEntry[],
    unknown,
    { username: string; filter?: string | null }
  >;
  checkDuplicateEmail: ResolverFn<boolean, unknown, { email: string }>;

  // Post queries
  post: ResolverFn<Common.Post | null, unknown, { postId: string }>;
  posts: ResolverFn<Common.PaginatedResult<Common.Post>, unknown, PostQueryArgs>;
  featuredPosts: ResolverFn<Common.PaginatedResult<Common.Post>, unknown, PostQueryArgs>;

  // Quote queries
  latestQuotes: ResolverFn<Common.Quote[], unknown, { limit: number }>;

  // Tag queries
  tag: ResolverFn<Common.Tag | null, unknown, { tagId: string }>;
  tags: ResolverFn<
    Common.Tag[],
    unknown,
    { limit?: number; created?: string; key?: string; title?: string }
  >;

  // Activity queries
  activities: ResolverFn<Common.PaginatedResult<Common.Activity>, unknown, ActivityQueryArgs>;

  // Notification queries
  notifications: ResolverFn<Common.Notification[], unknown, { limit?: number | null }>;
  notificationHistory: ResolverFn<Common.Notification[], unknown, { limit?: number | null }>;

  // Message queries
  messages: ResolverFn<Common.Message[], unknown, MessagesArgs>;
  messageRoom: ResolverFn<Common.MessageRoom | null, unknown, { otherUserId: string }>;
  messageRooms: ResolverFn<Common.MessageRoom[]>;
  messageReactions: ResolverFn<Common.Reaction[], unknown, { messageId: string }>;

  // Roster (buddy) queries
  getPresence: ResolverFn<PresenceView | null, unknown, { userId: string }>;
  getBuddyList: ResolverFn<BuddyWithPresenceResult[]>;
  buddyRequests: ResolverFn<BuddyRelationshipResult[]>;
  roster: ResolverFn<RosterQueryResult>;
  userBlockStatus: ResolverFn<UserBlockStatusResult, unknown, { userId: string }>;

  // Typing queries
  getTypingUsers: ResolverFn<Common.Typing[], unknown, { messageRoomId: string }>;

  // Action reactions
  actionReactions: ResolverFn<Common.Reaction[], unknown, { actionId: string }>;

  // Admin queries
  getBotReportedUsers: ResolverFn<Common.User[], unknown, { sortBy?: string; limit?: number }>;

  // Token verification
  verifyUserPasswordResetToken: ResolverFn<boolean, unknown, { token: string }>;
}

// ============================================================================
// Mutation Resolvers
// ============================================================================

/**
 * Mutation resolver types
 * @note When implementing resolvers, ensure return types match these definitions.
 * Use `satisfies MutationResolvers` to verify type compatibility.
 */
export interface MutationResolvers {
  // User mutations
  followUser: ResolverFn<Common.User, unknown, { user_id: string; action: string }>;
  updateUser: ResolverFn<
    Common.User,
    unknown,
    {
      user: {
        _id: string;
        name?: string | null;
        username?: string | null;
        email?: string | null;
        password?: string | null;
        avatar?: string | null;
        bio?: string | null;
        contributorBadge?: boolean | null;
        themePreference?: string | null;
      };
    }
  >;
  updateUserAvatar: ResolverFn<
    Common.User,
    unknown,
    { user_id: string; avatarQualities?: Record<string, unknown> | null }
  >;
  updateUserPassword: ResolverFn<
    boolean,
    unknown,
    { username: string; password: string; token: string }
  >;
  disableUser: ResolverFn<Common.User, unknown, { userId: string }>;
  enableUser: ResolverFn<Common.User, unknown, { userId: string }>;

  // Post mutations
  addPost: ResolverFn<Common.Post, unknown, { post: Common.PostInput }>;
  deletePost: ResolverFn<Common.Post, unknown, { postId: string }>;
  approvePost: ResolverFn<
    Common.Post,
    unknown,
    { postId: string; userId: string; remove?: boolean }
  >;
  rejectPost: ResolverFn<
    Common.Post,
    unknown,
    { postId: string; userId: string; remove?: boolean }
  >;
  reportPost: ResolverFn<Common.Post, unknown, { postId: string; userId: string }>;
  updatePostBookmark: ResolverFn<Common.Post, unknown, { postId: string; userId: string }>;
  toggleVoting: ResolverFn<Common.Post, unknown, { postId: string }>;
  updateFeaturedSlot: ResolverFn<Common.Post, unknown, { postId: string; featuredSlot?: number }>;

  // Comment mutations
  addComment: ResolverFn<Common.Comment, unknown, { comment: Common.CommentInput }>;
  updateComment: ResolverFn<Common.Comment, unknown, { commentId: string; content: string }>;
  deleteComment: ResolverFn<Common.Comment, unknown, { commentId: string }>;

  // Vote mutations
  addVote: ResolverFn<Common.Vote, unknown, { vote: Common.VoteInput }>;
  deleteVote: ResolverFn<Common.Vote, unknown, { voteId: string }>;

  // Quote mutations
  addQuote: ResolverFn<Common.Quote, unknown, { quote: Common.QuoteInput }>;
  deleteQuote: ResolverFn<Common.Quote, unknown, { quoteId: string }>;

  // Message mutations
  createMessage: ResolverFn<Common.Message, unknown, { message: Common.MessageInput }>;
  deleteMessage: ResolverFn<Common.Message, unknown, { messageId: string }>;
  createPostMessageRoom: ResolverFn<Common.MessageRoom, unknown, { postId: string }>;

  // Reaction mutations
  addActionReaction: ResolverFn<Common.Reaction, unknown, { reaction: Common.ReactionInput }>;
  updateActionReaction: ResolverFn<Common.Reaction, unknown, { _id: string; emoji: string }>;
  deleteActionReaction: ResolverFn<boolean, unknown, { _id: string }>;
  addMessageReaction: ResolverFn<Common.Reaction, unknown, { reaction: Common.ReactionInput }>;
  updateReaction: ResolverFn<Common.Reaction, unknown, { _id: string; emoji: string }>;

  // Tag mutations
  createTag: ResolverFn<Common.Tag, unknown, { tag: Common.TagInput }>;

  // Roster mutations
  addBuddy: ResolverFn<BuddyRelationshipResult, unknown, { userId: string }>;
  acceptBuddy: ResolverFn<BuddyRelationshipResult, unknown, { requestId: string }>;
  declineBuddy: ResolverFn<BuddyMutationResult, unknown, { requestId: string }>;
  blockUser: ResolverFn<UserBlockStatusResult, unknown, { userId: string }>;
  unblockUser: ResolverFn<UserBlockStatusResult, unknown, { userId: string }>;
  removeBuddy: ResolverFn<BuddyMutationResult, unknown, { userId: string }>;

  // Presence mutations
  heartbeat: ResolverFn<HeartbeatResult>;
  updatePresence: ResolverFn<
    Common.Presence,
    unknown,
    { presence: { status: string; statusMessage?: string | null } }
  >;

  // Typing mutations
  updateTyping: ResolverFn<
    TypingResult,
    unknown,
    { typing: { messageRoomId: string; isTyping: boolean } }
  >;

  // Notification mutations
  removeNotification: ResolverFn<Common.Notification, unknown, { notificationId: string }>;
  clearAllNotifications: ResolverFn<number>;

  // Invite & Report mutations
  sendUserInvite: ResolverFn<MutationResult, unknown, { email: string }>;
  requestUserAccess: ResolverFn<
    Common.UserInvite,
    unknown,
    { requestUserAccessInput: Common.RequestUserAccessInput }
  >;
  reportUser: ResolverFn<MutationResult, unknown, { reportUserInput: Common.ReportUserInput }>;
  reportBot: ResolverFn<MutationResult, unknown, { userId: string; reporterId: string }>;

  // Email mutations
  sendPasswordResetEmail: ResolverFn<boolean, unknown, { email: string }>;
  sendInvestorMail: ResolverFn<boolean, unknown, { email: string }>;
  sendContactMessage: ResolverFn<boolean, unknown, { email: string; message: string }>;

  // Newsletter mutations
  subscribeToNewsletter: ResolverFn<
    boolean,
    unknown,
    { email: string; consentVersion: string; source: string }
  >;
  confirmNewsletterSubscription: ResolverFn<boolean, unknown, { token: string }>;
  unsubscribeFromNewsletter: ResolverFn<boolean, unknown, { token: string }>;
}

// ============================================================================
// Subscription Resolvers
// ============================================================================

/**
 * Subscription resolver types
 * @note When implementing resolvers, ensure payload types match these definitions.
 */
export interface SubscriptionResolvers {
  presence: SubscriptionResolver<Common.Presence, { userId?: string }>;
  notification: SubscriptionResolver<Common.Notification, { userId: string }>;
  message: SubscriptionResolver<Common.Message, { messageRoomId: string }>;
  typing: SubscriptionResolver<TypingPayload, { messageRoomId: string }>;
}

/**
 * Generic subscription resolver type
 */
export type SubscriptionResolver<TPayload, TArgs = Record<string, unknown>> = {
  subscribe: ResolverFn<AsyncIterator<TPayload>, unknown, TArgs>;
  resolve?: (payload: TPayload) => TPayload;
};

// ============================================================================
// Field Resolvers
// ============================================================================

export interface PostResolvers extends TypeResolvers<Common.Post> {
  creator: ResolverFn<Common.User | null, Common.Post>;
  comments: ResolverFn<Common.Comment[], Common.Post>;
  votes: ResolverFn<Common.Vote[], Common.Post>;
  quotes: ResolverFn<Common.Quote[], Common.Post>;
  messageRoom: ResolverFn<Common.MessageRoom | null, Common.Post>;
}

export interface CommentResolvers extends TypeResolvers<Common.Comment> {
  user: ResolverFn<Common.User | null, Common.Comment>;
}

export interface VoteResolvers extends TypeResolvers<Common.Vote> {
  user: ResolverFn<Common.User | null, Common.Vote>;
}

export interface QuoteResolvers extends TypeResolvers<Common.Quote> {
  user: ResolverFn<Common.User | null, Common.Quote>;
}

export interface MessageResolvers extends TypeResolvers<Common.Message> {
  user: ResolverFn<Common.User | null, Common.Message>;
}

export interface NotificationResolvers extends TypeResolvers<Common.Notification> {
  userBy: ResolverFn<Common.User | null, Common.Notification>;
  post: ResolverFn<Common.Post | null, Common.Notification>;
}

export interface ActivityResolvers extends TypeResolvers<Common.Activity> {
  user: ResolverFn<Common.User | null, Common.Activity>;
  post: ResolverFn<Common.Post | null, Common.Activity>;
  vote: ResolverFn<Common.Vote | null, Common.Activity>;
  comment: ResolverFn<Common.Comment | null, Common.Activity>;
  quote: ResolverFn<Common.Quote | null, Common.Activity>;
}

export interface RosterResolvers extends TypeResolvers<Common.Roster> {
  buddy: ResolverFn<Common.User | null, Common.Roster>;
}

export interface UserResolvers extends TypeResolvers<Common.User> {
  reputation: ResolverFn<Common.Reputation | null, Common.User>;
}

// ============================================================================
// Complete Resolver Map
// ============================================================================

export interface Resolvers {
  Query: QueryResolvers;
  Mutation: MutationResolvers;
  Subscription: SubscriptionResolvers;
  Post: PostResolvers;
  Comment: CommentResolvers;
  Vote: VoteResolvers;
  Quote: QuoteResolvers;
  Message: MessageResolvers;
  Notification: NotificationResolvers;
  Activity: ActivityResolvers;
  Roster: RosterResolvers;
  User: UserResolvers;
}

// ============================================================================
// Query/Mutation Arguments
// ============================================================================

export interface PostQueryArgs {
  limit?: number;
  offset?: number;
  searchKey?: string;
  startDateRange?: string;
  endDateRange?: string;
  friendsOnly?: boolean;
  interactions?: boolean;
  userId?: string;
  sortOrder?: string;
  tagId?: string;
  approved?: boolean;
  deleted?: boolean;
}

export interface ActivityQueryArgs {
  user_id: string;
  limit: number;
  offset: number;
  searchKey?: string;
  startDateRange?: string;
  endDateRange?: string;
  activityEvent?: Common.ActivityEventType[] | null;
}

// ============================================================================
// Subscription Payloads
// ============================================================================

export interface TypingPayload {
  messageRoomId: string;
  userId: string;
  user?: Common.User;
  isTyping: boolean;
  timestamp: number;
}

// ============================================================================
// Mutation Results
// ============================================================================

export interface UserBlockStatusResult {
  userId: string;
  blockedByMe: boolean;
  blockedMe: boolean;
}

export interface BuddyUserResult {
  _id: string;
  name: string | null;
  username: string | null;
  avatar: unknown;
}

export interface BuddyRelationshipResult {
  _id: string;
  status: 'pending' | 'accepted';
  requester: BuddyUserResult;
  recipient: BuddyUserResult;
  createdAt: Date;
  acceptedAt: Date | null;
}

export interface BuddyWithPresenceResult {
  user: BuddyUserResult;
  presence: Common.Presence | null;
}

export interface BuddyMutationResult {
  _id: string;
  success: boolean;
}

export interface MutationResult {
  success?: boolean;
  code?: string;
  message?: string;
}

export interface HeartbeatResult {
  success: boolean;
  timestamp: string | number;
  status?: string;
  statusMessage?: string;
}

export interface TypingResult {
  success: boolean;
  messageRoomId: string;
  isTyping: boolean;
}

export interface RosterQueryResult {
  buddies: Common.Roster[];
  pendingRequests: Common.Roster[];
  blockedUsers: Common.User[];
}

// ============================================================================
// Subscription Events/Channels
// ============================================================================

export const SUBSCRIPTION_EVENTS = {
  PRESENCE_UPDATED: 'PRESENCE_UPDATED',
  NOTIFICATION_CREATED: 'NOTIFICATION_CREATED',
  MESSAGE_CREATED: 'MESSAGE_CREATED',
  MESSAGE_UPDATED: 'MESSAGE_UPDATED',
  MESSAGE_DELETED: 'MESSAGE_DELETED',
  TYPING_UPDATED: 'TYPING_UPDATED',
  POST_CREATED: 'POST_CREATED',
  POST_UPDATED: 'POST_UPDATED',
  POST_DELETED: 'POST_DELETED',
} as const;

export type SubscriptionEvent = (typeof SUBSCRIPTION_EVENTS)[keyof typeof SUBSCRIPTION_EVENTS];

/** Vote as the post page reads it. `tags` is a string in the GraphQL schema. */
export type PostDetailVote = Omit<Common.Vote, 'tags'> & {
  tags: string | null;
  user: Common.User | null;
};

/** A single post with what the post page shows: authors, votes, comments, quotes and room. */
export type PostDetail = Omit<GraphQLPost, 'votes' | 'comments' | 'quotes' | 'messageRoom'> & {
  votes: PostDetailVote[];
  comments: (Common.Comment & { user: Common.User | null })[];
  quotes: (Common.Quote & { user: Common.User | null })[];
  messageRoom: Common.MessageRoom | null;
};

/**
 * One row of `getUserFollowInfo`, which the schema returns as JSON. Same shape as the
 * legacy resolver; `profileFollows` is whether the profile's owner follows this user.
 */
export interface FollowInfoEntry {
  id: string;
  username: string;
  /** Display name, when set. */
  name: string | null;
  avatar: unknown;
  numFollowers: number;
  numFollowing: number;
  profileFollows: boolean;
}

/** `getPresence` result. Without a stored record there is no `_id`, as in legacy. */
export type PresenceView = Omit<Common.Presence, '_id'> & { _id?: string };
