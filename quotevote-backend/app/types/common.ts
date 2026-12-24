/**
 * Core Domain Types
 * Base TypeScript types for the backend domain entities
 * These types represent the core business objects without Mongoose-specific features
 */

// ============================================================================
// Enums and Constants
// ============================================================================

export type ActivityEventType =
  | 'POSTED'
  | 'VOTED'
  | 'COMMENTED'
  | 'QUOTED'
  | 'LIKED'
  | 'UPVOTED'
  | 'DOWNVOTED';

export type PresenceStatus = 'online' | 'away' | 'dnd' | 'offline' | 'invisible';

export type NotificationType =
  | 'FOLLOW'
  | 'VOTE'
  | 'COMMENT'
  | 'COMMENTED'
  | 'QUOTE'
  | 'QUOTED'
  | 'MESSAGE'
  | 'MENTION'
  | 'SYSTEM'
  | 'UPVOTED'
  | 'DOWNVOTED';

/** Alias kept for call sites that distinguish GraphQL vs stored values. */
export type StoredNotificationType = NotificationType;

export type VoteType = 'up' | 'down';

/** The six passage responses a member can give, as stored in a vote's `tags`. */
export type VoteTag = '#agree' | '#disagree' | '#true' | '#false' | '#like' | '#dislike';

/** The pair a response belongs to. A member holds at most one response per pair on a passage. */
export type VoteAxis = 'agreement' | 'truth' | 'liking';

export type MessageType = 'USER' | 'POST' | 'SYSTEM';

export type RosterStatus = 'pending' | 'accepted' | 'declined' | 'blocked';

export type AccountStatus = 'active' | 'disabled' | 'suspended' | 'pending' | 'deletion_in_progress';

/** Staff roles (#616). A user may hold several; admins can do everything. */
export type StaffRole = 'admin' | 'moderator' | 'inviteApprover';

/** What a staff member did (#616). Mirrors the Prisma `StaffActionKind` enum. */
export type StaffActionKind =
  | 'role_granted'
  | 'role_revoked'
  | 'invite_approved'
  | 'invite_declined'
  | 'invite_reset'
  | 'user_disabled'
  | 'user_enabled'
  | 'content_removed';

/** One entry in the staff log, as the `staffActions` query returns it. */
export interface StaffAction {
  _id: string;
  action: StaffActionKind;
  actorId: string;
  actor: User | null;
  targetId: string | null;
  target: User | null;
  detail: string | null;
  createdAt: Date;
}

export type VoteOption = '#true' | '#agree' | '#like' | '#false' | '#disagree' | '#dislike';

export type TagPrivacy = 'public' | 'private' | 'restricted';

// ============================================================================
// User Types
// ============================================================================

export interface ReputationMetrics {
  totalInvitesSent: number;
  totalInvitesAccepted: number;
  totalInvitesDeclined: number;
  averageInviteeReputation: number;
  totalReportsReceived: number;
  totalReportsResolved: number;
  totalUpvotes: number;
  totalDownvotes: number;
  totalPosts: number;
  totalComments: number;
}

export interface Reputation {
  _id: string;
  userId?: string;
  overallScore: number;
  inviteNetworkScore: number;
  conductScore: number;
  activityScore: number;
  metrics: ReputationMetrics;
  /** Stored as Date in Mongo; GraphQL serializes to ISO-8601 string. */
  lastCalculated: Date | string | number;
}

