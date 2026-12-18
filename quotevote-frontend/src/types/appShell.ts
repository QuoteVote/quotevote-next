import type { ReactElement } from "react";

export type ShellAvatar = string | Record<string, unknown> | undefined;

export interface ShellUser {
  username: string;
  avatar: ShellAvatar;
  avatarSeed: string | undefined;
  isAdmin: boolean;
}

export interface ShellCounts {
  unreadMessages: number;
  unreadNotifications: number;
}

export interface ShellPanels {
  chatOpen: boolean;
  notificationsOpen: boolean;
  onToggleChat: () => void;
  onToggleNotifications: () => void;
}

export interface AppHeaderProps {
  user: ShellUser | null;
  counts: ShellCounts;
  panels: ShellPanels;
  onCreate: () => void;
  onSignIn: () => void;
  onLogout: () => void;
}

export interface MobileTopBarProps {
  isPostDetail: boolean;
  loggedIn: boolean;
  onBack: () => void;
  onShare: () => void;
  onSearch: () => void;
  onOpenMenu: () => void;
}

export interface MobileTabBarProps {
  user: ShellUser | null;
  counts: ShellCounts;
  panels: ShellPanels;
  homeActive: boolean;
  profileActive: boolean;
  createActive: boolean;
  hidden: boolean;
  onHome: () => void;
  onCreate: () => void;
  onSignIn: () => void;
}

export interface CountBadgeProps {
  count: number;
  className?: string;
}

export interface WordmarkProps {
  className?: string;
}

/** A shell panel whose code loads on first open (#87); see `lazyPanels.tsx`. */
export interface LazyPanel<P> {
  /** Renders the panel's content, or a placeholder of the same shape while it loads. */
  Panel: (props: P) => ReactElement;
  /** Starts loading the code without rendering anything. */
  preload: () => Promise<unknown>;
}

/** What a lazy panel's placeholder is told besides the panel's own props. */
export interface PanelPlaceholderState {
  /** The code couldn't load (offline, or a deploy replaced it): say so instead of loading. */
  failed: boolean;
}
