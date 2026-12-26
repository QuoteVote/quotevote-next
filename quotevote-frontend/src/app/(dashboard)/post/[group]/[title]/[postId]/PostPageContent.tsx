'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { useParams } from 'next/navigation'
import { useQuery, useSubscription } from '@apollo/client/react'
import { WifiOff } from 'lucide-react'
import PostController from '@/components/Post/PostController'
import { SeedQuery } from '@/components/common/SeedQuery'
import PostUnavailable from '@/components/Post/PostUnavailable'
import PostActionList from '@/components/PostActions/PostActionList'
import PostChatSend from '@/components/PostChat/PostChatSend'
import MobileDiscussionSplit from '@/components/Post/MobileDiscussionSplit'
import DiscussionSplitPane from '@/components/Post/DiscussionSplitPane'
import { useHasMounted, useIsMobile, useIsLandscapeMobile } from '@/hooks/useMediaQuery'
import { GET_POST, GET_ROOM_MESSAGES } from '@/graphql/queries'
import { toAppPostUrl } from '@/lib/utils/sanitizeUrl'
import { toLinkedPassage } from '@/lib/utils/discussionSplit'
import { NEW_MESSAGE_SUBSCRIPTION } from '@/graphql/subscriptions'
import { useAppStore } from '@/store'
import type { PostPageContentProps, PostQueryData } from '@/types/post'
import type { PostAction, VoteAction, CommentAction, QuoteAction, MessageAction } from '@/types/postActions'

interface RoomMessagesData {
  messages: Array<{
    _id: string
    messageRoomId: string
    userId: string
    userName?: string
    title?: string
    text?: string
    created: string
    type?: string
    user?: {
      _id?: string
      name?: string
      username?: string
      avatar?: string
    }
  }>
}

interface InteractionSectionProps {
  postId: string
  hideHeader?: boolean
  selectedActionId?: string | null
  onActionSelect?: (action: PostAction) => void
  onCountChange?: (count: number) => void
}

/** How often a visitor's discussion refreshes, since live updates need a sign-in. */
const GUEST_DISCUSSION_REFRESH_MS = 30_000

export default function PostDetailPage({
  initialPost,
}: PostPageContentProps = {}): React.ReactNode {
  const params = useParams<{ postId: string }>()
  const postId = params?.postId

  if (!postId) {
    return <PostUnavailable />
  }

  // The post as the server fetched it, so it's in the HTML instead of waiting for the
  // browser's request (#87). The page's own queries still refresh it.
  return (
    <SeedQuery query={GET_POST} variables={{ postId }} data={initialPost}>
      <PostLayout postId={postId} />
    </SeedQuery>
  )
}

