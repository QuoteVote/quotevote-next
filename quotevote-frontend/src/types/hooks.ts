/**
 * Type definitions for custom hooks
 * All hook-related types are defined here following Migration Rules
 */

import type { BuddyRequest } from '@/types/buddylist'

// ============================================================================
// Pagination Types
// ============================================================================

/**
 * Configuration options for usePagination hook
 */
export interface PaginationOptions {
  /** Default page number (default: 1) */
  defaultPage?: number
  /** Default page size (default: 20) */
  defaultPageSize?: number
  /** URL parameter name for page (default: 'page') */
  pageParam?: string
  /** URL parameter name for page size (default: 'page_size') */
  pageSizeParam?: string
  /** Callback when page changes */
  onPageChange?: (page: number) => void
  /** Callback when page size changes */
  onPageSizeChange?: (pageSize: number) => void
  /** Reset to page 1 when filters change (default: true) */
  resetOnFilterChange?: boolean
}

/**
 * Pagination calculation result
 */
export interface PaginationCalculation {
  /** Current page number (normalized) */
  currentPage: number
  /** Total number of pages */
  totalPages: number
  /** Total count of items */
  totalCount: number
  /** Items per page */
  pageSize: number
  /** Whether there is a next page */
  hasNextPage: boolean
  /** Whether there is a previous page */
  hasPreviousPage: boolean
  /** Start index for current page */
  startIndex: number
  /** End index for current page */
  endIndex: number
}

/**
 * Return type for usePagination hook
 */
export interface UsePaginationReturn {
  /** Current page number */
  currentPage: number
  /** Current page size */
  pageSize: number
  /** Handler to change page */
  handlePageChange: (page: number) => void
  /** Handler to change page size */
  handlePageSizeChange: (size: number) => void
  /** Reset to first page */
  resetToFirstPage: () => void
  /** Calculate pagination metadata */
  calculatePagination: (totalCount: number) => PaginationCalculation
  /** Legacy support - alias for handlePageChange */
  setCurrentPage: (page: number) => void
  /** Legacy support - alias for handlePageSizeChange */
  setPageSize: (size: number) => void
}

// ============================================================================
// Presence Heartbeat Types
// ============================================================================

/**
 * Return type for usePresenceHeartbeat hook
 */
export interface UsePresenceHeartbeatReturn {
  /** Apollo mutation error if heartbeat fails */
  error: Error | undefined
}

// ============================================================================
// Presence Subscription Types
// ============================================================================

/**
 * Presence data structure from subscription
 */
export interface PresenceData {
  /** User ID */
  userId: string
  /** Status (e.g., 'online', 'offline', 'away') */
  status: string
  /** Status message */
  statusMessage?: string
  /** Last seen timestamp (ISO string) */
  lastSeen?: string
}

/**
 * Presence subscription result
 */
export interface PresenceSubscriptionResult {
  /** Presence data from subscription */
  presence: PresenceData
}

// ============================================================================
// Responsive Types
// ============================================================================

/**
 * Tailwind breakpoint names
 */
export type ResponsiveBreakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl'

/**
 * Return type for useResponsive hook
 */
export interface UseResponsiveReturn {
  /** Current breakpoint */
  breakpoint: ResponsiveBreakpoint
  /** Whether screen is small (< 640px) */
  isSmallScreen: boolean
  /** Whether screen is medium (>= 768px) */
  isMediumScreen: boolean
  /** Whether screen is large (>= 1024px) */
  isLargeScreen: boolean
  /** Whether screen is extra large (>= 1280px) */
  isExtraLargeScreen: boolean
}

// ============================================================================
// Buddy Management Types
// ============================================================================

/**
 * Result of removeBuddy / declineBuddy
 */
export interface BuddyMutationResult {
  _id: string
  success: boolean
}

/**
 * Return type for useBuddyManagement hook
 */
export interface UseBuddyManagementReturn {
  /** Send a buddy request to a user */
  addBuddy: (userId: string) => Promise<BuddyRequest>
  /** Accept a buddy request */
  acceptBuddy: (requestId: string) => Promise<BuddyRequest>
  /** Decline a buddy request */
  declineBuddy: (requestId: string) => Promise<BuddyMutationResult>
  /** Remove a buddy */
  removeBuddy: (userId: string) => Promise<BuddyMutationResult>
}

