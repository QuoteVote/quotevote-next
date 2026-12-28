import { fireEvent, render, screen, within } from "@/__tests__/utils/test-utils";
import { useQuery } from "@apollo/client/react";
import { FeaturedBand } from "@/components/Home/FeaturedBand";
import { HomeFeedBar } from "@/components/Home/HomeFeedBar";
import { HomePager, pageItems } from "@/components/Home/HomePager";
import { homeTotalPages, isHomeFeedFiltered } from "@/hooks/useHomePosts";
import { HomePostCard } from "@/components/Home/HomePostCard";
import { HomePostGrid, postDate } from "@/components/Home/HomePostGrid";
import { GET_FEATURED_POSTS, GET_TOP_POSTS, TAGS_QUERY } from "@/graphql/queries";
import { STANDARD_POST_CARD_THEME } from "@/lib/constants/postCardTheme";
import { FEATURED_DISMISSED_KEY, resetFeaturedDismissed } from "@/lib/utils/featuredDismissal";
import { quickRangeDates, QUICK_RANGES } from "@/lib/utils/homeDates";
import type { HomeFeaturedPost } from "@/types/home";

const mockReplace = jest.fn();
let mockSearch = "";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

jest.mock("@/components/DisplayAvatar", () => ({
  DisplayAvatar: () => <span data-testid="avatar" />,
}));

jest.mock("@apollo/client/react", () => ({
  ...jest.requireActual("@apollo/client/react"),
  useQuery: jest.fn(),
}));

function post(n: number, extra: Partial<HomeFeaturedPost> = {}): HomeFeaturedPost {
  return {
    _id: `p${n}`,
    title: `Post ${n}`,
    text: `Body of post ${n}`,
    tagId: "t1",
    created: "2026-12-06T14:17:00.000Z",
    url: `/post/t/post-${n}/p${n}`,
    upvotes: 0,
    downvotes: 0,
    approvedBy: Array.from({ length: n }, (_, i) => `a${i}`),
    rejectedBy: ["r1"],
    comments: [{ _id: "c1" }, { _id: "c2" }],
    creator: { name: `Author ${n}`, username: `author${n}`, avatar: null },
    ...extra,
  };
}

let posts: HomeFeaturedPost[] = [];
let featured: HomeFeaturedPost[] = [];
let total = 0;

// The shared setup mocks sessionStorage with no-op functions; the dismissal needs a working one.
const sessionStore = new Map<string, string>();

beforeEach(() => {
  jest.clearAllMocks();
  sessionStore.clear();
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => sessionStore.get(key) ?? null,
      setItem: (key: string, value: string) => {
        sessionStore.set(key, value);
      },
      removeItem: (key: string) => {
        sessionStore.delete(key);
      },
      clear: () => sessionStore.clear(),
    },
  });
  resetFeaturedDismissed();
  mockSearch = "";
  posts = [1, 2, 3].map((n) => post(n));
  featured = [post(10, { title: "Featured one" })];
  total = 20;
  (useQuery as unknown as jest.Mock).mockImplementation((doc, opts) => {
    if (doc === TAGS_QUERY) {
      return {
        data: { tags: [{ _id: "t1", title: "Housing", privacy: "public" }] },
        loading: false,
      };
    }
    if (doc === GET_FEATURED_POSTS) {
      return opts?.skip
        ? { data: undefined, loading: false }
        : { data: { featuredPosts: { entities: featured } }, loading: false };
    }
    if (doc === GET_TOP_POSTS) {
      return {
        data: {
          posts: {
            entities: posts,
            pagination: {
              total_count: total,
              limit: opts.variables.limit,
              offset: opts.variables.offset,
            },
          },
        },
        loading: false,
      };
    }
    return { data: undefined, loading: false };
  });
});

function topPostsVariables() {
  const call = (useQuery as unknown as jest.Mock).mock.calls.find(([doc]) => doc === GET_TOP_POSTS);
  return call?.[1]?.variables;
}

describe("pageItems", () => {
  it("lists every page when there are few", () => {
    expect(pageItems(1, 3)).toEqual([1, 2, 3]);
  });

  it("shows the first pages, a gap and the last page", () => {
    expect(pageItems(1, 16)).toEqual([1, 2, 3, 4, 5, "gap", 16]);
  });

  it("keeps the first and last page around a page in the middle", () => {
    expect(pageItems(8, 16)).toEqual([1, "gap", 6, 7, 8, 9, 10, "gap", 16]);
  });
});

