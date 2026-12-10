/**
 * Chat-related TypeScript types
 * Includes message, participant, and handler definitions
 */

/**
 * Basic participant information used across chat UIs
 */
export interface ChatParticipant {
    /** Backend identifier (GraphQL `id`) */
    id: string
    /** Public username */
    username: string
    /** Optional display name */
    name?: string
    /** Optional avatar URL or avataaars data object */
    avatar?: string | Record<string, unknown>
    /** Optional contributor badge or role */
    contributorBadge?: string
    /** Additional metadata */
    [key: string]: unknown
}

/**
 * Buddy search result from `searchUser` GraphQL query
 * Note: The backend currently returns `_id`; we keep it alongside `id`
 */
export interface BuddySearchResult extends ChatParticipant {
    /** Mongo-style identifier from GraphQL (`_id`) */
    _id: string
}

/**
 * Message structure for chat rooms, aligned with NEW_MESSAGE_SUBSCRIPTION
 */
/** One member's read of a message (the API's ReadByDetailedEntry). */
export interface ReadByDetailedEntry {
    userId?: string | null
    readAt?: string | null
}

/** Whether the other member has seen my latest direct message, and when (if known). */
export interface SeenReceipt {
    readAt: Date | null
}

export interface ChatMessage {
    /** Unique message identifier */
    _id: string
    /** Room identifier the message belongs to */
    messageRoomId: string
    /** Author user identifier */
    userId: string
    /** Author username */
    userName?: string
    /** Optional message title or subject */
    title?: string
    /** Text content of the message */
    text?: string
    /** ISO timestamp of creation */
    created: string
    /** Message type (e.g., system, user) */
    type?: string
    /** Set when its author deleted it; the text is then a note saying so */
    deleted?: boolean | null
    /** Mutation type (e.g., created/updated/deleted) */
    mutation_type?: string
    /** Who read it and when; messages read before read times were kept have no entries */
    readByDetailed?: Array<ReadByDetailedEntry | null> | null
    /** Additional backend fields */
    [key: string]: unknown
}

/**
 * Handler that processes or sends a single chat message
 */
export type ChatMessageHandler = (message: ChatMessage) => void | Promise<void>

/**
 * Handler used when adding a buddy from search or buddy UIs
 */
export type AddBuddyHandler = (userId: string) => Promise<void>

/**
 * Chat room metadata used across chat UIs
 * Mirrors the fields returned by GET_CHAT_ROOMS
 */
export interface ChatRoom {
    /** Room identifier */
    _id: string
    /** Participants (user ids) */
    users?: Array<string | { toString: () => string }> | null
    /** Room type: USER (DM) or POST (group for a quote) */
    messageType?: string | null
    /** Room title (for groups or resolved DM display) */
    title?: string | null
    /** Optional avatar URL or avataaars qualities resolved by backend */
    avatar?: string | Record<string, unknown> | null
    /** ISO timestamp when room was created */
    created: string
    /** ISO timestamp of last message */
    lastMessageTime?: string | null
    /** ISO timestamp of last activity (message or read receipt) */
    lastActivity?: string | null
    /** Number of unread messages for current user */
    unreadMessages?: number | null
    /** The newest message, for the list's preview line */
    lastMessage?: {
        text?: string | null
        userId?: string | null
        userName?: string | null
        created?: string | null
        /** Someone other than the sender has read it (✓✓) */
        readByOther?: boolean | null
    } | null
    /** Optional post details for POST rooms */
    postDetails?: {
        _id?: string
        title?: string | null
        text?: string | null
        url?: string | null
    } | null
}

/**
 * Extended chat message with additional user and read status information
 */
export interface ExtendedChatMessage extends ChatMessage {
  user?: {
    _id?: string;
    name?: string;
    username?: string;
    avatar?: string | null | undefined | Record<string, unknown>;
    [key: string]: unknown;
  };
  readBy?: Array<string | { toString(): string } | null | undefined>;
}

/**
 * Props for MessageItem component
 */