/**
 * Return type for useUserBlock hook
 */
export interface UseUserBlockReturn {
  /** Current user blocked the other user */
  blockedByMe: boolean
  /** Other user blocked the current user */
  blockedMe: boolean
  /** Block the other user */
  block: () => Promise<void>
  /** Unblock the other user */
  unblock: () => Promise<void>
  /** Read the block status again, e.g. after the server refuses a message because of a block */
  refetch: () => Promise<unknown>
  /** Block status is loading */
  loading: boolean
}

/**
 * Block status data
 */
export interface UserBlockStatusData {
  userBlockStatus: { userId: string; blockedByMe: boolean; blockedMe: boolean }
}

// ============================================================================
// Typing Indicator Types
// ============================================================================

/**
 * Typing mutation variables
 */
export interface TypingMutationVariables {
  typing: {
    /** Message room ID */
    messageRoomId: string
    /** Whether user is typing */
    isTyping: boolean
  }
}

/**
 * Return type for useTypingIndicator hook
 */
export interface UseTypingIndicatorReturn {
  /** Handler to call when user starts typing */
  handleTyping: () => void
  /** Handler to call when user stops typing */
  stopTyping: () => void
}

// ============================================================================
// Message Subscription Types
// ============================================================================

/**
 * Message data structure from subscription
 */
export interface MessageSubscriptionData {
  /** Message ID */
  _id: string
  /** Message room ID */
  messageRoomId: string
  /** User ID who sent the message */
  userId: string
  /** User name */
  userName: string
  /** Message title */
  title?: string
  /** Message text */
  text: string
  /** Creation timestamp */
  created: string
  /** Message type */
  type?: string
  /** Set on the event sent when its author deletes it (#794) */
  deleted?: boolean | null
  /** Mutation type */
  mutation_type?: string
}

/**
 * Message subscription result
 */
export interface MessageSubscriptionResult {
  /** Message data from subscription */
  message: MessageSubscriptionData
}

// ============================================================================
// Typing Subscription Types
// ============================================================================

/**
 * Typing event data structure from subscription
 */
export interface TypingEventData {
  /** Message room ID */
  messageRoomId: string
  /** User ID who is typing */
  userId: string
  /** User information */
  user?: {
    _id: string
    name?: string | null
    username?: string | null
  } | null
  /** Whether user is typing */
  isTyping: boolean
  /** Timestamp of typing event */
  timestamp: string
}

/**
 * Typing subscription result
 */
export interface TypingSubscriptionResult {
  /** Typing event data from subscription */
  typing: TypingEventData | null
}

// ============================================================================
// Notification Subscription Types
// ============================================================================

/**
 * Notification data structure from subscription
 */
export interface NotificationSubscriptionData {
  /** Notification ID */
  _id: string
  /** User ID who receives the notification */
  userId: string
  /** User ID who triggered the notification */
  userIdBy: string
  /** User information who triggered the notification */
  userBy?: {
    name?: string | null
    avatar?: string | null
  } | null
  /** Notification label */
  label?: string
  /** Notification status */
  status?: string
  /** Creation timestamp */
  created: string
  /** Notification type */
  notificationType: string
  /** Related post (if applicable) */
  post?: {
    _id: string
    url?: string
  } | null
}

/**
 * Notification subscription result
 */
export interface NotificationSubscriptionResult {
  /** Notification data from subscription */
  notification: NotificationSubscriptionData
}

/**
 * Return type for useAutoResizeTextarea hook
 */
export interface UseAutoResizeTextareaReturn {
  /** Ref to attach to the textarea (merge with react-hook-form's ref) */
  ref: React.RefObject<HTMLTextAreaElement | null>
  /** Recompute the height, e.g. after a value is set programmatically */
  resize: () => void
}

// ============================================================================
// Socket Status Types
// ============================================================================

/** Called when the subscription WebSocket connects or closes (#625). */
export type SocketStatusListener = () => void