describe("homeTotalPages", () => {
  it("counts a smaller first page, then pages of nine", () => {
    expect(homeTotalPages(0, 6)).toBe(0);
    expect(homeTotalPages(6, 6)).toBe(1);
    expect(homeTotalPages(7, 6)).toBe(2);
    expect(homeTotalPages(15, 6)).toBe(2);
    expect(homeTotalPages(16, 6)).toBe(3);
    expect(homeTotalPages(90, 9)).toBe(10);
  });
});

describe("HomePager", () => {
  it("tells phones how many pages there are, since they only show the current one", () => {
    render(<HomePager page={1} totalPages={15} onPage={() => {}} />);
    expect(screen.getByText("of 15")).toHaveClass("sm:hidden");
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
  });
});

describe("HomePostCard", () => {
  it("shows a featured post with its topic, text, author and approve and reject counts", () => {
    render(<HomePostCard post={post(4)} topic="Housing" variant="featured" />);
    const card = screen.getByTestId("home-featured-card");
    expect(within(card).getByText("#Housing")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "Post 4" })).toHaveAttribute(
      "href",
      "/post/t/post-4/p4"
    );
    expect(within(card).getByText("Body of post 4")).toBeInTheDocument();
    expect(within(card).getByText("Author 4")).toBeInTheDocument();
    expect(card).toHaveTextContent("Approvals:4");
    expect(card).toHaveTextContent("Rejections:1");
    expect(card).toHaveTextContent("Discussion:2");
    expect(within(card).getByRole("link", { name: /open post/i })).toHaveAttribute(
      "href",
      "/post/t/post-4/p4"
    );
  });

  it("counts approvals and rejections, not passage votes", () => {
    render(
      <HomePostCard
        post={post(2, { upvotes: 9, downvotes: 7, approvedBy: ["a"], rejectedBy: [] })}
        variant="feed"
      />
    );
    const card = screen.getByTestId("home-post-card");
    expect(card).toHaveTextContent("Approvals:1");
    expect(card).toHaveTextContent("Rejections:0");
  });

  it("counts the whole discussion, not just comments", () => {
    render(
      <HomePostCard
        post={post(3, { comments: [{ _id: "c1" }], discussionCount: 3 })}
        variant="feed"
      />
    );
    expect(screen.getByTestId("home-post-card")).toHaveTextContent("Discussion:3");
  });

  it("gives every feed card the standard blue edge and featured cards green", () => {
    render(
      <>
        <HomePostCard post={post(1)} variant="feed" />
        <HomePostCard post={post(2)} variant="feed" />
        <HomePostCard post={post(3)} variant="featured" />
      </>
    );
    for (const card of screen.getAllByTestId("home-post-card")) {
      expect(card).toHaveStyle({ borderBottomColor: STANDARD_POST_CARD_THEME.borderColor });
    }
    expect(screen.getByTestId("home-featured-card")).toHaveStyle({
      borderBottomColor: "var(--shell-green)",
    });
  });

  it("marks each card's kind for the neobrutalism theme, and keeps the full title on hover", () => {
    render(
      <>
        <HomePostCard post={post(1)} variant="feed" />
        <HomePostCard post={post(2)} variant="featured" />
      </>
    );
    expect(screen.getByTestId("home-post-card")).toHaveAttribute("data-variant", "feed");
    expect(screen.getByTestId("home-featured-card")).toHaveAttribute("data-variant", "featured");
    expect(screen.getByRole("link", { name: "Post 1" })).toHaveAttribute("title", "Post 1");
  });

  it("styles a featured card like a feed card, with no label, star or quote marks (#929)", () => {
    render(
      <>
        <HomePostCard post={post(4)} topic="Housing" variant="feed" />
        <HomePostCard post={post(4)} topic="Housing" variant="featured" />
      </>
    );
    const feed = screen.getByTestId("home-post-card");
    const featuredCard = screen.getByTestId("home-featured-card");
    expect(within(featuredCard).queryByText("Featured")).not.toBeInTheDocument();
    expect(featuredCard.querySelector("svg.lucide-star")).toBeNull();
    expect(within(featuredCard).getByText("Body of post 4")).toBeInTheDocument();
    // Same classes on the card and every part of it; only the bottom edge colour differs.
    expect(featuredCard.className).toBe(feed.className);
    const parts = (card: HTMLElement) =>
      Array.from(card.querySelectorAll("*")).map((el) => el.getAttribute("class"));
    expect(parts(featuredCard)).toEqual(parts(feed));
  });

  it("falls back to the username when the author has no name", () => {
    render(
      <HomePostCard
        post={post(4, { creator: { name: "", username: "quiet", avatar: null } })}
        variant="feed"
      />
    );
    expect(screen.getByText("quiet")).toBeInTheDocument();
  });
});

