'use client'

import { useState, useCallback, useEffect, useSyncExternalStore } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useMutation } from '@apollo/client/react'
import { Check, ChevronRight, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { AccessField } from '@/components/Access/AccessField'
import { DisplayAvatar } from '@/components/DisplayAvatar'
import ChangePasswordDialog from '@/components/settings/ChangePasswordDialog'
import SettingsShell from '@/components/settings/SettingsShell'
import { UPDATE_USER } from '@/graphql/mutations'
import { GET_USER } from '@/graphql/queries'
import { replaceGqlError } from '@/lib/utils/replaceGqlError'
import { useAppStore } from '@/store/useAppStore'
import { useTheme } from '@/context/ThemeContext'
import { cn } from '@/lib/utils'
import type {
  SettingsChoiceCardProps,
  SettingsRowProps,
  SettingsSectionHeaderProps,
  SettingsStylePreviewProps,
  SettingsThemePreviewProps,
  SettingsUserData,
} from '@/types/settings'
import type { UpdateUserResponse } from '@/types/test'

const noopSubscribe = () => () => {}

/**
 * Settings (#536): account and app preferences only. Photo, name, username,
 * About and banner are edited from the profile (Edit profile). Sign out lives
 * in the account menu. The password is changed from Account, in its own dialog.
 * The email is shown but can't be changed for now (the API refuses it too).
 * Delete account is shown but turned off until account deletion is built (#576).
 */
export default function SettingsPageClient() {
  const userData = useAppStore((state) => state.user.data) as SettingsUserData | undefined
  const setUserData = useAppStore((state) => state.setUserData)
  const { setTheme, isDarkMode, neoBrutalism, toggleNeoBrutalism } = useTheme()

  const username = userData?.username ?? ''
  const email = userData?.email ?? ''
  const userId = userData?.id ?? userData?._id ?? ''

  const [localDarkMode, setLocalDarkMode] = useState(isDarkMode)
  const [originalDarkMode, setOriginalDarkMode] = useState(isDarkMode)
  const [localBrutalism, setLocalBrutalism] = useState(neoBrutalism)
  // The theme comes from localStorage, which the server can't read, so the
  // switches, icon and labels show the saved theme only after hydration.
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false)
  const darkShown = hydrated && localDarkMode
  const brutalismShown = hydrated && localBrutalism

  const [updateUser, { loading }] = useMutation<UpdateUserResponse>(UPDATE_USER)

  useEffect(() => {
    setLocalDarkMode(isDarkMode)
  }, [isDarkMode])

  const handleThemeToggle = useCallback(
    (checked: boolean) => {
      setTheme(checked ? 'dark' : 'light')
      setLocalDarkMode(checked)
    },
    [setTheme]
  )

  const handleBrutalismToggle = useCallback(() => {
    const next = toggleNeoBrutalism()
    setLocalBrutalism(next)
  }, [toggleNeoBrutalism])

  const themeDirty = localDarkMode !== originalDarkMode
  const isFormDirty = themeDirty

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isFormDirty) return
    try {
      const result = await updateUser({
        variables: { user: { _id: userId, themePreference: localDarkMode ? 'dark' : 'light' } },
        refetchQueries: [{ query: GET_USER, variables: { username } }],
        awaitRefetchQueries: true,
      })
      const updated = result.data?.updateUser
      if (updated) {
        setUserData({
          ...userData,
          ...updated,
          // updateUser answers with the public view, which has no email; keep ours.
          email: userData?.email,
          avatar: userData?.avatar as string | undefined,
          themePreference: localDarkMode ? 'dark' : 'light',
        })
        setOriginalDarkMode(localDarkMode)
        toast.success('Settings saved')
      }
    } catch (err) {
      toast.error(replaceGqlError(err instanceof Error ? err.message : 'Failed to save settings'))
    }
  }

  const handleDiscard = () => {
    if (themeDirty) handleThemeToggle(originalDarkMode)
  }

  const [section, setSection] = useState<'account' | 'appearance'>('account')

  // Highlight the section in view as the member scrolls.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting)
        if (visible.length === 0) return
        const top = visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        setSection(top.target.id === 'appearance' ? 'appearance' : 'account')
      },
      { rootMargin: '-30% 0px -55% 0px' }
    )
    for (const id of ['account', 'appearance']) {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    }
    return () => observer.disconnect()
  }, [])

  const displayName = (typeof userData?.name === 'string' && userData.name) || username
  const panel =
    'rounded-[16px] border border-[var(--inv-panel-line)] bg-[var(--auth-surface)] shadow-[var(--inv-panel-shadow)] [.neo-brutalism_&]:rounded-[4px] [.neo-brutalism_&]:border-2 [.neo-brutalism_&]:border-[var(--auth-line)] [.neo-brutalism_&]:shadow-[5px_5px_0_var(--auth-line)]'
  return (
    <SettingsShell active={section} onSectionSelect={(key) => setSection(key === 'appearance' ? 'appearance' : 'account')}>
        <main className="flex min-w-0 flex-col gap-6 lg:max-w-[820px]">
          <header>
            <h1 className="qv-auth-display m-0 text-[30px]! lg:text-[34px]!">Settings</h1>
            <p className="qv-auth-muted mt-1 mb-0 font-semibold">Manage your account and how Quote.Vote looks for you.</p>
          </header>

          <Link
            href={username ? `/profile/${username}/edit` : '/profile'}
            data-testid="settings-edit-profile-link"
            className={cn(panel, 'lg:hidden group flex items-center gap-4 px-5 py-4 text-[var(--auth-ink)] no-underline transition-colors hover:border-[var(--auth-line-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--auth-focus-line)]')}
          >
            <DisplayAvatar avatar={userData?.avatar as string | Record<string, unknown> | undefined} username={displayName} size={52} />
            <div className="min-w-0 flex-1">
              <p className="m-0 truncate text-[16px] font-extrabold">{displayName}</p>
              <p className="qv-auth-hint m-0 truncate font-semibold">@{username}</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--inv-panel-line)] px-3.5 py-1.5 text-[13.5px] font-bold text-[var(--auth-ink-2)] group-hover:border-[var(--auth-line-hover)] max-sm:hidden [.neo-brutalism_&]:rounded-[4px] [.neo-brutalism_&]:border-2 [.neo-brutalism_&]:border-[var(--auth-line)]">
              Edit profile
              <ChevronRight className="size-4" aria-hidden="true" />
            </span>
            <ChevronRight className="size-5 text-[var(--auth-muted)] sm:hidden" aria-hidden="true" />
          </Link>

          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
            <section id="account" aria-labelledby="settings-account-heading" className={cn(panel, 'scroll-mt-28')}>
              <SettingsSectionHeader id="settings-account-heading" title="Account" description="How you sign in to Quote.Vote." />
              <SettingsRow title="Email" description="Used to sign in and for account emails. It isn't shown on your profile.">
                <div className="[&_.qv-auth-label]:sr-only">
                  <AccessField
                    id="settings-email"
                    type="email"
                    label="Email"
                    value={email}
                    locked
                    disabled
                    hint="Email changes aren't available right now."
                  />
                </div>
              </SettingsRow>
              <SettingsRow title="Password" description="Change the password you sign in with.">
                <div className="flex sm:justify-end">
                  <ChangePasswordDialog userId={userId} username={username} />
                </div>
              </SettingsRow>
              <SettingsRow
                title="Delete account"
                description="Permanently close your account and remove your personal data."
                last
              >
                <div className="flex flex-col items-start gap-1.5 sm:items-end">
                  {/* Off until account deletion is built (#576); nothing is sent. */}
                  <button
                    type="button"
                    disabled
                    aria-describedby="settings-delete-account-hint"
                    data-testid="settings-delete-account"
                    className="qv-auth-btn inline-flex items-center gap-2 border-[#d92d20]! px-4! text-[#b42318]! disabled:cursor-not-allowed disabled:opacity-60 dark:text-[#ff8a80]!"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Delete account
                  </button>
                  <p id="settings-delete-account-hint" className="qv-auth-hint m-0 font-semibold">
                    Account deletion isn&apos;t available yet.
                  </p>
                </div>
              </SettingsRow>
            </section>

            <section id="appearance" aria-labelledby="settings-appearance-heading" className={cn(panel, 'scroll-mt-28')}>
              <SettingsSectionHeader id="settings-appearance-heading" title="Appearance" description="Changes show right away on this device." />
              <SettingsRow title="Theme" description="Light or dark. Saved to your account." stacked>
                <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-3">
                  <SettingsChoiceCard name="theme" value="light" label="Light" checked={hydrated && !localDarkMode} onSelect={() => handleThemeToggle(false)}>
                    <ThemePreview dark={false} />
                  </SettingsChoiceCard>
                  <SettingsChoiceCard name="theme" value="dark" label="Dark" checked={darkShown} onSelect={() => handleThemeToggle(true)}>
                    <ThemePreview dark />
                  </SettingsChoiceCard>
                </div>
              </SettingsRow>
              <SettingsRow title="Style" description="Neo-Brutalism adds bold borders, hard shadows and chunky type. Kept on this device." stacked last>
                <div role="radiogroup" aria-label="Style" className="grid grid-cols-2 gap-3">
                  <SettingsChoiceCard
                    name="style"
                    value="standard"
                    label="Standard"
                    checked={hydrated && !localBrutalism}
                    onSelect={() => localBrutalism && handleBrutalismToggle()}
                  >
                    <StylePreview brutal={false} />
                  </SettingsChoiceCard>
                  <SettingsChoiceCard
                    name="style"
                    value="neo-brutalism"
                    label="Neo-Brutalism"
                    checked={brutalismShown}
                    onSelect={() => !localBrutalism && handleBrutalismToggle()}
                  >
                    <StylePreview brutal />
                  </SettingsChoiceCard>
                </div>
              </SettingsRow>
            </section>

            <div
              className={cn(
                panel,
                'flex flex-wrap items-center justify-between gap-3 px-5 py-3.5',
                // Stays in view only while there's something to save.
                isFormDirty && 'sticky bottom-4 z-10 max-md:bottom-[calc(var(--app-tabbar-h)+12px)]'
              )}
            >
              <p className="m-0 text-[14px] font-bold text-[var(--auth-ink-2)]" role="status">
                {isFormDirty ? 'You have unsaved changes' : 'All changes saved'}
              </p>
              <div className="flex items-center gap-2">
                {isFormDirty && (
                  <button type="button" onClick={handleDiscard} disabled={loading} className="qv-auth-btn px-4!">
                    Discard
                  </button>
                )}
                <button type="submit" disabled={!isFormDirty || loading} className="qv-auth-btn qv-auth-btn-primary px-[22px]!">
                  {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                  Save changes
                </button>
              </div>
            </div>
          </form>
        </main>
    </SettingsShell>
  )
}

