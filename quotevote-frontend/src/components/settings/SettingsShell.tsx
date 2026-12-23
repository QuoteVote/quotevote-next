'use client'

/**
 * The settings frame shared by Settings, Edit profile and Avatar: a menu column fixed to
 * the left of the page and the chosen page beside it, so the menu stays put while moving
 * between them. On phones the menu becomes a scrolling row of tabs above the page.
 */

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { DisplayAvatar } from '@/components/DisplayAvatar'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store/useAppStore'
import type { SettingsShellProps, SettingsShellSection } from '@/types/settings'

interface MenuItem {
  key: SettingsShellSection
  label: string
  description: string
  href: (username: string) => string
  icon: ReactNode
}

const svg = (d: ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    {d}
  </svg>
)

const GROUPS: { title: string; items: MenuItem[] }[] = [
  {
    title: 'Account',
    items: [
      {
        key: 'account',
        label: 'Account',
        description: 'Email and password',
        href: () => '/settings#account',
        icon: svg(<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>),
      },
      {
        key: 'appearance',
        label: 'Appearance',
        description: 'Theme and style',
        href: () => '/settings#appearance',
        icon: svg(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>),
      },
    ],
  },
  {
    title: 'Profile',
    items: [
      {
        key: 'edit-profile',
        label: 'Edit profile',
        description: 'Name, photo, About and banner',
        href: (u) => (u ? `/profile/${u}/edit` : '/profile'),
        icon: svg(<path d="M4 20h4L19 9l-4-4L4 16z" />),
      },
      {
        key: 'avatar',
        label: 'Avatar',
        description: 'Customize your avatar',
        href: (u) => (u ? `/profile/${u}/avatar` : '/profile'),
        icon: svg(<><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01" /></>),
      },
    ],
  },
]

export default function SettingsShell({ active, children, hideMenuOnPhone, onSectionSelect }: SettingsShellProps): ReactNode {
  const userData = useAppStore((state) => state.user.data)
  const username = typeof userData?.username === 'string' ? userData.username : ''
  const displayName = (typeof userData?.name === 'string' && userData.name) || username

  const onSettingsPage = active === 'account' || active === 'appearance'

  return (
    <div className="qv-auth qv-pub qv-settings-shell min-h-[calc(100dvh-var(--app-header-h))] bg-[var(--inv-ground)]! font-redesign">
      <div className="grid w-full grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
        <aside
          aria-label="Settings menu"
          className={cn(
            'min-w-0 lg:sticky lg:top-[var(--app-header-h)] lg:flex lg:h-[calc(100dvh-var(--app-header-h))] lg:flex-col lg:self-start lg:overflow-y-auto lg:border-r lg:border-[var(--inv-panel-line)] lg:bg-[var(--auth-surface)] lg:px-5 lg:pt-6 lg:pb-6 xl:pl-8',
            '[.neo-brutalism_&]:lg:border-r-2 [.neo-brutalism_&]:lg:border-[var(--auth-line)]',
            'max-lg:border-b max-lg:border-[var(--inv-panel-line)] max-lg:bg-[var(--auth-surface)]',
            hideMenuOnPhone && 'max-lg:hidden'
          )}
        >
          <p className="qv-auth-eyebrow m-0 px-2.5 max-lg:hidden">Settings</p>

          {username && (
            <Link
              href={`/profile/${username}`}
              data-testid="settings-menu-profile"
              className="group mt-3 mb-1 flex items-center gap-3 rounded-[14px] px-2 py-2.5 text-[var(--auth-ink)] no-underline hover:bg-[var(--inv-track)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--auth-focus-line)] max-lg:hidden [.neo-brutalism_&]:rounded-[4px]"
            >
              <DisplayAvatar avatar={userData?.avatar as string | Record<string, unknown> | undefined} username={displayName} size={44} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-extrabold">{displayName}</span>
                <span className="qv-auth-hint block truncate font-semibold">View profile</span>
              </span>
              <ChevronRight className="size-4 text-[var(--auth-muted)]" aria-hidden="true" />
            </Link>
          )}

          <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto px-3 py-2.5 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:p-0">
            {GROUPS.map((group) => (
              <div key={group.title} className="contents lg:block">
                <p className="qv-auth-eyebrow mt-5 mb-1.5! px-2 max-lg:hidden">{group.title}</p>
                {group.items.map((item) => {
                  const current = item.key === active
                  const samePage = onSettingsPage && (item.key === 'account' || item.key === 'appearance')
                  const className = cn('qv-settings-menu-item', current && 'is-current')
                  const body = (
                    <>
                      <span className="qv-settings-menu-icon">{item.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-extrabold">{item.label}</span>
                        <span className="qv-auth-hint block truncate text-[12.5px]! font-semibold max-lg:hidden">{item.description}</span>
                      </span>
                    </>
                  )
                  return samePage ? (
                    <a
                      key={item.key}
                      href={`#${item.key}`}
                      className={className}
                      aria-current={current ? 'location' : undefined}
                      onClick={() => onSectionSelect?.(item.key)}
                    >
                      {body}
                    </a>
                  ) : (
                    <Link key={item.key} href={item.href(username)} className={className} aria-current={current ? 'page' : undefined}>
                      {body}
                    </Link>
                  )
                })}
              </div>
            ))}
          </nav>

          <div className="mt-auto pt-6 max-lg:hidden">
            <div className="mb-3 h-px bg-[var(--inv-panel-line)]" />
            <Link href="/logout" className="qv-settings-menu-item is-danger">
              <span className="qv-settings-menu-icon">{svg(<path d="M15 4h4v16h-4M10 17l5-5-5-5M15 12H3" />)}</span>
              <span className="text-[14.5px] font-extrabold">Sign out</span>
            </Link>
          </div>
        </aside>

        <div className={cn('min-w-0 px-4 pt-6 pb-16 lg:px-10 lg:pt-8 xl:px-14', hideMenuOnPhone && 'max-lg:pt-0 max-lg:pb-0')}><div className="mx-auto w-full max-w-[920px] lg:mx-0">{children}</div></div>
      </div>
    </div>
  )
}
