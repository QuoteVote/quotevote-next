import type { ChatMessage } from "@/types/chat";

/** Milliseconds since the epoch for a message's `created`, which may be an ISO string or a number. */
function createdAt(message: ChatMessage): number {
  const raw: unknown = message.created;
  if (typeof raw === "number") return raw;
  const asNumber = Number(raw);
  if (typeof raw === "string" && raw.trim() !== "" && Number.isFinite(asNumber)) return asNumber;
  const parsed = Date.parse(String(raw));
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Oldest first, by time and then id, the order the backend pages in (#796). */
export function compareMessages(a: ChatMessage, b: ChatMessage): number {
  const byTime = createdAt(a) - createdAt(b);
  if (byTime !== 0) return byTime;
  if (a._id === b._id) return 0;
  return a._id < b._id ? -1 : 1;
}

/**
 * Every message from both lists once, oldest first. Where both have the same message,
 * the one in `newer` wins, so a fresh copy replaces an old one.
 */
export function mergeMessages(older: ChatMessage[], newer: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of older) byId.set(message._id, message);
  for (const message of newer) byId.set(message._id, message);
  return [...byId.values()].sort(compareMessages);
}

/**
 * `messages` with the one whose id matches replaced by its deleted note, if it's there.
 * Used for older messages, which the newest page's refetch doesn't cover (#794, #796).
 */
export function applyDeletedNote(
  messages: ChatMessage[],
  note: Pick<ChatMessage, "_id" | "text" | "title">
): ChatMessage[] {
  let changed = false;
  const next = messages.map((message) => {
    if (message._id !== note._id) return message;
    changed = true;
    return { ...message, text: note.text, title: note.title, deleted: true };
  });
  return changed ? next : messages;
}