function SettingsSectionHeader({ id, title, description }: SettingsSectionHeaderProps) {
  return (
    <div className="border-b border-[var(--inv-row-line)] px-5 py-4 sm:px-6">
      <h2 id={id} className="qv-auth-display m-0 text-[19px]! tracking-[-0.01em]!">
        {title}
      </h2>
      <p className="qv-auth-hint m-0 mt-0.5 font-semibold">{description}</p>
    </div>
  )
}

function SettingsRow({ title, description, children, stacked = false, last = false }: SettingsRowProps) {
  return (
    <div
      className={cn(
        'grid gap-3 px-5 py-5 sm:px-6',
        !stacked && 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] sm:items-start sm:gap-8',
        !last && 'border-b border-[var(--inv-row-line)]'
      )}
    >
      <div>
        <h3 className="m-0 font-redesign text-[15px]! leading-[1.35]! font-extrabold! tracking-normal! text-[var(--auth-ink)]">{title}</h3>
        <p className="qv-auth-hint m-0 mt-0.5 font-semibold">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function SettingsChoiceCard({ name, value, label, checked, onSelect, children }: SettingsChoiceCardProps) {
  return (
    <label
      className={cn(
        'relative flex cursor-pointer flex-col gap-2.5 rounded-[14px] border bg-[var(--auth-surface)] p-2.5 transition-colors',
        'has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[var(--auth-focus-line)]',
        '[.neo-brutalism_&]:rounded-[4px] [.neo-brutalism_&]:border-2',
        checked
          ? 'border-[#0f7d56] shadow-[0_0_0_1px_#0f7d56] [.neo-brutalism_&]:border-[var(--auth-line)] [.neo-brutalism_&]:shadow-[4px_4px_0_#0f7d56]'
          : 'border-[var(--inv-panel-line)] hover:border-[var(--auth-line-hover)] [.neo-brutalism_&]:border-[var(--auth-line)]'
      )}
    >
      {/* Hidden without sr-only: a focused .sr-only element is shown again (skip links), which shifted the page. */}
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        className="pointer-events-none absolute top-0 left-0 size-px opacity-0"
      />
      {children}
      <span className="flex items-center justify-between px-1 text-[14px] font-bold text-[var(--auth-ink)]">
        {label}
        <span
          aria-hidden="true"
          className={cn(
            'grid size-5 place-items-center rounded-full border',
            checked ? 'border-[#0f7d56] bg-[#0f7d56] text-white' : 'border-[var(--auth-line-hover)]'
          )}
        >
          {checked && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      </span>
    </label>
  )
}

/** A small drawing of the app in light or dark. */
function ThemePreview({ dark }: SettingsThemePreviewProps) {
  const bg = dark ? 'bg-[#0b1322]' : 'bg-[#f4f6fa]'
  const card = dark ? 'bg-[#16213a] border-[#24314d]' : 'bg-white border-[#e2e7ef]'
  const line = dark ? 'bg-[#33415e]' : 'bg-[#d9dfe9]'
  return (
    <div aria-hidden="true" className={cn('flex h-[92px] flex-col gap-1.5 overflow-hidden rounded-[10px] p-2.5', bg)}>
      <div className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full bg-[#0f7d56]" />
        <span className={cn('h-1.5 w-10 rounded-full', line)} />
        <span className={cn('ml-auto h-1.5 w-6 rounded-full', line)} />
      </div>
      <div className={cn('flex flex-1 flex-col gap-1.5 rounded-[7px] border p-2', card)}>
        <span className={cn('h-1.5 w-3/4 rounded-full', line)} />
        <span className={cn('h-1.5 w-1/2 rounded-full', line)} />
        <span className="mt-auto h-2 w-8 rounded-full bg-[#56b3ff]" />
      </div>
    </div>
  )
}

/** A small drawing of a post card in the standard or Neo-Brutalism style. */
function StylePreview({ brutal }: SettingsStylePreviewProps) {
  return (
    <div aria-hidden="true" className={cn('flex h-[92px] items-center justify-center rounded-[10px] p-3', brutal ? 'bg-[#fff7dd]' : 'bg-[#f4f6fa] dark:bg-[#0b1322]')}>
      <div
        className={cn(
          'flex h-full w-full flex-col gap-1.5 p-2',
          brutal
            ? 'rounded-[4px] border-[2.5px] border-[#0f172a] bg-white shadow-[4px_4px_0_#56b3ff]'
            : 'rounded-[8px] border border-[#e2e7ef] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] dark:border-[#24314d] dark:bg-[#16213a]'
        )}
      >
        <span className={cn('h-1.5 w-3/4 rounded-full', brutal ? 'bg-[#0f172a]' : 'bg-[#d9dfe9] dark:bg-[#33415e]')} />
        <span className={cn('h-1.5 w-1/2 rounded-full', brutal ? 'bg-[#0f172a]' : 'bg-[#d9dfe9] dark:bg-[#33415e]')} />
        <span className={cn('mt-auto h-2 w-8', brutal ? 'rounded-[2px] border-2 border-[#0f172a] bg-[#7fe0a8]' : 'rounded-full bg-[#7fe0a8]')} />
      </div>
    </div>
  )
}
