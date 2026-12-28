import { render, screen, waitFor } from "@/__tests__/utils/test-utils";
import { resetStore } from "@/__tests__/utils/test-utils";
import FeaturedPostsTab from "@/components/Admin/FeaturedPostsTab";
import { GET_FEATURED_SLOTS, GET_TOP_POSTS } from "@/graphql/queries";

jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const recentPost = {
  _id: "recent-1",
  userId: "u1",
  tagId: "t1",
  title: "Recent post with slot 1",
  text: "Recent body",
  upvotes: 0,
  downvotes: 0,
  bookmarkedBy: [],
  created: "2026-12-20T10:00:00.000Z",
  url: "/post/recent-1",
  citationUrl: null,
  attribution: null,
  rejectedBy: [],
  approvedBy: [],
  discussionCount: 0,
  enable_voting: true,
  featuredSlot: 1,
  creator: { name: "A", username: "a", avatar: null, _id: "u1", contributorBadge: false },
  votes: [],
  comments: [],
  quotes: [],
  messageRoom: null,
};

const topPostsMock = {
  request: {
    query: GET_TOP_POSTS,
    variables: {
      limit: 50,
      offset: 0,
      searchKey: "",
      startDateRange: null,
      endDateRange: null,
      friendsOnly: false,
      interactions: false,
    },
  },
  result: {
    data: {
      posts: { entities: [recentPost], pagination: { total_count: 1, limit: 50, offset: 0 } },
    },
  },
};

const slotsMock = {
  request: { query: GET_FEATURED_SLOTS },
  result: {
    data: {
      featuredPosts: {
        entities: [
          {
            _id: "recent-1",
            title: "Recent post with slot 1",
            text: "Recent body",
            featuredSlot: 1,
          },
          { _id: "old-5", title: "Older post with slot 5", text: "Old body", featuredSlot: 5 },
        ],
      },
    },
  },
};

describe("FeaturedPostsTab", () => {
  beforeEach(() => {
    resetStore();
  });

  it("lists a post holding a slot even when it is not among the recent posts (#996)", async () => {
    render(<FeaturedPostsTab />, { mocks: [topPostsMock, slotsMock] });

    await waitFor(() => {
      expect(screen.getAllByText("Older post with slot 5").length).toBeGreaterThan(0);
    });
    expect(screen.getByText("2 slots filled")).toBeInTheDocument();
    expect(screen.getByText("10 available")).toBeInTheDocument();
  });

  it("shows a post that is in both lists once", async () => {
    render(<FeaturedPostsTab />, { mocks: [topPostsMock, slotsMock] });

    await waitFor(() => {
      expect(screen.getByText("2 posts available")).toBeInTheDocument();
    });
  });

  it("still lists recent posts when the slots query fails", async () => {
    const failingSlots = { request: { query: GET_FEATURED_SLOTS }, error: new Error("network") };
    render(<FeaturedPostsTab />, { mocks: [topPostsMock, failingSlots] });

    await waitFor(() => {
      expect(screen.getAllByText("Recent post with slot 1").length).toBeGreaterThan(0);
    });
    expect(screen.getByText("1 slots filled")).toBeInTheDocument();
  });
});
