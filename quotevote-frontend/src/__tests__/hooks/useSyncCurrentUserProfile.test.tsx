/**
 * @jest-environment jsdom
 */

import { renderHook, waitFor } from '@testing-library/react'
import { MockedProvider } from '@apollo/client/testing/react'
import type { ReactNode } from 'react'
import { useSyncCurrentUserProfile } from '@/hooks/useSyncCurrentUserProfile'
import { GET_USER } from '@/graphql/queries'
import { useAppStore } from '@/store/useAppStore'
import { resetStore } from '@/__tests__/utils/test-utils'

const qualities = { topType: 'LongHairStraight', hairColor: 'Brown' }

// Mirrors the deployed API's `User` type, which exposes neither `bio` nor
// `presence`. Presence is served separately by `getPresence(userId)`.
function makeGetUserMock(roles: Record<string, boolean | null> = {}) {
  return {
    request: {
      query: GET_USER,
      variables: { username: 'alice' },
    },
    result: {
      data: {
        user: {
          _id: 'user-1',
          name: 'Alice',
          username: 'alice',
          upvotes: 0,
          downvotes: 0,
          _followingId: [],
          _followersId: [],
          avatar: qualities,
          contributorBadge: false,
          reputation: null,
          ...roles,
        },
      },
    },
  }
}

describe('useSyncCurrentUserProfile', () => {
  beforeEach(() => {
    resetStore()
    useAppStore.getState().setUserData({
      _id: 'user-1',
      username: 'alice',
      name: 'Alice',
      // No avatar in store — mirrors login response before avatar was included
    })
  })

  it('copies avatar from GET_USER into the store for nav/account menu', async () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MockedProvider mocks={[makeGetUserMock()]}>{children}</MockedProvider>
    )
    renderHook(() => useSyncCurrentUserProfile(), { wrapper })

    await waitFor(() => {
      expect(useAppStore.getState().user.data.avatar).toEqual(qualities)
    })
  })

  it('leaves chat presence untouched — GET_USER no longer carries it', async () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MockedProvider mocks={[makeGetUserMock()]}>{children}</MockedProvider>
    )
    const before = useAppStore.getState().chat.userStatus
    renderHook(() => useSyncCurrentUserProfile(), { wrapper })

    await waitFor(() => {
      expect(useAppStore.getState().user.data.avatar).toEqual(qualities)
    })
    expect(useAppStore.getState().chat.userStatus).toBe(before)
  })

  describe('staff roles (#616)', () => {
    const syncWith = (roles: Record<string, boolean | null>) => {
      const wrapper = ({ children }: { children: ReactNode }) => (
        <MockedProvider mocks={[makeGetUserMock(roles)]}>{children}</MockedProvider>
      )
      renderHook(() => useSyncCurrentUserProfile(), { wrapper })
    }

    it('picks up a role given after sign-in', async () => {
      syncWith({ admin: false, isModerator: true, isInviteApprover: false })

      await waitFor(() => {
        expect(useAppStore.getState().user.data.isModerator).toBe(true)
      })
      expect(useAppStore.getState().user.data.isInviteApprover).not.toBe(true)
    })

    it('drops a role removed after sign-in, admin included', async () => {
      useAppStore.getState().setUserData({
        ...useAppStore.getState().user.data,
        admin: true,
        isInviteApprover: true,
      })
      syncWith({ admin: false, isModerator: false, isInviteApprover: false })

      await waitFor(() => {
        expect(useAppStore.getState().user.data.admin).toBe(false)
      })
      expect(useAppStore.getState().user.data.isInviteApprover).toBe(false)
    })

    it('keeps the stored roles when the API hides them (null)', async () => {
      useAppStore.getState().setUserData({
        ...useAppStore.getState().user.data,
        isModerator: true,
      })
      syncWith({ admin: null, isModerator: null, isInviteApprover: null })

      // The avatar still syncs, so the response has been applied.
      await waitFor(() => {
        expect(useAppStore.getState().user.data.avatar).toEqual(qualities)
      })
      expect(useAppStore.getState().user.data.isModerator).toBe(true)
    })
  })
})
