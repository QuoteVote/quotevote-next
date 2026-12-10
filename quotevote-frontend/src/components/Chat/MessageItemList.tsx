import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useApolloClient, useQuery, useSubscription, useMutation } from '@apollo/client/react'
import ScrollableFeed from 'react-scrollable-feed'

import MessageItem from './MessageItem'
import QuoteHeaderMessage from './QuoteHeaderMessage'
import { GET_ROOM_MESSAGES, GET_ROOM_READ_TIMES, GET_POST } from '@/graphql/queries'
import { READ_MESSAGES } from '@/graphql/mutations'
import { NEW_MESSAGE_SUBSCRIPTION } from '@/graphql/subscriptions'
import type { ChatRoom, ChatMessage, ChatParticipant, OlderMessagesState } from '@/types/chat'
import type { PostQueryData } from '@/types/post'
import type { MessageSubscriptionResult } from '@/types/hooks'
import { useAppStore } from '@/store'
import useSocketConnected from '@/hooks/useSocketConnected'
import useOnTabVisible from '@/hooks/useOnTabVisible'
import { useHasMounted } from '@/hooks/useMediaQuery'
import { seenLabel, seenReceipt } from '@/lib/utils/seenReceipt'
import { applyDeletedNote, compareMessages, mergeMessages } from '@/lib/utils/chatHistory'
import { MESSAGE_PAGE_SIZE } from '@/lib/constants/messages'

const EMPTY_OLDER: OlderMessagesState = { roomId: null, messages: [], reachedStart: false }

interface MessageItemListProps {
  room: ChatRoom | null
}

