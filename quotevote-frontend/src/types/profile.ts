/**
 * TypeScript type definitions for Profile components
 * All profile-related types are defined here
 */

export type BadgeType =
  | 'contributor'
  | 'verified'
  | 'moderator'
  | 'topContributor'
  | 'earlyAdopter';

export interface ProfileBadgeProps {
  type: BadgeType;
  customIcon?: string;
  customLabel?: string;
  customDescription?: string;
}

export interface ProfileBadgeContainerProps {
  children: React.ReactNode;
}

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
  overallScore: number;
  inviteNetworkScore: number;
  conductScore: number;
  activityScore: number;
  metrics: ReputationMetrics;
  lastCalculated: string;
}

export interface User {
  _id: string;
  name?: string;
  username: string;
  email?: string;
  bio?: string;
  avatar?: string | {
    url?: string;
    [key: string]: unknown;
  };
  contributorBadge?: boolean;
  _followingId?: string[];
  _followersId?: string[];
  upvotes?: number;
  downvotes?: number;
  reputation?: Reputation;
  [key: string]: unknown;
}

export interface ProfileUser extends User {
  _id: string;
  username: string;
  bio?: string;
  _followingId?: string[];
  _followersId?: string[];
  avatar?: string | {
    url?: string;
    [key: string]: unknown;
  };
  contributorBadge?: boolean;
  reputation?: Reputation;
}

export interface ReputationDisplayProps {
  reputation?: Reputation;
  onRefresh?: () => void;
  loading?: boolean;
}

export interface ProfileAvatarProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | number;
  className?: string;
}

export interface FollowInfoProps {
  filter: 'followers' | 'following';
}

export interface NoFollowersProps {
  filter: 'followers' | 'following';
}

/**
 * Result of the `reportBot` mutation. It is a JSON scalar on the wire, so the shape is not
 * enforced by the schema. `ALREADY_REPORTED` is a normal outcome, not an error.
 */
export interface ReportBotResult {
  code: 'SUCCESS' | 'ALREADY_REPORTED' | (string & {});
  message?: string;
}

export interface ReportUserDialogProps {
  open: boolean;
  onClose: () => void;
  reportedUser: {
    _id: string;
    username?: string;
    name?: string;
  };
}

export interface SendInviteDialogProps {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

/** Props for the sign-in message that replaces profile activity for guests (#606). */
export interface ProfileActivitySignInProps {
  /** The profile owner's name, or username when there's no name. */
  displayName: string;
}

export interface ProfileViewProps {
  handleActivityEvent?: (event: unknown, newActivityEvent: string[]) => void;
  handleSelectAll?: (event: unknown, newSelectAll: string[]) => void;
  selectAll?: string | string[];
  filterState?: {
    filter?: {
      visibility?: boolean;
      value?: string | string[];
    };
    date?: {
      visibility?: boolean;
      value?: string;
    };
    search?: {
      visibility?: boolean;
      value?: string;
    };
  };
  setOffset?: (offset: number) => void;
  profileUser?: ProfileUser;
  limit?: number;
  offset?: number;
  selectedEvent?: string[];
  loading?: boolean;
  errorMessage?: string;
}

export interface ProfileControllerProps {
  username?: string;
}

/**
 * Profile banner background customization
 */
export type ProfileBackgroundPattern =
  | 'none'
  | 'zigzag'
  | 'dots'
  | 'stripes'
  | 'grid';

export interface ProfileBackgroundPatternOption {
  value: ProfileBackgroundPattern;
  label: string;
}

export interface ProfileBackground {
  color: string;
  pattern: ProfileBackgroundPattern;
  setColor: (color: string) => void;
  setPattern: (pattern: ProfileBackgroundPattern) => void;
  /** True after localStorage values have been read on the client. */
  hydrated: boolean;
}

export interface ProfileBackgroundPickerProps {
  color: string;
  pattern: ProfileBackgroundPattern;
  onColorChange: (color: string) => void;
  onPatternChange: (pattern: ProfileBackgroundPattern) => void;
}

export interface ProfileActivityCardProps {
  /** UPVOTED, DOWNVOTED, POSTED, COMMENTED, QUOTED or LIKED. */
  type: string;
  post: import('@/types/activity').ActivityPost;
  created: string | number;
  /** The words voted on, quoted or commented on, or the comment itself. */
  passage: string;
  commentText?: string;
  href: string;
}

export interface ProfileBannerProps {
  message?: string;
  /** Your own banner uses your saved colour and pattern; others get the default. */
  own: boolean;
}

export interface FollowInfoEntryData {
  id: string;
  username: string;
  name?: string | null;
  avatar?: string | { url?: string; [key: string]: unknown } | null;
  numFollowers: number;
  numFollowing: number;
}

export interface FollowRowProps {
  entry: FollowInfoEntryData;
  isFollowing: boolean;
  isSelf: boolean;
}

export interface PresenceDotProps {
  status?: string;
  size?: number;
}

export interface ProfileMiniCardProps {
  user: ProfileUser;
}

export interface YourActivityProps {
  username: string;
}