function PostLayout({ postId }: { postId: string }) {
  const hasMounted = useHasMounted()
  const isMobile = useIsMobile()
  const isLandscape = useIsLandscapeMobile()
  const isPortraitMobile = isMobile && !isLandscape

  const [discussionOpen, setDiscussionOpen] = useState(false)
  const [selectedActionId, setSelectedActionId] = useState<string | null>(null)
  const [discussionCount, setDiscussionCount] = useState(0)

  const setMobileDiscussionOpen = useAppStore((s) => s.setMobileDiscussionOpen)
  const setLinkedPassage = useAppStore((s) => s.setLinkedPassage)

  // Same query as PostController and the discussion pane, so this shares their request.
  const { data: postData, loading: postLoading } = useQuery<PostQueryData>(GET_POST, {
    variables: { postId },
    fetchPolicy: 'cache-first',
  })
  const postMissing = !postLoading && !!postData && !postData.post
  const setFocusedComment = useAppStore((s) => s.setFocusedComment)

  useEffect(() => {
    setMobileDiscussionOpen(discussionOpen && isPortraitMobile)
    return () => setMobileDiscussionOpen(false)
  }, [discussionOpen, isPortraitMobile, setMobileDiscussionOpen])

  useEffect(() => {
    return () => {
      setLinkedPassage(null)
      setFocusedComment(null)
    }
  }, [setLinkedPassage, setFocusedComment])

  const handleOpenChange = useCallback(
    (open: boolean) => {
      setDiscussionOpen(open)
      setMobileDiscussionOpen(open && isPortraitMobile)
      // The passage highlight marks what the open Discussion is about, so it goes when it closes (#773).
      if (!open) {
        setSelectedActionId(null)
        setFocusedComment(null)
        setLinkedPassage(null)
      }
    },
    [isPortraitMobile, setFocusedComment, setLinkedPassage, setMobileDiscussionOpen],
  )

  const handleActionSelect = useCallback(
    (action: PostAction) => {
      if (selectedActionId === action._id) {
        setSelectedActionId(null)
        setFocusedComment(null)
        setLinkedPassage(null)
        return
      }
      setSelectedActionId(action._id)
      setFocusedComment(action._id)
      const passage = toLinkedPassage(action)
      if (passage) {
        setLinkedPassage(passage)
        if (isPortraitMobile) {
          setDiscussionOpen(true)
          setMobileDiscussionOpen(true)
        }
      }
    },
    [
      selectedActionId,
      isPortraitMobile,
      setFocusedComment,
      setLinkedPassage,
      setMobileDiscussionOpen,
    ],
  )

  const handleActivateLinkedComment = useCallback(
    (actionId: string) => {
      if (selectedActionId === actionId && discussionOpen) {
        setSelectedActionId(null)
        setFocusedComment(null)
        setLinkedPassage(null)
        return
      }
      setSelectedActionId(actionId)
      setFocusedComment(actionId)
      handleOpenChange(true)
    },
    [discussionOpen, handleOpenChange, selectedActionId, setFocusedComment, setLinkedPassage],
  )

  const quotePane = (
    <PostController
      postId={postId}
      onOpenDiscussion={() => handleOpenChange(true)}
      onActivateLinkedComment={handleActivateLinkedComment}
    />
  )

  const discussion = (
    <InteractionSection
      postId={postId}
      hideHeader={isPortraitMobile}
      selectedActionId={selectedActionId}
      onActionSelect={handleActionSelect}
      onCountChange={setDiscussionCount}
    />
  )

  // A deleted or missing post gets one explanatory state, not an empty discussion beside it.
  if (postMissing) {
    return <PostUnavailable />
  }

  // SSR and hydration share this shell so matchMedia cannot swap the tree.
  // After mount, pick portrait-mobile split vs desktop/landscape columns.
  if (!hasMounted) {
    return <div className="h-full overflow-hidden relative">{quotePane}</div>
  }

  if (isPortraitMobile) {
    return (
      <div className="h-full overflow-hidden relative">
        <MobileDiscussionSplit
          open={discussionOpen}
          onOpenChange={handleOpenChange}
          discussionCount={discussionCount}
          quotePane={quotePane}
        >
          {discussion}
        </MobileDiscussionSplit>
      </div>
    )
  }

  // Desktop, tablet and landscape phones: side by side with a draggable divider (#516).
  // The split fills the screen under the top bar (landscape phones included).
  const containerHeight = 'h-[calc(100dvh-var(--app-header-h))]'
  return (
    <DiscussionSplitPane className={containerHeight} contentPane={quotePane}>
      {discussion}
    </DiscussionSplitPane>
  )
}