export interface MessageItemProps {
  message: ExtendedChatMessage;
  /** The room's type: only messages in a post's chat can be deleted */
  roomType?: string | null;
}

/**
 * Props for MessageSend component
 */
export interface MessageSendProps {
  messageRoomId?: string | null;
  type: string;
  title?: string | null;
  /**
   * For DMs started from a profile or post, this is
   * the target user / component identifier when a room
   * does not yet exist.
   */
  componentId?: string | null;
  /**
   * The other member of a direct chat, from the open room (#850). The message box uses it
   * to show the block notice for the right side.
   */
  otherUserId?: string | null;
}

/**
 * Chat user information
 */
export interface ChatUser {
  _id?: string;
  name?: string;
  username?: string;
  avatar?: string;
  contributorBadge?: string | null;
}

/**
 * Chat room reference for selected room state
 */
export interface ChatRoomRef {
  users?: (string | { toString(): string })[];
}

/**
 * Selected room state interface
 */
export interface SelectedRoomState {
  room?: ChatRoomRef;
  users?: (string | { toString(): string })[];
}

/**
 * Typing indicator props
 */
export interface TypingIndicatorProps {
  messageRoomId?: string | null;
}

/**
 * Typing user information
 */
export interface TypingUser {
  userId: string;
  user?: {
    name?: string | null;
    username?: string | null;
  } | null;
  timestamp: string;
}

/**
 * Staged (not yet persisted) DM room — used when starting a new conversation
 * before the first message has been sent.
 */
export interface StagedChatRoom {
  _id: null;
  title: string;
  avatar: string | Record<string, unknown> | null;
  messageType: 'USER';
  users: string[];
  /** The other member. Sent as `componentId`, since the room doesn't exist yet (#713). */
  recipientId: string;
  username?: string;
}

/**
 * Presence status type
 */
export type PresenceStatus = 'online' | 'away' | 'dnd' | 'offline' | 'invisible';

/**
 * Presence icon props
 */
export interface PresenceIconProps {
  status: PresenceStatus;
  className?: string;
}

/**
 * The tag a discussion's post belongs to, shown on its card as #title (#531)
 */
export interface ConversationTag {
  tagId: string;
  title: string;
}

/** Someone taking part in a conversation, used to match `@user` searches */
export interface ConversationPerson {
  username?: string | null;
  name?: string | null;
}

/**
 * What a conversation can be found by in the Messages search (#531): its
 * title and post, the text of its messages, the people in it and its tag.
 */
export interface ConversationSearchContext {
  messages: string[];
  people: ConversationPerson[];
  tag?: ConversationTag | null;
}

/** Message authors per room, fetched only while searching by @person */
export interface ChatRoomSearchMessage {
  _id: string;
  userId?: string | null;
  user?: { _id: string; username?: string | null; name?: string | null } | null;
}

export interface GetChatRoomSearchData {
  messageRooms: Array<{ _id: string; messages?: ChatRoomSearchMessage[] | null } | null> | null;
}

/** One message matching a server-side search (#601) */
export interface MessageSearchMatch {
  _id: string;
  messageRoomId: string;
  created: string;
  snippet: string;
}

export interface SearchMessagesData {
  searchMessages: { results: MessageSearchMatch[]; nextCursor?: string | null } | null;
}

export interface MessageSearchState {
  /** Matches loaded so far for the current text, newest first */
  matches: MessageSearchMatch[];
  /** The current text has no results yet: still typing, or the first page is loading */
  pending: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  failed: boolean;
  loadMoreFailed: boolean;
  loadMore: () => Promise<void>;
  retry: () => void;
}

export interface ChatSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
}

export interface AddBuddyPanelProps {
  onBack: () => void;
}

/**
 * Older messages a conversation has loaded beyond its newest page (#796), for one room.
 */
export interface OlderMessagesState {
    /** Room these messages belong to; a different room starts empty */
    roomId: string | null
    /** Messages outside the newest page: older pages, and messages pushed out by new ones */
    messages: ChatMessage[]
    /** True once a page came back short, so there's nothing older to load */
    reachedStart: boolean
}
