'use client'

import { useEffect } from 'react'
import { useQuery } from '@apollo/client/react'
import { GET_USER } from '@/graphql/queries'
import { useAppStore } from '@/store/useAppStore'
import type { StaffRoleFlags } from '@/types/staffRoles'

type SyncedUserFields = StaffRoleFlags & {
  avatar?: string | Record<string, unknown> | null
  name?: string | null
  email?: string | null
  contributorBadge?: boolean | null
}

/** Role flags kept in the store, so staff links follow a role change without signing out. */
const ROLE_FLAGS = ['admin', 'isModerator', 'isInviteApprover'] as const

/**
 * Keeps the persisted Zustand user (used by nav / account menu avatars) in sync
 * with the latest profile from GraphQL. Login historically omitted `avatar`, so
 * without this sync the nav shows a seeded default while the profile page is correct.
 *
 * It also keeps the staff role flags (#616) current, so a member given or losing a role
 * sees the right staff links without signing out again.
 *
 * Presence is not synced here: the deployed API's `User` type has no `presence`
 * field. It is exposed separately via `getPresence(userId)`.
 */
export function useSyncCurrentUserProfile(): void {
  const username = useAppStore((state) =>
    typeof state.user.data.username === 'string' ? state.user.data.username : undefined
  )
  const setUserData = useAppStore((state) => state.setUserData)

  const { data } = useQuery<{ user: SyncedUserFields | null }>(GET_USER, {
    variables: { username: username ?? '' },
    skip: !username,
    fetchPolicy: 'cache-and-network',
  })

  useEffect(() => {
    const fetched = data?.user
    if (!fetched || !username) return

    const current = useAppStore.getState().user.data
    const nextAvatar = fetched.avatar ?? undefined
    const avatarChanged =
      JSON.stringify(current.avatar ?? null) !== JSON.stringify(nextAvatar ?? null)
    const nameChanged =
      typeof fetched.name === 'string' && fetched.name.length > 0 && fetched.name !== current.name
    const emailChanged =
      typeof fetched.email === 'string' &&
      fetched.email.length > 0 &&
      fetched.email !== current.email
    const badgeChanged =
      typeof fetched.contributorBadge === 'boolean' &&
      fetched.contributorBadge !== current.contributorBadge

    // Only a true or false from the API counts; null means the field is hidden, not "no role".
    const roleChanges: Partial<Record<(typeof ROLE_FLAGS)[number], boolean>> = {}
    for (const flag of ROLE_FLAGS) {
      const value = fetched[flag]
      if (typeof value === 'boolean' && value !== (current[flag] === true)) roleChanges[flag] = value
    }
    const rolesChanged = Object.keys(roleChanges).length > 0

    if (avatarChanged || nameChanged || emailChanged || badgeChanged || rolesChanged) {
      setUserData({
        ...current,
        ...roleChanges,
        ...(avatarChanged ? { avatar: nextAvatar ?? undefined } : {}),
        ...(nameChanged && typeof fetched.name === 'string' ? { name: fetched.name } : {}),
        ...(emailChanged && typeof fetched.email === 'string' ? { email: fetched.email } : {}),
        ...(badgeChanged && typeof fetched.contributorBadge === 'boolean'
          ? { contributorBadge: fetched.contributorBadge }
          : {}),
      })
    }
  }, [data?.user, username, setUserData])
}