function InteractionSection({
  postId,
  hideHeader = false,
  selectedActionId = null,
  onActionSelect,
  onCountChange,
}: InteractionSectionProps) {
  const [wsDisconnected, setWsDisconnected] = useState(false)

  const { loading: postLoading, data: postData, refetch: refetchPost } = useQuery<PostQueryData>(
    GET_POST,
    { variables: { postId }, fetchPolicy: 'cache-first' }
  )

  const post = postData?.post
  const messageRoomId = post?.messageRoom?._id
  const postTitle = post?.title
  const postUrl = post?.url ? toAppPostUrl(post.url) : undefined

  // Live updates need a sign-in, so visitors don't open one; they'd only be refused
  // and see "Live updates paused". Their discussion refreshes on a timer instead.
  const signedIn = useAppStore((s) => Boolean(s.user.data?._id))

  const {
    data: messagesData,
    loading: messagesLoading,
    refetch: refetchMessages,
  } = useQuery<RoomMessagesData>(
    GET_ROOM_MESSAGES,
    {
      variables: { messageRoomId },
      skip: !messageRoomId,
      fetchPolicy: 'cache-and-network',
      pollInterval: signedIn ? 0 : GUEST_DISCUSSION_REFRESH_MS,
    }
  )

  useSubscription(NEW_MESSAGE_SUBSCRIPTION, {
    variables: { messageRoomId },
    skip: !messageRoomId || !signedIn,
    onData: () => {
      if (wsDisconnected) setWsDisconnected(false)
      refetchMessages()
    },
    onError: () => setWsDisconnected(true),
  })

  useEffect(() => {
    if (!wsDisconnected || !messageRoomId) return
    const interval = setInterval(() => {
      refetchMessages()
        .then(() => { setWsDisconnected(false); clearInterval(interval) })
        .catch(() => {})
    }, 5000)
    return () => clearInterval(interval)
  }, [wsDisconnected, messageRoomId, refetchMessages])

  const postActions = useMemo<PostAction[]>(() => {
    const actions: PostAction[] = []
    const comments = post?.comments || []
    const votes = post?.votes || []
    const quotes = post?.quotes || []
    const messages = messagesData?.messages || []

    for (const c of comments) {
      actions.push({
        ...c,
        __typename: 'Comment',
        content: c.content || '',
        created: c.created,
        startWordIndex: c.startWordIndex,
        endWordIndex: c.endWordIndex,
        user: {
          _id: c.user?._id || '',
          username: c.user?.username || '',
          name: c.user?.name ?? null,
          avatar: c.user?.avatar ?? null,
        },
        commentQuote:
          c.endWordIndex != null && c.startWordIndex != null && c.endWordIndex > c.startWordIndex
            ? post?.text?.substring(c.startWordIndex, c.endWordIndex)?.replace(/(\r\n|\n|\r)/gm, '') ?? null
            : null,
      } as CommentAction)
    }

    for (const v of votes) {
      actions.push({
        ...v,
        __typename: 'Vote',
        created: v.created ?? new Date().toISOString(),
        user: {
          _id: v.user?._id || '',
          username: v.user?.username || '',
          name: v.user?.name ?? null,
          avatar: v.user?.avatar ?? null,
        },
      } as VoteAction)
    }

    for (const q of quotes) {
      actions.push({
        ...q,
        __typename: 'Quote',
        created: q.created ?? new Date().toISOString(),
        user: {
          _id: q.user?._id || '',
          username: q.user?.username || '',
          name: q.user?.name ?? null,
          avatar: q.user?.avatar ?? null,
        },
      } as QuoteAction)
    }

    for (const msg of messages) {
      actions.push({
        _id: msg._id,
        __typename: 'Message',
        text: msg.text || '',
        created: msg.created,
        userId: msg.userId,
        content: msg.text || '',
        user: {
          _id: msg.user?._id || '',
          username: msg.user?.username || msg.userName || '',
          name: msg.user?.name ?? msg.userName ?? null,
          avatar: msg.user?.avatar ?? null,
        },
      } as MessageAction)
    }

    return actions
  }, [post, messagesData])

  useEffect(() => {
    onCountChange?.(postActions.length)
  }, [postActions.length, onCountChange])

  // The room's messages come from a second request that can only start once the post (and
  // its room id) has loaded. Showing the post's own actions first and merging the messages
  // in later pushed every card down as older messages landed on top (CLS 0.155 on beta,
  // #87), so the list keeps its placeholder until that first response is in too.
  // Only the first load of each counts: Apollo 4 also sets `loading` during refetches
  // (`notifyOnNetworkStatusChange` is on by default), and `refetchPost()` runs after a vote,
  // comment or quote is deleted, which would blank the whole discussion and lose the scroll.
  const actionsLoading =
    (postLoading && !postData) || (Boolean(messageRoomId) && !messagesData && messagesLoading)

  return (
    <div className="flex flex-col h-full">
      {/* The selected passage is highlighted in the post itself, so no summary card here (#773). */}
      {!hideHeader ? (
        <div className="font-redesign flex shrink-0 flex-col gap-3 px-4 pt-4 pb-2 lg:px-6 lg:pt-[22px]">
          <h2
            data-discussion-title
            className="text-[22px]! leading-tight! font-extrabold! tracking-[-0.02em]! text-[var(--shell-ink)]"
          >
            Discussion{' '}
            <span className="font-semibold text-[var(--shell-muted)]">· {postActions.length}</span>
          </h2>
        </div>
      ) : null}

      {/* Only members have live updates to lose, including one who signs out mid-visit. */}
      {signedIn && wsDisconnected && (
        <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200/50 dark:border-amber-800/30 text-amber-700 dark:text-amber-400 text-xs">
          <WifiOff className="size-3.5 shrink-0" />
          <span>Live updates paused. Reconnecting...</span>
        </div>
      )}
      <div data-discussion-scroll="true" className="flex-1 overflow-y-auto overscroll-contain bg-background">
        <PostActionList
          postActions={postActions}
          loading={actionsLoading}
          postUrl={postUrl ?? undefined}
          refetchPost={() => refetchPost()}
          postOwnerId={post?.userId}
          selectedActionId={selectedActionId}
          onSelectAction={onActionSelect}
        />
      </div>
      {messageRoomId && (
        <div className="border-t border-border px-4 py-3 bg-card shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <PostChatSend
            messageRoomId={messageRoomId}
            title={postTitle ?? undefined}
            postId={postId}
            postUrl={post?.url ?? undefined}
            postOwnerId={post?.userId ?? undefined}
          />
        </div>
      )}
    </div>
  )
}
