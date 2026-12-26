import type { DirectorySort } from "@/types/directory";

/** Props of the home page's content (#87). */
export interface HomeContentProps {
  /** Served to a visitor without a session (the landing route), so rendered on the server. */
  visitor: boolean;
}

/** URL-driven filters of the signed-in home feed. */
export interface HomeFilters {
  q: string;
  from: string;
  to: string;
  sort: DirectorySort;
  following: boolean;
  tagId: string;
}

export interface HomeFilterActions {
  setSort: (sort: DirectorySort) => void;
  setFollowing: (following: boolean) => void;
  setTopic: (tagId: string) => void;
  setDates: (from: string, to: string) => void;
  setSearch: (q: string) => void;
  clearFilters: () => void;
  /** Clears the search too. */
  clearAll: () => void;
}

export type UseHomeFiltersResult = HomeFilters & HomeFilterActions;

/** A quick date range in the left column. */
export interface QuickRange {
  key: "day" | "week" | "month";
  label: string;
  days: number;
}

/** A featured post as the featured band shows it. */
export interface HomeFeaturedPost {
  _id: string;
  title: string;
  text?: string | null;
  tagId?: string | null;
  created?: string | number | null;
  url?: string | null;
  upvotes?: number | null;
  downvotes?: number | null;
  /** Members who approved or rejected the whole post; the cards count these. */
  approvedBy?: string[] | null;
  rejectedBy?: string[] | null;
  comments?: Array<{ _id: string }> | null;
  /** Everything in the discussion: comments, plain comments, votes and quotes. */
  discussionCount?: number | null;
  creator?: {
    name?: string | null;
    username?: string | null;
    avatar?: string | Record<string, unknown> | null;
  } | null;
}

export interface HomeFeaturedData {
  featuredPosts?: { entities?: HomeFeaturedPost[] | null } | null;
}

/** One post with new activity in "Your discussions". */
export interface HomeDiscussion {
  postId: string;
  title: string;
  url: string;
  newCount: number;
  /** Who acted, most recent first, without repeats. */
  actors: Array<{ name: string; username: string; avatar?: string | Record<string, unknown> }>;
  /** What people did on the post: commented, quoted, or both. */
  kinds: Array<"COMMENTED" | "QUOTED">;
}

/** A post card on the signed-in home page. */
export interface HomePostCardProps {
  post: HomeFeaturedPost;
  /** The topic title, without the `#`. */
  topic?: string;
  variant: "featured" | "feed";
}

/** What sits above a feed card: its date (Latest) or its rank (Most popular). */
export type HomeCardMarker = { kind: "date"; value: string } | { kind: "rank"; value: number };

export interface HomePagerProps {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}

/** The home feed's posts for the current filters and page. */
export interface HomePostsResult {
  posts: HomeFeaturedPost[];
  total: number;
  totalPages: number;
  /** How many feed posts come before this page. */
  offset: number;
  /** How many feed posts this page holds. */
  pageSize: number;
  loading: boolean;
  error: boolean;
}

export interface HomeFeedBarProps {
  /** How many posts this page shows, featured ones included. */
  shown: number;
  total: number;
}
