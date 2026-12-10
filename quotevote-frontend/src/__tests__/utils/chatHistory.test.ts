import { applyDeletedNote, compareMessages, mergeMessages } from "@/lib/utils/chatHistory";
import type { ChatMessage } from "@/types/chat";

const msg = (id: string, created: string, text = id): ChatMessage => ({
  _id: id,
  messageRoomId: "room1",
  userId: "user1",
  created,
  text,
});

describe("chatHistory (#796)", () => {
  it("orders by time, then by id for messages sent at the same moment", () => {
    const at = "2026-12-01T10:00:00.000Z";
    const sorted = [msg("b", at), msg("c", "2026-12-01T09:00:00.000Z"), msg("a", at)].sort(
      compareMessages
    );
    expect(sorted.map((m) => m._id)).toEqual(["c", "a", "b"]);
  });

  it("reads timestamps sent as numbers", () => {
    const sorted = [msg("late", "1764583200000"), msg("early", "1764579600000")].sort(
      compareMessages
    );
    expect(sorted.map((m) => m._id)).toEqual(["early", "late"]);
  });

  it("merges two lists once each, the newer copy winning", () => {
    const older = [msg("1", "2026-12-01T01:00:00Z"), msg("2", "2026-12-01T02:00:00Z", "old")];
    const newer = [msg("2", "2026-12-01T02:00:00Z", "fresh"), msg("3", "2026-12-01T03:00:00Z")];
    const merged = mergeMessages(older, newer);
    expect(merged.map((m) => m._id)).toEqual(["1", "2", "3"]);
    expect(merged[1].text).toBe("fresh");
  });

  it("replaces a deleted message with its note", () => {
    const list = [msg("1", "2026-12-01T01:00:00Z"), msg("2", "2026-12-01T02:00:00Z")];
    const next = applyDeletedNote(list, { _id: "2", text: "Message deleted by its author" });
    expect(next[1]).toMatchObject({
      _id: "2",
      deleted: true,
      text: "Message deleted by its author",
    });
    expect(next[0]).toBe(list[0]);
  });

  it("leaves the list as it is when the deleted message isn't in it", () => {
    const list = [msg("1", "2026-12-01T01:00:00Z")];
    expect(applyDeletedNote(list, { _id: "9", text: "gone" })).toBe(list);
  });
});
