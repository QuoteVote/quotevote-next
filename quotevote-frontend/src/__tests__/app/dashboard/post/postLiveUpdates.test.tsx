/**
 * Live updates on a post's discussion need a sign-in. Visitors don't open them, so they
 * no longer see "Live updates paused. Reconnecting..." on every post; their discussion
 * refreshes on a timer instead. Members still see the notice when live updates drop.
 */

import { act, render, screen } from "@/__tests__/utils/test-utils";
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

type QueryOptions = { skip?: boolean; pollInterval?: number };
type SubscriptionOptions = { skip?: boolean; onError?: () => void };

const mockUseQuery = jest.fn();
const mockUseSubscription = jest.fn();
jest.mock("@apollo/client/react", () => ({
  ...jest.requireActual("@apollo/client/react"),
  useQuery: (query: unknown, options: QueryOptions) => mockUseQuery(query, options),
  useSubscription: (query: unknown, options: SubscriptionOptions) =>
    mockUseSubscription(query, options),
}));
jest.mock("@/components/Post/PostController", () => ({
  __esModule: true,
  default: () => <div data-testid="post-controller" />,
}));
jest.mock("@/components/PostActions/PostActionList", () => ({
  __esModule: true,
  default: () => <div data-testid="post-action-list" />,
}));
jest.mock("@/components/PostChat/PostChatSend", () => ({
  __esModule: true,
  default: () => null,
}));

const lastSubscription = (): SubscriptionOptions =>
  mockUseSubscription.mock.calls[mockUseSubscription.mock.calls.length - 1][1];

/** Options of the room messages query, the one that runs once the post has a room. */
const messagesQueryOptions = (): QueryOptions | undefined =>
  mockUseQuery.mock.calls
    .map(([, options]) => options as QueryOptions & { variables?: { messageRoomId?: string } })
    .reverse()
    .find((options) => options?.variables?.messageRoomId === "room-1");

beforeEach(() => {
  mockUseQuery.mockReset();
  mockUseQuery.mockReturnValue({
    data: { post: POST },
    loading: false,
    refetch: jest.fn().mockResolvedValue({}),
  });
  mockUseSubscription.mockReset();
  useAppStore.getState().logout();
});

describe("Post discussion live updates", () => {
  it("opens no live updates for a visitor, so the paused notice never shows", () => {
    render(<PostDetailPage />);

    expect(lastSubscription().skip).toBe(true);
    act(() => lastSubscription().onError?.());
    expect(screen.queryByText("Live updates paused. Reconnecting...")).not.toBeInTheDocument();
  });

  it("refreshes a visitor's discussion on a timer instead", () => {
    render(<PostDetailPage />);
    expect(messagesQueryOptions()?.pollInterval).toBe(30_000);
  });

  it("opens live updates for a member, without the timer", () => {
    useAppStore.getState().setUserData({ _id: "member-1", username: "member" });
    render(<PostDetailPage />);

    expect(lastSubscription().skip).toBe(false);
    expect(messagesQueryOptions()?.pollInterval).toBe(0);
  });

  it("tells a member when live updates drop", () => {
    useAppStore.getState().setUserData({ _id: "member-1", username: "member" });
    render(<PostDetailPage />);

    act(() => lastSubscription().onError?.());
    expect(screen.getByText("Live updates paused. Reconnecting...")).toBeInTheDocument();
  });
});
