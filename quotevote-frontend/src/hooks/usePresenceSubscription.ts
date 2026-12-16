'use client'

import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useSubscription } from '@apollo/client/react'
import { PRESENCE_SUBSCRIPTION } from '@/graphql/subscriptions'
import type { PresenceSubscriptionResult } from '@/types/hooks'

/**
 * Custom hook to subscribe to presence updates
 * Automatically updates Zustand store when presence changes
 * 
 * When userId is null, subscribes to all users' presence updates (matches old client behavior)
 */
export const usePresenceSubscription = (): void => {
    const user = useAppStore((state) => state.user)
    const viewerId = user.data?._id || user.data?.id
    const setUserStatus = useAppStore((state) => state.setUserStatus)
    const updatePresence = useAppStore((state) => state.updatePresence)

    // Subscribe to all presence updates (userId: null means all users)
    // Only skip if user is not logged in
    const { data, error } = useSubscription<PresenceSubscriptionResult>(PRESENCE_SUBSCRIPTION, {
        variables: { userId: null },
        skip: !viewerId,
    })

    useEffect(() => {
        if (error) {
            // Log error in development mode only
            if (process.env.NODE_ENV === 'development') {
                console.error('[Presence Subscription] Error:', error)
            }
        }

        if (data?.presence) {
            const { userId, status, statusMessage, lastSeen } = data.presence
            if (userId === viewerId) {
                setUserStatus(status && status !== 'offline' ? status : 'invisible', statusMessage || '')
                return
            }
            updatePresence(userId, {
                status: status || 'offline',
                statusMessage: statusMessage || '',
                lastSeen: lastSeen ? new Date(lastSeen).getTime() : Date.now(),
            })
        }
    }, [data, error, updatePresence, viewerId, setUserStatus])
}

export default usePresenceSubscription
