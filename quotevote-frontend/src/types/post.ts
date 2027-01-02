/**
 * Post-related TypeScript types
 * Includes post data structure from GraphQL queries
 */

export interface AvataaarsData {
  topType?: string
  accessoriesType?: string
  hairColor?: string
  facialHairType?: string
  facialHairColor?: string
  clotheType?: string
  clotheColor?: string
  graphicType?: string
  eyeType?: string
  eyebrowType?: string
  mouthType?: string
  skinColor?: string
  hatColor?: string
}

export interface PostCreator {
  _id: string
  name?: string | null
  avatar?: string | AvataaarsData | null
  username?: string | null
  contributorBadge?: string | null
}

export interface PostComment {
  _id: string
  created: string
  userId: string
  content?: string | null
  startWordIndex?: number | null
  endWordIndex?: number | null
  postId?: string | null
  url?: string | null
  reaction?: string | null
  user?: PostCreator | null
}

export interface PostVote {
  _id: string
  startWordIndex?: number | null
  endWordIndex?: number | null
  created?: string | null
  type?: string | null
  tags?: string[] | null
  content?: string | null
  user?: PostCreator | null
}

export interface PostQuote {
  _id: string
  startWordIndex?: number | null
  endWordIndex?: number | null
  created?: string | null
  quote?: string | null
  user?: PostCreator | null
}

export interface PostMessageRoom {
  _id: string
  users?: string[] | null
  postId?: string | null
  messageType?: string | null
  created?: string | null
}

export interface Post {
  _id: string
  userId: string
  created: string
  tagId?: string | null
  title?: string | null
  text?: string | null
  url?: string | null
  citationUrl?: string | null
  attribution?: string | null
  upvotes?: number | null
  downvotes?: number | null
  approvedBy?: string[] | null
  rejectedBy?: string[] | null
  /** Moderators and admins see every reporter; anyone else only themselves (#748). */
  reportedBy?: string[] | null
  /** How many members reported the post. */
  reportCount?: number | null
  bookmarkedBy?: string[] | null
  enable_voting?: boolean | null
  creator?: PostCreator | null
  comments?: PostComment[] | null
  /** Everything in the discussion: comments, plain comments, votes and quotes */
  discussionCount?: number | null
  votes?: PostVote[] | null
  quotes?: PostQuote[] | null
  messageRoom?: PostMessageRoom | null
}

export interface PostQueryData {
  post: Post
}

/** Props of the post page's content. */
export interface PostPageContentProps {
  /** The post as the server fetched it (#87); the page loads it in the browser when absent. */
  initialPost?: PostQueryData
}

/**
 * Post component props
 */
export interface PostProps {
  post: Post
  user: {
    _id?: string
    admin?: boolean
    _followingId?: string[]
  }
  postHeight?: number
  postActions?: unknown[]
  refetchPost?: () => void
  /** Opens the mobile split-screen discussion (comment-count action). */
  onOpenDiscussion?: () => void
  /** Re-selects a linked comment after tapping its Quote highlight. */
  onActivateLinkedComment?: (actionId: string) => void
}

/**
 * PostCard component props
 */
export interface PostCardProps {
  _id: string
  text: string | null | undefined
  title: string | null | undefined
  url: string | null | undefined
  citationUrl?: string | null
  attribution?: string | null
  bookmarkedBy?: string[]
  approvedBy?: string[]
  rejectedBy?: string[]
  created: string
  creator?: {
    name?: string | null
    username?: string | null
    avatar?: string | AvataaarsData | null
    _id?: string | null
  }
  activityType?: string
  limitText?: boolean
  votes?: PostVote[]
  comments?: PostComment[]
  quotes?: PostQuote[]
  messageRoom?: PostMessageRoom
  tagId?: string | null
  searchKey?: string
  /** Directory cards center metadata and hide bookmark/share (#454). Body preview still shows (#474). */
  compact?: boolean
  /** Stored vote totals; the card counts `votes` when they are missing. */
  upvotes?: number | null
  downvotes?: number | null
  /** The list already shows a day heading, so the card shows only the time. */
  timeOnly?: boolean
}

/**
 * PostController component props
 */
export interface PostControllerProps {
  postId?: string
  onOpenDiscussion?: () => void
  onActivateLinkedComment?: (actionId: string) => void
}

/**
 * Posts list data structure from GraphQL
 */
export interface PostsListData {
  posts: {
    entities: Post[]
    pagination: {
      total_count: number
      limit: number
      offset: number
    }
  }
}

/**
 * LoadPostsList component props
 */
export interface LoadPostsListProps {
  data?: PostsListData
  onLoadMore: () => void
  loading?: boolean
}

/**
 * PostList component props
 */
export interface PostListProps {
  data?: PostsListData
  loading: boolean
  limit: number
  fetchMore: (options: {
    variables: Record<string, unknown>
    updateQuery: (
      prev: PostsListData,
      result: { fetchMoreResult?: PostsListData }
    ) => PostsListData
  }) => Promise<unknown>
  variables: Record<string, unknown>
  cols?: number
}

/**
 * Paginated posts list data structure from GraphQL
 */
export interface PaginatedPostsListData {
  posts: {
    entities: Post[]
    pagination: {
      total_count: number
      limit: number
      offset: number
    }
  }
}

/**
 * PaginatedPostsList component props
 */
export interface PaginatedPostsListProps {
  // Pagination props
  defaultPageSize?: number
  pageParam?: string
  pageSizeParam?: string
  
  // Filter props
  searchKey?: string
  startDateRange?: string
  endDateRange?: string
  friendsOnly?: boolean
  interactions?: boolean
  userId?: string
  sortOrder?: string
  tagId?: string
  approved?: number
  
  // Component props
  cols?: number
  showPageInfo?: boolean
  showFirstLast?: boolean
  maxVisiblePages?: number
  
  // Callbacks
  onPageChange?: (page: number) => void
  onPageSizeChange?: (size: number) => void
  onRefresh?: () => void
  onTotalCountChange?: (count: number) => void
  
  // Load more mode (infinite scroll alternative)
  loadMoreMode?: boolean

  /** Empty-state text when no filters are applied, e.g. on a profile. */
  emptyTitle?: string
  emptyMessage?: string

  // Styling
  className?: string
  contentClassName?: string
  paginationClassName?: string
  /** Directory card chrome: centered metadata, no bookmark/share. Body preview still shows. */
  compact?: boolean
  /** Newest-first feeds: "Today", "Yesterday"… headings between the posts. */
  groupByDay?: boolean
}

