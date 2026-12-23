/**
 * TypeScript interfaces for Settings component
 */
/**
 * TypeScript interfaces for Settings component
 */
/**
 * TypeScript interfaces for Settings component
 */

export interface SettingsFormValues {
  name: string
  username: string
  email: string
  password?: string
  bio?: string
}

export interface SettingsContentProps {
  setOpen?: (open: boolean) => void
}

export interface SettingsMenuProps {
  fontSize?: 'small' | 'medium' | 'large' | 'inherit'
}

export interface UserAvatar {
  url?: string
  src?: string
  [key: string]: unknown
}

export interface SettingsUserData {
  id?: string
  _id?: string
  username?: string
  email?: string
  name?: string
  bio?: string
  avatar?: UserAvatar | string | Record<string, unknown>
  admin?: boolean
  _followingId?: string[]
  themePreference?: 'light' | 'dark'
  [key: string]: unknown
}

/** Change Password in Settings (#536 follow-up on PR #595) */
export interface ChangePasswordDialogProps {
  userId: string
  username: string
}

/** Settings page redesign: a section's title bar. */
export interface SettingsSectionHeaderProps {
  id: string
  title: string
  description: string
}

/** Settings page redesign: one setting, its description and its control. */
export interface SettingsRowProps {
  title: string
  description: string
  children: React.ReactNode
  /** Put the control under the description instead of beside it. */
  stacked?: boolean
  /** The last row of a section has no divider under it. */
  last?: boolean
}

/** Settings page redesign: a radio option shown as a card with a preview. */
export interface SettingsChoiceCardProps {
  name: string
  value: string
  label: string
  checked: boolean
  onSelect: () => void
  children: React.ReactNode
}

export interface SettingsThemePreviewProps {
  dark: boolean
}

export interface SettingsStylePreviewProps {
  brutal: boolean
}

export type SettingsShellSection = 'account' | 'appearance' | 'edit-profile' | 'avatar'

export interface SettingsShellProps {
  /** The page or section shown on the right, highlighted in the menu. */
  active: SettingsShellSection
  children: React.ReactNode
  /** Hide the menu on phones, for pages with their own full-screen header (the avatar editor). */
  hideMenuOnPhone?: boolean
  /** Called when a same-page section link (Account or Appearance) is picked. */
  onSectionSelect?: (section: SettingsShellSection) => void
}
