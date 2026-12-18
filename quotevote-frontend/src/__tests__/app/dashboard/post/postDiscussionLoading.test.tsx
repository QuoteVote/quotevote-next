/**
 * A post's discussion merges the post's own comments, votes and quotes with its room's
 * messages, which load in a second request once the post (and its room id) is in. The
 * list stays in its loading state until that first response too, so older messages don't
 * land on top of cards already shown and push them down (#87).
 */

import { render, screen } from "@/__tests__/utils/test-utils";
import PostDetailPage from "@/app/(dashboard)/post/[group]/[title]/[postId]/PostPageContent";
import { useAppStore } from "@/store";

jest.mock("next/navigation", () => ({
  useParams: () => ({ postId: "post-1" }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));
jest.mock("@/hooks/useMediaQuery", () => ({
  useHasMounted: () => true,
  useIsMobile: () => false,
  useIsLandscapeMobile: () => false,
  useMediaQuery: () => false,
}));

const POST = {
  _id: "post-1",
  title: "A post",
  text: "Some text.",
  userId: "author-1",
  url: "/post/general/a-post/post-1",
  comments: [],
  votes: [],
  quotes: [],
  messageRoom: { _id: "room-1" },
};

interface QueryResult {
  data?: unknown;
  loading: boolean;
  refetch: () => Promise<unknown>;
}
type QueryOptions = { variables?: { messageRoomId?: string } };

let messagesResult: QueryResult;
let postResult: QueryResult;
jest.mock("@apollo/client/react", () => ({
  ...jest.requireActual("@apollo/client/react"),
  useQuery: (_query: unknown, options?: QueryOptions) =>
    options?.variables && "messageRoomId" in options.variables ? messagesResult : postResult,
  useSubscription: jest.fn(),
}));
jest.mock("@/components/Post/PostController", () => ({
  __esModule: true,
  default: () => <div data-testid="post-controller" />,
}));
jest.mock("@/components/PostActions/PostActionList", () => ({
  __esModule: true,
  default: ({ loading }: { loading: boolean }) => (
    <div data-testid="post-action-list" data-loading={String(loading)} />
  ),
}));
jest.mock("@/components/PostChat/PostChatSend", () => ({
  __esModule: true,
  default: () => null,
}));

const refetch = () => Promise.resolve({});

/** The discussion list on the desktop page (the mobile split isn't rendered here). */
const listLoading = () => screen.getByTestId("post-action-list").getAttribute("data-loading");

beforeEach(() => {
  postResult = { data: { post: POST }, loading: false, refetch };
  messagesResult = { data: undefined, loading: true, refetch };
  useAppStore.getState().logout();
});

describe("Post discussion loading (#87)", () => {
  it("keeps the list loading while the room's first messages are on their way", () => {
    render(<PostDetailPage />);
    expect(listLoading()).toBe("true");
  });

  it("shows the list once the messages are in", () => {
    messagesResult = { data: { messages: [] }, loading: false, refetch };
    render(<PostDetailPage />);
    expect(listLoading()).toBe("false");
  });

  it("doesn't go back to loading when the messages refresh", () => {
    messagesResult = { data: { messages: [] }, loading: true, refetch };
    render(<PostDetailPage />);
    expect(listLoading()).toBe("false");
  });

  it("keeps the cards on screen while the post refetches", () => {
    // Apollo 4 sets `loading` during refetches too, and refetchPost() runs after a vote,
    // comment or quote is deleted: the discussion mustn't blank and lose its scroll.
    postResult = { data: { post: POST }, loading: true, refetch };
    messagesResult = { data: { messages: [] }, loading: false, refetch };
    render(<PostDetailPage />);
    expect(listLoading()).toBe("false");
  });

  it("shows the placeholder while the post itself is first loading", () => {
    postResult = { data: undefined, loading: true, refetch };
    messagesResult = { data: { messages: [] }, loading: false, refetch };
    render(<PostDetailPage />);
    expect(listLoading()).toBe("true");
  });

  it("doesn't wait for messages on a post without a room", () => {
    postResult = { data: { post: { ...POST, messageRoom: null } }, loading: false, refetch };
    render(<PostDetailPage />);
    expect(listLoading()).toBe("false");
  });
});