export interface User {
  _id: string;
  name?: string;
  username: string;
  email: string;
  password?: string;
  avatar?: string | Record<string, unknown> | null;
  bio?: string;
  location?: string;
  website?: string;
  companyName?: string;
  plan?: string;
  status?: number;
  stripeCustomerId?: string;
  tokens?: number;
  _wallet?: string;
  _votesId?: string;
  favorited?: unknown[];
  contributorBadge?: boolean;
  admin?: boolean;
  emailVerified?: boolean;
  isModerator?: boolean;
  isInviteApprover?: boolean;
  _followingId?: string[];
  _followersId?: string[];
  blockedUserIds?: string[];
  upvotes?: number;
  downvotes?: number;
  accountStatus?: AccountStatus;
  botReports?: number;
  lastBotReportDate?: Date | string;
  settings?: Record<string, unknown>;
  lastLogin?: Date | string;
  joined?: Date | string;
  reputation?: Reputation;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

// ============================================================================
// Post Types
// ============================================================================

export interface Post {
  _id: string;
  userId: string;
  tagId: string;
  title: string;
  text: string;
  url?: string;
  citationUrl?: string;
  attribution?: string;
  upvotes?: number;
  downvotes?: number;
  reported?: number;
  approved?: number;
  approvedBy?: string[];
  rejectedBy?: string[];
  reportedBy?: string[];
  bookmarkedBy?: string[];
  votedBy?: string[];
  enable_voting?: boolean;
  featuredSlot?: number;
  messageRoomId?: string;
  urlId?: string;
  deleted?: boolean;
  created: Date | string;
  updatedAt?: Date | string;
}

// ============================================================================
// Comment Types
// ============================================================================

export interface Comment {
  _id: string;
  userId: string;
  postId?: string;
  content: string;
  startWordIndex: number;
  endWordIndex: number;
  url?: string;
  reaction?: string;
  deleted?: boolean;
  created: Date | string;
  updatedAt?: Date | string;
}

// ============================================================================
// Vote Types
// ============================================================================

export interface Vote {
  _id: string;
  userId: string;
  postId: string;
  type: VoteType;
  startWordIndex?: number;
  endWordIndex?: number;
  tags?: string[];
  content?: string;
  deleted?: boolean;
  created: Date | string;
  updatedAt?: Date | string;
}

export interface VoteLog {
  _id: string;
  userId: string;
  voteId: string;
  postId: string;
  title?: string;
  author?: string;
  description: string;
  action?: string;
  type: VoteType;
  tokens: number;
  created: Date | string;
}

// ============================================================================
// Quote Types
// ============================================================================

export interface Quote {
  _id: string;
  userId: string;
  /** Post author id (legacy `quoted` field). */
  quoted?: string;
  postId: string;
  quote: string;
  startWordIndex?: number;
  endWordIndex?: number;
  deleted?: boolean;
  created: Date | string;
  updatedAt?: Date | string;
}

// ============================================================================
// Message & Chat Types
// ============================================================================

export interface ReadByDetailedEntry {
  userId: string;
  readAt?: Date | string;
}

export interface DeliveredToEntry {
  userId: string;
  deliveredAt?: Date | string;
}

export interface Message {
  _id: string;
  messageRoomId: string;
  userId: string;
  userName?: string;
  title?: string;
  text?: string;
  type?: MessageType;
  mutation_type?: string;
  deleted?: boolean;
  readBy?: string[];
  readByDetailed?: ReadByDetailedEntry[];
  deliveredTo?: DeliveredToEntry[];
  created: Date | string;
  updatedAt?: Date | string;
}

export interface MessageRoom {
  _id: string;
  users?: string[];
  postId?: string;
  messageType?: MessageType;
  title?: string;
  avatar?: string | Record<string, unknown> | null;
  isDirect?: boolean;
  lastMessageTime?: Date | string;
  lastActivity?: Date | string;
  lastSeenMessages?: Record<string, string>;
  unreadMessages?: number;
  created: Date | string;
  updatedAt?: Date | string;
}

/** A message with its author, as the chat views show it. */
export interface MessageWithAuthor extends Message {
  user: User | null;
}

/** The post a post room belongs to, as the chat list shows it. */
export interface MessageRoomPostDetails {
  _id: string;
  title: string;
  text: string;
  userId: string;
  url: string;
}

/** A room with what the chat list shows: title, avatar, unread count and its post. */
/** The newest message of a room, for the chat list's preview line. */
export interface MessageRoomLastMessage {
  text: string;
  userId: string;
  userName: string | null;
  created: Date;
  /** Someone other than the sender has read it (the ✓✓ in the list). */
  readByOther: boolean;
}

export interface MessageRoomView extends MessageRoom {
  postDetails: MessageRoomPostDetails | null;
  lastMessage: MessageRoomLastMessage | null;
}

/** @deprecated Use Message instead. Alias for backwards compatibility. */
export type Messages = Message;

// ============================================================================
// Notification Types
// ============================================================================

export interface Notification {
  _id: string;
  userId: string;
  userIdBy?: string;
  label?: string;
  status: string;
  notificationType?: StoredNotificationType;
  postId?: string;
  created: Date | string;
  updatedAt?: Date | string;
}

/** The post a notification points to; deleted posts are kept so the UI can say so. */
export interface NotificationPost {
  _id: string;
  title: string | null;
  url: string | null;
  deleted: boolean;
}

/** A notification with who sent it and the post it points to. */
export interface NotificationWithRelations extends Notification {
  userBy: User | null;
  post: NotificationPost | null;
}

// ============================================================================
// Activity Types
// ============================================================================

export interface Activity {
  _id: string;
  userId: string;
  postId?: string;
  activityType: ActivityEventType;
  content?: string;
  voteId?: string;
  commentId?: string;
  quoteId?: string;
  created: Date | string;
}

/** Ids of a post's votes, comments and quotes, enough for the counts on an activity card. */
export interface ActivityPostCounts {
  votes: { _id: string }[];
  comments: { _id: string }[];
  quotes: { _id: string }[];
}

/** An activity with the records an activity card shows, loaded in batches per page. */
export interface HydratedActivity extends Activity {
  user: User | null;
  post:
    | (Post & ActivityPostCounts & { creator: User | null; messageRoom: { _id: string } | null })
    | null;
  vote: Vote | null;
  comment: Comment | null;
  quote: Quote | null;
}

// ============================================================================
// Tag Types
// ============================================================================

/** A public topic and its live post count over a recent period (#933). */
export interface PopularTag {
  _id: string;
  title: string;
  postCount: number;
}

export interface PopularTagsArgs {
  /** How far back to count, in hours: 1 to 168, default 24. */
  hours?: number | null;
  /** How many topics to return: 1 to 20, default 5. */
  limit?: number | null;
}

export interface Tag {
  _id: string;
  creatorId: string;
  adminIds?: string[];
  allowedUserIds?: string[];
  privacy: TagPrivacy;
  title: string;
  url?: string;
  description?: string;
  created: Date | string;
  updatedAt?: Date | string;
}

// ============================================================================
// Roster (Buddy) Types
// ============================================================================

export interface Roster {
  _id: string;
  userId: string;
  buddyId: string;
  status: RosterStatus;
  initiatedBy?: string;
  created: Date | string;
  updated?: Date | string;
}

// ============================================================================
// Presence Types
// ============================================================================

export interface Presence {
  _id: string;
  userId: string;
  status: PresenceStatus;
  statusMessage?: string;
  /** Chosen status that survives stale cleanup marking the user offline. */
  preferredStatus?: PresenceStatus;
  preferredStatusMessage?: string;
  lastHeartbeat?: Date | string | number;
  lastSeen?: Date | string | number;
}

// ============================================================================
// Typing Indicator Types
// ============================================================================

export interface Typing {
  messageRoomId: string;
  userId: string;
  isTyping: boolean;
  timestamp: Date | string | number;
}

// ============================================================================
// Reaction Types
// ============================================================================

export interface Reaction {
  _id: string;
  userId: string;
  actionId?: string;
  messageId?: string;
  emoji: string;
  created?: Date | string;
}

// ============================================================================
// Invite & Report Types
// ============================================================================

export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'expired';

export interface UserInvite {
  _id: string;
  email: string;
  invitedBy?: string;
  code?: string;
  status?: InviteStatus;
  created: Date | string;
  expiresAt?: Date | string;
}

/** An invite a member sent, as `getUserInvites` returns it. */
export interface SentUserInvite extends UserInvite {
  /** Same as `created`: the field name the UserInvite type exposes. */
  joined: Date | string;
}

/** An access request as the admin screens list it (legacy `userInviteRequests`). */
export interface UserInviteRequest {
  _id: string;
  email: string;
  /** Legacy invite code as a string: "1" requested, "2" declined, "4" accepted. */
  status: string;
  joined: Date | null;
  /** True once an accepted request has finished signup. */
  signedUp: boolean;
}

export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'inappropriate_content'
  | 'fake_account'
  | 'other';
export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';
export type ReportSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface UserReport {
  _id: string;
  reporterId: string;
  reportedUserId: string;
  reason: ReportReason;
  description?: string;
  status?: ReportStatus;
  severity?: ReportSeverity;
  adminNotes?: string;
  created: Date | string;
}

export type UserReportRecord = UserReport & {
  _reporterId?: { toString(): string } | string;
  _reportedUserId?: { toString(): string } | string;
  createdAt?: Date | string;
};

export interface BotReport {
  _id: string;
  userId: string;
  reporterId: string;
  created: Date | string;
}

// ============================================================================
// Collection Types
// ============================================================================

export interface Collection {
  _id: string;
  userId: string;
  name: string;
  description?: string;
  postIds?: string[];
  created: Date | string;
  updatedAt?: Date | string;
}

// ============================================================================
// Content & Creator Types
// ============================================================================

export interface Domain {
  _id: string;
  key: string;
  name?: string;
  created?: Date | string;
}

export interface Creator {
  _id: string;
  name: string;
  avatar?: string;
  bio?: string;
  created?: Date | string;
}

export interface Content {
  _id: string;
  title: string;
  creatorId: string;
  domainId?: string;
  url?: string;
  created: Date | string;
}

// ============================================================================
// Pagination Types
// ============================================================================

export interface Pagination {
  total_count: number;
  limit: number;
  offset: number;
}

export interface PaginatedResult<T> {
  entities: T[];
  pagination: Pagination;
}

// ============================================================================
// Input Types (for mutations/resolvers)
// ============================================================================

export interface PostInput {
  userId: string;
  /** Legacy / frontend field; maps to Prisma `tagId` (`groupId` in Mongo). */
  groupId?: string;
  tagId?: string;
  title?: string;
  text?: string;
  url?: string;
  citationUrl?: string;
  attribution?: string;
  enable_voting?: boolean;
}

export interface CommentInput {
  userId: string;
  postId: string;
  content: string;
  startWordIndex?: number;
  endWordIndex?: number;
  url?: string;
  reaction?: string;
}

/** `addVote` input, as the GraphQL `VoteInput` sends it: one response as a string. */
export interface VoteInput {
  /** Must be the signed-in member when sent; the resolver votes as the signed-in member. */
  userId?: string | null;
  postId: string;
  type: VoteType;
  tags: string;
  startWordIndex: number;
  endWordIndex: number;
  /** Ignored: the resolver stores the passage text from the post itself. */
  content?: string | null;
}

export interface QuoteInput {
  /** Authenticated quoter; resolvers prefer context.userId over this field. */
  quoter: string;
  /** Post author being quoted (not persisted on Prisma Quote). */
  quoted: string;
  postId: string;
  quote: string;
  startWordIndex?: number;
  endWordIndex?: number;
}

export interface MessageInput {
  messageRoomId?: string;
  userId: string;
  userName?: string;
  title?: string;
  text?: string;
  type?: string;
  postId?: string;
}

export interface ReactionInput {
  userId: string;
  actionId?: string;
  messageId?: string;
  emoji: string;
}

export interface TagInput {
  creatorId: string;
  adminIds?: string[];
  allowedUserIds?: string[];
  privacy: TagPrivacy;
  title: string;
  url?: string;
  description?: string;
}

export interface RosterInput {
  userId: string;
  buddyId: string;
  status?: RosterStatus;
}

export interface PresenceInput {
  userId: string;
  status: PresenceStatus;
  statusMessage?: string;
}

export interface TypingInput {
  messageRoomId: string;
  userId: string;
  isTyping: boolean;
}

export interface ReportUserInput {
  _reportedUserId: string;
  reason: string;
  description?: string | null;
  severity?: string | null;
}

export interface RequestUserAccessInput {
  email: string;
  name?: string;
  message?: string;
}
