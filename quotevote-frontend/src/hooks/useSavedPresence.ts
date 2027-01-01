import { useEffect } from 'react';
import { GET_PRESENCE } from '@/graphql/queries';
import { getApolloClient } from '@/lib/apollo';
import { STATUS_MESSAGE_LIMIT } from '@/lib/constants/presence';
import { useAppStore } from '@/store';

type PresenceResult = {
  getPresence: {
    userId: string;
    status: string;
    statusMessage?: string | null;
    lastSeen?: string | null;
  } | null;
};

/** Subscriptions only deliver changes. Load the saved choice on first visit too. */
export function useSavedPresence(userId: string | undefined, own: boolean) {
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const initial = useAppStore.getState().chat;
    void getApolloClient().query<PresenceResult>({
      query: GET_PRESENCE,
      variables: { userId },
      fetchPolicy: 'no-cache',
    }).then(({ data }) => {
      if (cancelled) return;
      const { chat, setUserStatus, updatePresence } = useAppStore.getState();
      const saved = data?.getPresence;
      const status = saved?.status || 'offline';
      const message = saved?.statusMessage?.slice(0, STATUS_MESSAGE_LIMIT) || '';
      // A save or subscription received during the request wins.
      if (own) {
        if (initial.userStatus !== chat.userStatus || initial.userStatusMessage !== chat.userStatusMessage) return;
        setUserStatus(status === 'offline' ? 'invisible' : status, message);
      } else if (initial.presenceMap[userId] === chat.presenceMap[userId]) {
        updatePresence(userId, {
          status,
          statusMessage: message,
          lastSeen: saved?.lastSeen ? Date.parse(saved.lastSeen) : 0,
        });
      }
    }).catch(() => {
      // Keep the private default if presence is unavailable.
    });
    return () => { cancelled = true; };
  }, [userId, own]);
}