export default function MessageItemList({ room }: MessageItemListProps) {
  const messageRoomId = room?._id ?? null
  const messageType = room?.messageType
  const postDetails = room?.postDetails ?? null
  const postId = postDetails?._id ?? null
  const currentUserId = useAppStore((state) => state.user.data?._id)
  const socketConnected = useSocketConnected()
  // Read times show in the viewer's time zone, so only once the page runs in the browser.
  const hasMounted = useHasMounted()

  const {
    error,
    data,
    refetch,
  } = useQuery<{ messages: ChatMessage[] }>(GET_ROOM_MESSAGES, {
    // Only the newest page; older ones load when the reader scrolls up (#796).
    variables: { messageRoomId, limit: MESSAGE_PAGE_SIZE },
    skip: !messageRoomId,
    // New messages arrive over the subscription. Poll only while it's down (#625).
    pollInterval: messageRoomId && !socketConnected ? 3000 : 0,
    fetchPolicy: 'cache-and-network',
  })

  // Read times come separately, so an API without them (legacy) still loads the conversation.
  const { data: readTimesData, refetch: refetchReadTimes } = useQuery<{
    messages?: Array<Pick<ChatMessage, '_id' | 'readByDetailed'>> | null
  }>(GET_ROOM_READ_TIMES, {
    // "Seen" is about my latest message, so the newest page is enough.
    variables: { messageRoomId, limit: MESSAGE_PAGE_SIZE },
    skip: !messageRoomId || messageType !== 'USER',
    errorPolicy: 'all',
    fetchPolicy: 'cache-and-network',
  })

  const { data: postData } = useQuery<PostQueryData>(GET_POST, {
    variables: { postId },
    skip: !postId || messageType !== 'POST',
  })

  const { data: subscriptionData, error: subscriptionError } = useSubscription<MessageSubscriptionResult>(
    NEW_MESSAGE_SUBSCRIPTION,
    {
      skip: !messageRoomId,
      variables: { messageRoomId: messageRoomId ?? '' },
    }
  )

  // Messages before the newest page (#796), kept per room.
  const client = useApolloClient()
  const [olderState, setOlderState] = useState<OlderMessagesState>(EMPTY_OLDER)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [olderError, setOlderError] = useState(false)
  const older = olderState.roomId === messageRoomId ? olderState : EMPTY_OLDER
  const newestPage = useMemo(() => data?.messages ?? [], [data])

  // A new message pushes the oldest one off the newest page. Keep it, so the reader's
  // view doesn't lose messages above what the page covers.
  const previousPageRef = useRef<{ roomId: string | null; messages: ChatMessage[] }>({
    roomId: null,
    messages: [],
  })
  useEffect(() => {
    const previous = previousPageRef.current
    previousPageRef.current = { roomId: messageRoomId, messages: newestPage }
    if (previous.roomId !== messageRoomId || previous.messages.length === 0) return
    const kept = new Set(newestPage.map((message) => message._id))
    const oldestKept = newestPage[0]
    // Only what fell off the top. A message gone from inside the page was replaced, like
    // the temporary copy shown while sending, and must not come back as a duplicate.
    const pushedOut = previous.messages.filter(
      (message) =>
        !kept.has(message._id) && (!oldestKept || compareMessages(message, oldestKept) < 0)
    )
    if (pushedOut.length === 0) return
    setOlderState((current) => {
      const base = current.roomId === messageRoomId ? current : { ...EMPTY_OLDER, roomId: messageRoomId }
      return { ...base, messages: mergeMessages(base.messages, pushedOut) }
    })
  }, [newestPage, messageRoomId])

  // Newest page last, so its fresh copies win over anything kept from before.
  const messageData: ChatMessage[] = useMemo(
    () => (older.messages.length ? mergeMessages(older.messages, newestPage) : newestPage),
    [older.messages, newestPage]
  )
  const hasOlder =
    !!messageRoomId && newestPage.length >= MESSAGE_PAGE_SIZE && !older.reachedStart

  // Prepending older messages would push the view down; hold it where the reader was.
  const contentRef = useRef<HTMLDivElement | null>(null)
  const scrollAnchorRef = useRef<{ height: number; top: number } | null>(null)
  useLayoutEffect(() => {
    const anchor = scrollAnchorRef.current
    const scroller = contentRef.current?.parentElement
    if (!anchor || !scroller) return
    scrollAnchorRef.current = null
    scroller.scrollTop = anchor.top + (scroller.scrollHeight - anchor.height)
  }, [older.messages])

  const loadingOlderRef = useRef(false)
  const loadOlder = useCallback(async () => {
    const roomId = messageRoomId
    const oldest = messageData[0]
    if (!roomId || !oldest || loadingOlderRef.current || !hasOlder) return
    loadingOlderRef.current = true
    setLoadingOlder(true)
    setOlderError(false)
    try {
      const result = await client.query<{ messages: ChatMessage[] }>({
        query: GET_ROOM_MESSAGES,
        variables: { messageRoomId: roomId, limit: MESSAGE_PAGE_SIZE, before: oldest._id },
        fetchPolicy: 'network-only',
      })
      const page = result.data?.messages ?? []
      const scroller = contentRef.current?.parentElement
      if (scroller && page.length) {
        scrollAnchorRef.current = { height: scroller.scrollHeight, top: scroller.scrollTop }
      }
      setOlderState((current) => {
        const base = current.roomId === roomId ? current : { ...EMPTY_OLDER, roomId }
        return {
          roomId,
          messages: mergeMessages(page, base.messages),
          reachedStart: page.length < MESSAGE_PAGE_SIZE,
        }
      })
    } catch {
      setOlderError(true)
    } finally {
      loadingOlderRef.current = false
      setLoadingOlder(false)
    }
  }, [client, messageRoomId, messageData, hasOlder])

  // Reaching the top of the conversation loads the next older page.
  const topSentinelRef = useRef<HTMLDivElement | null>(null)
  const loadOlderRef = useRef(loadOlder)
  useEffect(() => {
    loadOlderRef.current = loadOlder
  }, [loadOlder])
  useEffect(() => {
    const sentinel = topSentinelRef.current
    const scroller = contentRef.current?.parentElement
    if (!hasOlder || olderError || !sentinel || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadOlderRef.current()
      },
      { root: scroller ?? null, rootMargin: '200px 0px 0px 0px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasOlder, olderError, messageRoomId])

  useEffect(() => {
    const event = subscriptionData?.message
    // A deleted older message isn't in the refetched newest page, so swap in its note here.
    if (event?.mutation_type === 'DELETED' && event._id) {
      setOlderState((current) =>
        current.roomId === messageRoomId
          ? { ...current, messages: applyDeletedNote(current.messages, event) }
          : current
      )
    }
  }, [subscriptionData, messageRoomId])

  useEffect(() => {
    if (subscriptionData?.message) {
      refetch().catch(() => undefined)
      if (messageType === 'USER') refetchReadTimes().catch(() => undefined)
    }
  }, [subscriptionData, refetch, refetchReadTimes, messageType])

  useEffect(() => {
    if (subscriptionError) {
      refetch().catch(() => undefined)
    }
  }, [subscriptionError, refetch])

  // Catch up once when the socket reconnects, in case a message arrived in between.
  const socketStateRef = useRef<'never' | 'up' | 'down'>('never')
  useEffect(() => {
    if (socketConnected) {
      if (socketStateRef.current === 'down' && messageRoomId) refetch().catch(() => undefined)
      socketStateRef.current = 'up'
    } else if (socketStateRef.current === 'up') {
      socketStateRef.current = 'down'
    }
  }, [socketConnected, messageRoomId, refetch])

  // Mark the room read when it opens, when a message from someone else comes in,
  // and when the tab comes back into view. No fixed interval (#625).
  const [markRead] = useMutation(READ_MESSAGES)
  const markReadRef = useRef(markRead)
  const currentRoomRef = useRef<string | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isMarkingRef = useRef(false)

  useEffect(() => {
    markReadRef.current = markRead
  }, [markRead])

  const latestIncomingId = useMemo(() => {
    const messages = newestPage
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].userId !== currentUserId) return messages[i]._id
    }
    return null
  }, [newestPage, currentUserId])

  const doMark = useCallback(async () => {
    const roomId = currentRoomRef.current
    if (!roomId || isMarkingRef.current) return
    // A hidden tab hasn't been read yet; the visibility handler marks it later.
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    isMarkingRef.current = true
    try {
      await markReadRef.current({ variables: { messageRoomId: roomId } })
    } catch {
      // silent — not critical if mark-as-read fails
    } finally {
      isMarkingRef.current = false
    }
  }, [])

  useEffect(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = null

    // Skip staged rooms (empty string _id) and missing IDs
    if (!messageRoomId) {
      currentRoomRef.current = null
      return
    }

    if (currentRoomRef.current !== messageRoomId) isMarkingRef.current = false
    currentRoomRef.current = messageRoomId

    // Short delay so opening and the first load collapse into one write
    timeoutRef.current = setTimeout(() => {
      void doMark()
    }, 800)

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [messageRoomId, latestIncomingId, doMark])

  useOnTabVisible(() => {
    void doMark()
  }, !!messageRoomId)

  if (!messageRoomId) {
    return (
      <div className="flex h-full items-center justify-center px-5 py-4 text-center text-sm text-muted-foreground">
        Select a conversation to view messages
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center px-5 py-4 text-center text-sm text-red-500">
        Something went wrong!
      </div>
    )
  }

  // `messageData` renders straight from `data` (which stays populated from the cache during
  // refetches and the fallback poll). Gating on `loading` would blank the list
  // on every refetch and make the messages blink.
  const post = postData?.post
  const postCreator = post?.creator

  const chatParticipantCreator: ChatParticipant | null | undefined = postCreator
    ? {
        id: postCreator._id,
        username: postCreator.username || '',
        name: postCreator.name || undefined,
        avatar: postCreator.avatar as string | Record<string, unknown> | undefined,
        contributorBadge: postCreator.contributorBadge || undefined,
      }
    : null

  const quoteData = post || postDetails
  const showQuoteHeader = messageType === 'POST' && !!quoteData
  // Direct conversations say when the other member saw my latest message (design).
  const readTimes = new Map(
    (readTimesData?.messages ?? []).map((entry) => [entry._id, entry.readByDetailed])
  )
  const seen =
    messageType === 'USER' && hasMounted
      ? seenReceipt(
          messageData.map((message) => ({
            ...message,
            readByDetailed: readTimes.get(message._id) ?? message.readByDetailed,
          })),
          currentUserId
        )
      : null

  return (
    <div className="relative h-full w-full bg-transparent">
      <ScrollableFeed>
        <div ref={contentRef} className="flex flex-col gap-1 py-1">
          {hasOlder && (
            <div ref={topSentinelRef} className="flex justify-center py-1">
              {olderError ? (
                <button
                  type="button"
                  onClick={() => void loadOlder()}
                  className="min-h-6 rounded px-2 text-xs text-red-500 underline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  Couldn&apos;t load older messages. Try again
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void loadOlder()}
                  disabled={loadingOlder}
                  aria-busy={loadingOlder || undefined}
                  className="min-h-6 rounded px-2 text-xs text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:no-underline"
                >
                  {loadingOlder ? 'Loading older messages…' : 'Load older messages'}
                </button>
              )}
            </div>
          )}
          {/* The quote sits above the first message, so only once the start is loaded. */}
          {showQuoteHeader && quoteData && !hasOlder && (
            <QuoteHeaderMessage postDetails={quoteData} postCreator={chatParticipantCreator} />
          )}
          {messageData.map((message) => (
            <MessageItem key={message._id} message={message} roomType={messageType} />
          ))}
          {seen && (
            <p className="qv-seen" data-testid="message-seen">
              {seenLabel(seen)}
            </p>
          )}
        </div>
      </ScrollableFeed>
    </div>
  )
}
