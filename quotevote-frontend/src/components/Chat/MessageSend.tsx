"use client";

import { useState, KeyboardEvent, ChangeEvent } from "react";
import { useMutation } from "@apollo/client/react";
import { ArrowRight, Loader2 } from "lucide-react";

import { useAppStore } from "@/store";
import { toast } from "sonner";
import { GET_CHAT_ROOMS, GET_ROOM_MESSAGES } from "@/graphql/queries";
import { SEND_MESSAGE } from "@/graphql/mutations";
import useGuestGuard from "@/hooks/useGuestGuard";
import { useUserBlock } from "@/hooks/useUserBlock";
import { useTypingIndicator } from "@/hooks/useTypingIndicator";
import { MESSAGE_MAX_LENGTH, MESSAGE_PAGE_SIZE } from "@/lib/constants/messages";
import { MessageLengthCounter } from "./MessageLengthCounter";
import type { MessageSendProps, ChatUser } from "@/types/chat";

/** What each side is told when a block stops a direct chat (#850). */
const BLOCKED_BY_ME = "You have blocked this user";
const BLOCKED_ME = "You have been blocked by this user";

/** The server refuses a message in a direct chat when either member blocks the other. */
const isBlockError = (message: string): boolean =>
  message.includes("blocked") || message.includes("Cannot send message");

export default function MessageSend({
  messageRoomId,
  type,
  title,
  componentId,
  otherUserId,
}: MessageSendProps) {
  const user = useAppStore((state) => state.user.data);
  const chatUser = user as ChatUser | undefined;
  const setChatSubmitting = useAppStore((state) => state.setChatSubmitting);
  const setSelectedChatRoom = useAppStore((state) => state.setSelectedChatRoom);
  const ensureAuth = useGuestGuard();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  // Who blocked whom in a direct chat. MessageBox passes the other member from the open
  // room; the store only holds the room id (#850).
  const {
    blockedByMe,
    blockedMe,
    refetch: refetchBlockStatus,
  } = useUserBlock(type === "USER" ? otherUserId : null);
  const blockedNotice = blockedByMe ? BLOCKED_BY_ME : blockedMe ? BLOCKED_ME : null;
  const isBlocked = blockedNotice !== null;

  // Typing indicator - only if room exists
  const { handleTyping, stopTyping } = useTypingIndicator(messageRoomId || "");

  const [createMessage, { loading }] = useMutation<{
    createMessage?: {
      __typename?: string;
      _id?: string;
      messageRoomId?: string;
      userName?: string;
      userId?: string;
      title?: string | null;
      text?: string;
      type?: string;
      created?: string;
      deleted?: boolean | null;
      readBy?: unknown[];
      user?: {
        __typename?: string;
        _id?: string;
        name?: string;
        username?: string;
        avatar?: string;
        contributorBadge?: string | null;
      };
    };
  }>(SEND_MESSAGE, {
    // This box says what went wrong itself, so the app-wide error toast stays quiet (#850).
    context: { quietErrors: true },
    onError: (err) => {
      const errorMessage = err.message || "Failed to send message";
      if (isBlockError(errorMessage)) {
        // The block happened after the chat was opened: read who blocked whom, so the box
        // switches to the notice, and say it once.
        void refetchBlockStatus();
        toast("You can't send messages in this chat.");
      } else {
        toast.error(errorMessage);
      }
      setChatSubmitting(false);
      setIsSending(false);
    },
    onCompleted: (data) => {
      setChatSubmitting(false);
      setIsSending(false);
      setError(null);

      if (!messageRoomId && data?.createMessage?.messageRoomId) {
        setSelectedChatRoom(data.createMessage.messageRoomId);
      }
    },
    update: (cache, { data: mutationData }) => {
      if (!messageRoomId || !mutationData?.createMessage) return;

      // The conversation view caches its newest page; the Discussion tab the whole history (#796).
      const variableSets = [{ messageRoomId, limit: MESSAGE_PAGE_SIZE }, { messageRoomId }];
      for (const variables of variableSets) {
        const existingData = cache.readQuery<{
          messages: Array<{
            _id: string;
            messageRoomId: string;
            userId: string;
            userName: string;
            title: string;
            text: string;
            created: string;
            type: string;
            user?: { _id?: string; name?: string; username?: string; avatar?: string };
          }>;
        }>({
          query: GET_ROOM_MESSAGES,
          variables,
        });
        if (!existingData) continue;

        const alreadyExists = existingData.messages.some(
          (m) => m._id === mutationData.createMessage?._id
        );
        if (!alreadyExists) {
          cache.writeQuery({
            query: GET_ROOM_MESSAGES,
            variables,
            data: {
              ...existingData,
              // createMessage doesn't return readBy; a new message has no readers yet.
              messages: [...existingData.messages, { readBy: [], ...mutationData.createMessage }],
            },
          });
        }
      }
    },
    refetchQueries: [
      {
        query: GET_CHAT_ROOMS,
      },
    ],
  });

  const handleSubmit = async () => {
    if (!ensureAuth()) return;
    if (!text.trim()) return;

    if (isBlocked) return;

    stopTyping();
    setChatSubmitting(true);
    setIsSending(true);

    const payload = {
      title: title || null,
      type,
      messageRoomId: messageRoomId || null,
      componentId: componentId || null,
      text: text.trim(),
    };

    const dateSubmitted = new Date();
    try {
      await createMessage({
        variables: { message: payload },
        optimisticResponse: {
          createMessage: {
            __typename: "Message",
            _id: dateSubmitted.toISOString(),
            messageRoomId: messageRoomId || undefined,
            userName: chatUser?.name,
            userId: chatUser?._id,
            title,
            text: text.trim(),
            type,
            created: dateSubmitted.toISOString(),
            deleted: false,
            readBy: [],
            user: {
              __typename: "User",
              _id: chatUser?._id,
              name: chatUser?.name,
              username: chatUser?.username,
              avatar: chatUser?.avatar,
              contributorBadge: chatUser?.contributorBadge ?? null,
            },
          },
        },
      });
    } catch (err) {
      console.error("Error creating message:", err);
      setIsSending(false);
      return;
    }

    setText("");
  };

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    if (isBlocked) return;
    const value = event.target.value;
    setText(value);
    if (value.length > 0) {
      handleTyping();
    } else {
      stopTyping();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isBlocked) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSubmit();
    }
  };

  const placeholder = blockedNotice ?? "Type a message...";

  return (
    <div className="qv-compose-msg" data-testid="message-send">
      {error && <p className="qv-compose-msg-error">{error}</p>}
      <div className="qv-compose-msg-row" data-busy={isSending || undefined}>
        <textarea
          aria-label="message input"
          className="qv-compose-msg-input"
          placeholder={placeholder}
          value={text}
          disabled={isBlocked || isSending}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          maxLength={MESSAGE_MAX_LENGTH}
          rows={1}
        />
        <button
          type="button"
          className="qv-compose-msg-send"
          aria-label={isSending ? "Sending message" : "Send message"}
          disabled={loading || !text.trim() || isBlocked || isSending}
          onClick={() => void handleSubmit()}
        >
          {isSending ? (
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          ) : (
            <ArrowRight className="size-5" strokeWidth={2.4} aria-hidden="true" />
          )}
        </button>
      </div>
      <MessageLengthCounter length={text.length} />
    </div>
  );
}