describe("postDate", () => {
  // Local times, so the result doesn't depend on the machine's time zone.
  it.each([
    [new Date(2026, 11, 8, 13, 30), "12/8/26 @ 1:30PM"],
    [new Date(2026, 9, 11, 20, 44), "10/11/26 @ 8:44PM"],
    [new Date(2026, 8, 30, 21, 9), "9/30/26 @ 9:09PM"],
    [new Date(2026, 0, 2, 0, 5), "1/2/26 @ 12:05AM"],
  ])("writes %s as %s (#931)", (date, expected) => {
    expect(postDate(date.toISOString())).toBe(expected);
  });

  it("is empty without a date", () => {
    expect(postDate(null)).toBe("");
  });
});

describe("HomePostGrid", () => {
  it("asks for six posts on the first page when featured posts sit above them", () => {
    render(<HomePostGrid />);
    expect(topPostsVariables()).toMatchObject({ limit: 6, offset: 0, interactions: false });
  });

  it("asks for nine posts on the first page while a filter hides the featured posts (#928)", () => {
    mockSearch = "following=true";
    render(<HomePostGrid />);
    expect(topPostsVariables()).toMatchObject({ limit: 9, offset: 0, friendsOnly: true });
  });

  it("asks for nine posts on the first page when there are no featured posts", () => {
    featured = [];
    render(<HomePostGrid />);
    expect(topPostsVariables()).toMatchObject({ limit: 9, offset: 0 });
  });

  it("asks for nine posts on later pages, starting right after page 1", () => {
    mockSearch = "page=3";
    render(<HomePostGrid />);
    // Page 1 held 6 under the featured posts and page 2 held 9.
    expect(topPostsVariables()).toMatchObject({ limit: 9, offset: 15 });
  });

  it("starts later pages after a full first page when there are no featured posts", () => {
    featured = [];
    mockSearch = "page=2";
    render(<HomePostGrid />);
    expect(topPostsVariables()).toMatchObject({ limit: 9, offset: 9 });
  });

  it("waits for the featured posts before asking for the feed", () => {
    (useQuery as unknown as jest.Mock).mockImplementation((doc) =>
      doc === GET_FEATURED_POSTS
        ? { data: undefined, loading: true }
        : { data: undefined, loading: false }
    );
    render(<HomePostGrid />);
    const call = (useQuery as unknown as jest.Mock).mock.calls.find(
      ([doc]) => doc === GET_TOP_POSTS
    );
    expect(call?.[1]?.skip).toBe(true);
  });

  it("puts the date above each card on Latest", () => {
    render(<HomePostGrid />);
    expect(screen.getAllByTestId("home-post-card")).toHaveLength(3);
    expect(screen.getAllByText(/^12\/6\/26 @ \d{1,2}:\d{2}(AM|PM)$/)).toHaveLength(3);
    expect(screen.queryByRole("heading", { name: "Most popular" })).not.toBeInTheDocument();
  });

  it("ranks the cards on Most popular, counting on from earlier pages", () => {
    mockSearch = "interactions=true&page=2";
    render(<HomePostGrid />);
    expect(topPostsVariables()).toMatchObject({ limit: 9, offset: 6, interactions: true });
    expect(screen.getByRole("heading", { name: "Most popular" })).toBeInTheDocument();
    const grid = screen.getByTestId("home-post-grid");
    expect(within(grid).getByText("7")).toBeInTheDocument();
    expect(within(grid).getByText("9")).toBeInTheDocument();
  });

  it("names the date range in the Most popular heading", () => {
    const month = quickRangeDates(QUICK_RANGES[2]);
    mockSearch = `interactions=true&from=${month.from}&to=${month.to}`;
    render(<HomePostGrid />);
    expect(
      screen.getByText("The posts with the most engagement in the past month.")
    ).toBeInTheDocument();
  });

  it("moves to the next page through the URL", () => {
    render(<HomePostGrid />);
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(mockReplace).toHaveBeenCalledWith("/?page=2", { scroll: false });
  });

  it("says so when no posts match", () => {
    posts = [];
    total = 0;
    render(<HomePostGrid />);
    expect(screen.getByText("No posts match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
  });
});

describe("FeaturedBand", () => {
  it("shows the featured posts on the first page", () => {
    render(<FeaturedBand />);
    expect(screen.getByRole("heading", { name: "Featured posts" })).toBeInTheDocument();
    expect(screen.getByText("Featured one")).toBeInTheDocument();
  });

  it("explains how featured posts are picked", () => {
    render(<FeaturedBand />);
    fireEvent.click(screen.getByRole("button", { name: /how featured posts are selected/i }));
    expect(screen.getByText(/admins pick up to three posts/i)).toBeInTheDocument();
  });

  it("stays off later pages and search results", () => {
    mockSearch = "page=2";
    const { unmount } = render(<FeaturedBand />);
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
    unmount();
    mockSearch = "q=parking";
    render(<FeaturedBand />);
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
  });

  it("is left out when nothing is featured", () => {
    featured = [];
    render(<FeaturedBand />);
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
  });

  it.each([
    ["following=true"],
    ["tag=t1"],
    ["from=2026-12-01"],
    ["to=2026-12-20"],
    ["q=parking&following=true"],
  ])("stays off while a filter is active (%s) (#928)", (search) => {
    mockSearch = search;
    render(<FeaturedBand />);
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
    expect(
      (useQuery as unknown as jest.Mock).mock.calls.find(([doc]) => doc === GET_FEATURED_POSTS)?.[1]
    ).toMatchObject({ skip: true });
  });

  it("stays on when only the sort order changes (#928)", () => {
    mockSearch = "interactions=true";
    render(<FeaturedBand />);
    expect(screen.getByTestId("home-featured")).toBeInTheDocument();
  });

  it("shows nothing, not even its heading, until a featured post has loaded (#996)", () => {
    (useQuery as unknown as jest.Mock).mockImplementation((doc) =>
      doc === GET_FEATURED_POSTS
        ? { data: undefined, loading: true }
        : { data: undefined, loading: false }
    );
    render(<FeaturedBand />);
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Featured posts" })).not.toBeInTheDocument();
  });

  it("is left out when the only featured posts have no usable link (#996)", () => {
    featured = [post(10, { url: "javascript:alert(1)" })];
    render(<FeaturedBand />);
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
  });

  it("closes for the session from its dismiss button (#996)", () => {
    render(<FeaturedBand />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss featured posts" }), { detail: 1 });
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(FEATURED_DISMISSED_KEY)).toBe("1");
  });

  it("stays closed after a refresh, and stops asking for featured posts (#996)", () => {
    window.sessionStorage.setItem(FEATURED_DISMISSED_KEY, "1");
    render(<FeaturedBand />);
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
    expect(
      (useQuery as unknown as jest.Mock).mock.calls.find(([doc]) => doc === GET_FEATURED_POSTS)?.[1]
    ).toMatchObject({ skip: true });
  });

  it("stays closed when filters change and are cleared (#996)", () => {
    render(<FeaturedBand />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss featured posts" }), { detail: 1 });
    mockSearch = "q=parking";
    const { unmount } = render(<FeaturedBand />);
    unmount();
    mockSearch = "";
    render(<FeaturedBand />);
    expect(screen.queryByTestId("home-featured")).not.toBeInTheDocument();
  });

  it("moves keyboard focus to the feed when closed from the keyboard (#996)", () => {
    render(
      <>
        <FeaturedBand />
        <HomePostGrid />
      </>
    );
    const button = screen.getByRole("button", { name: "Dismiss featured posts" });
    button.focus();
    // Enter or Space fires a click with no pointer detail.
    fireEvent.click(button, { detail: 0 });
    expect(document.activeElement).toBe(document.getElementById("home-feed"));
  });

  it("leaves focus alone when closed with a pointer (#996)", () => {
    render(
      <>
        <FeaturedBand />
        <HomePostGrid />
      </>
    );
    fireEvent.click(screen.getByRole("button", { name: "Dismiss featured posts" }), { detail: 1 });
    expect(document.activeElement).not.toBe(document.getElementById("home-feed"));
  });

  it("gives the feed a full first page once closed, and pages follow on from it (#996)", () => {
    render(
      <>
        <FeaturedBand />
        <HomePostGrid />
      </>
    );
    expect(topPostsVariables()).toMatchObject({ limit: 6, offset: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Dismiss featured posts" }), { detail: 1 });
    const calls = (useQuery as unknown as jest.Mock).mock.calls.filter(
      ([doc]) => doc === GET_TOP_POSTS
    );
    expect(calls[calls.length - 1][1].variables).toMatchObject({ limit: 9, offset: 0 });
  });

  it("starts page 2 right after a full first page once closed (#996)", () => {
    window.sessionStorage.setItem(FEATURED_DISMISSED_KEY, "1");
    mockSearch = "page=2";
    render(<HomePostGrid />);
    expect(topPostsVariables()).toMatchObject({ limit: 9, offset: 9 });
  });
});

describe("isHomeFeedFiltered", () => {
  const none = { q: "", from: "", to: "", following: false, tagId: "" };

  it("is false for the plain feed", () => {
    expect(isHomeFeedFiltered(none)).toBe(false);
  });

  it("is true for each search or filter, and stays true until all are cleared", () => {
    expect(isHomeFeedFiltered({ ...none, q: "parking" })).toBe(true);
    expect(isHomeFeedFiltered({ ...none, following: true })).toBe(true);
    expect(isHomeFeedFiltered({ ...none, tagId: "t1" })).toBe(true);
    expect(isHomeFeedFiltered({ ...none, from: "2026-12-01" })).toBe(true);
    expect(isHomeFeedFiltered({ ...none, to: "2026-12-20" })).toBe(true);
    expect(isHomeFeedFiltered({ ...none, q: "parking", following: true })).toBe(true);
  });
});

describe("HomeFeedBar", () => {
  it("shows how many posts the page shows out of all of them", () => {
    render(<HomeFeedBar shown={9} total={142} />);
    expect(screen.getByText("9 of 142 posts")).toBeInTheDocument();
  });

  it("switches between Latest and Most popular", () => {
    render(<HomeFeedBar shown={9} total={142} />);
    expect(screen.getByRole("button", { name: "Latest" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Most popular" }));
    expect(mockReplace).toHaveBeenCalledWith("/?interactions=true", { scroll: false });
  });

  it("turns on Only people I follow", () => {
    render(<HomeFeedBar shown={9} total={142} />);
    const toggle = screen.getByRole("switch", { name: "Only people I follow" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    fireEvent.click(toggle);
    expect(mockReplace).toHaveBeenCalledWith("/?following=true", { scroll: false });
  });

  it("names the selected topic and date range on their buttons", () => {
    const week = quickRangeDates(QUICK_RANGES[1]);
    mockSearch = `tag=t1&from=${week.from}&to=${week.to}`;
    render(<HomeFeedBar shown={9} total={142} />);
    expect(screen.getByRole("button", { name: "Topic: Housing" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Date range: Past week" })).toBeInTheDocument();
  });

  it("picks a topic from the topic menu", () => {
    render(<HomeFeedBar shown={9} total={142} />);
    fireEvent.click(screen.getByRole("button", { name: "Topic: All topics" }));
    fireEvent.click(screen.getByRole("button", { name: /Housing/ }));
    expect(mockReplace).toHaveBeenCalledWith("/?tag=t1", { scroll: false });
  });

  it("shows the search and clears it", () => {
    mockSearch = "q=parking";
    render(<HomeFeedBar shown={6} total={12} />);
    expect(screen.getByText("Results for “parking”")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(mockReplace).toHaveBeenCalledWith("/", { scroll: false });
  });
});
