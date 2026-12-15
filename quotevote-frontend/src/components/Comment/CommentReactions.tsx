"use client"

import { useState, useCallback, lazy, Suspense } from 'react'

import { Smile, Loader2 } from 'lucide-react'
import { useMutation } from '@apollo/client/react'

const EmojiPicker = lazy(() =>
  Promise.all([
    import('@emoji-mart/data'),
    import('@emoji-mart/react'),
  ]).then(([dataModule, pickerModule]) => ({
    default: (props: { onEmojiSelect: (emoji: { native: string }) => void; theme?: string }) => {
      const Picker = pickerModule.default
      return <Picker data={dataModule.default} {...props} />
    },
  }))
)
import _ from 'lodash'
import {
  ADD_ACTION_REACTION,
  ADD_MESSAGE_REACTION,
  UPDATE_ACTION_REACTION,
  UPDATE_MESSAGE_REACTION,
} from '@/graphql/mutations'
import { GET_ACTION_REACTIONS, GET_MESSAGE_REACTIONS } from '@/graphql/queries'
import { useAppStore } from '@/store/useAppStore'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Reaction } from '@/types/comment'
import useGuestGuard from '@/hooks/useGuestGuard'

interface CommentReactionsProps {
  actionId: string
  reactions: Reaction[]
  /** Discussion messages keep their reactions apart from votes, comments and quotes. */
  kind?: 'action' | 'message'
}

export default function CommentReactions({
  actionId,
  reactions,
  kind = 'action',
}: CommentReactionsProps) {
  const isMessage = kind === 'message'
  const reactionsQuery = isMessage
    ? { query: GET_MESSAGE_REACTIONS, variables: { messageId: actionId } }
    : { query: GET_ACTION_REACTIONS, variables: { actionId } }
  const userId = useAppStore((state) => state.user.data?.id || state.user.data?._id || '') as string
  const [open, setOpen] = useState(false)
  const ensureAuth = useGuestGuard()

  const [addReaction] = useMutation(isMessage ? ADD_MESSAGE_REACTION : ADD_ACTION_REACTION, {
    onError: (err: unknown) => {
      console.error(err)
    },
    refetchQueries: [reactionsQuery],
  })

  const [updateReaction] = useMutation(isMessage ? UPDATE_MESSAGE_REACTION : UPDATE_ACTION_REACTION, {
    onError: (err: unknown) => {
      console.error(err)
    },
    refetchQueries: [reactionsQuery],
  })

  const groupedReactions = _.groupBy(reactions, 'emoji')
  const userReaction = _.find(reactions, { userId }) || null

  const handleEmojiSelect = useCallback(async (emoji: { native: string }) => {
    if (!ensureAuth()) return
    const newEmoji = emoji.native
    const reaction = isMessage
      ? { userId, messageId: actionId, emoji: newEmoji }
      : { userId, actionId, emoji: newEmoji }

    if (userReaction) {
      await updateReaction({
        variables: { _id: userReaction._id, emoji: reaction.emoji },
      })
    } else {
      await addReaction({
        variables: { reaction },
      })
    }

    setOpen(false)
  }, [userId, actionId, isMessage, userReaction, addReaction, updateReaction, ensureAuth])

  return (
    <div className="flex items-start gap-2" onClick={(e) => e.stopPropagation()}>
      <div className="flex gap-1">
        {Object.keys(groupedReactions).map((emoji) => (
          <div
            className="flex items-center gap-1 rounded bg-slate-100 px-2 h-7 text-xs dark:bg-slate-800"
            key={emoji}
          >
            <span>{emoji}</span>
            <span className="text-xs text-slate-500">{groupedReactions[emoji].length}</span>
          </div>
        ))}
      </div>
      
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="h-7 w-7">
            <Smile className="h-4 w-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0 border-none">
          <Suspense fallback={<div className="flex items-center justify-center p-8"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>}>
            <EmojiPicker
              onEmojiSelect={handleEmojiSelect}
              theme="light"
            />
          </Suspense>
        </PopoverContent>
      </Popover>
    </div>
  )
}
