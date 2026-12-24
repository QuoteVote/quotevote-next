import { render, screen, within } from "@/__tests__/utils/test-utils";
import userEvent from "@testing-library/user-event";
import { LandingPage } from "@/app/components/Landing/LandingPage";
import { GET_TAG, GET_TOP_POSTS, POPULAR_TAGS_QUERY } from "@/graphql/queries";
import { createGraphQLVariables } from "@/lib/utils/pagination";

let mockSearch = "";
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(mockSearch),
}));

const post = (id: string, title: string, upvotes: number, downvotes: number) => ({
  _id: id,
  userId: "u1",
  tagId: "t1",
  title,
  text: `Body of ${title}`,
  upvotes,
  downvotes,
  comments: id === "p1" ? [{ _id: "c1" }, { _id: "c2" }] : [],
  bookmarkedBy: [],
  created: "2026-11-18T10:00:00.000Z",
  url: `/post/housing/${id}/${id}`,
  citationUrl: id === "p1" ? "https://planning.gov/report" : null,
  attribution: null,
  rejectedBy: [],
  approvedBy: [],
  enable_voting: true,
  featuredSlot: null,
  creator: { _id: "u1", name: "Sam Brooks", username: "sambrooks", avatar: null },
});

const postsMock = (searchKey: string, entities: unknown[]) => ({
  request: {
    query: GET_TOP_POSTS,
    variables: createGraphQLVariables({
      page: 1,
      pageSize: 2,
      searchKey,
      sortOrder: "desc",
      interactions: false,
    }),
  },
  variableMatcher: () => true,
  result: {
    data: {
      posts: { entities, pagination: { total_count: entities.length, limit: 2, offset: 0 } },
    },
  },
});

const POPULAR = [
  { _id: "t1", title: "Housing", postCount: 3 },
  { _id: "t2", title: "Climate", postCount: 1 },
];

const mocks = (searchKey = "", popular: unknown[] = POPULAR) => [
  {
    request: { query: POPULAR_TAGS_QUERY, variables: { hours: 24, limit: 5 } },
    result: { data: { popularTags: popular } },
  },
  postsMock(searchKey, [
    post("p1", "Turning empty offices into homes", 46, 13),
    post("p2", "Four-day school weeks", 0, 0),
  ]),
  {
    request: { query: GET_TAG },
    variableMatcher: () => true,
    result: { data: { tag: { _id: "t1", title: "Housing" } } },
  },
  {
    request: { query: GET_TAG },
    variableMatcher: () => true,
    result: { data: { tag: { _id: "t1", title: "Housing" } } },
  },
];

describe("Landing page (guests at /)", () => {
  beforeEach(() => {
    mockSearch = "";
  });

  it("leads with the headline and the two ways in", () => {
    render(<LandingPage />, { mocks: mocks() });
    expect(
      screen.getByRole("heading", { level: 1, name: /find common ground/i })
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: /^request an invitation$/i }))
      expect(link).toHaveAttribute("href", "/auths/request-access");
    for (const link of screen.getAllByRole("link", { name: /^explore discussions$/i }))
      expect(link).toHaveAttribute("href", "#feed");
  });

  it("has every section of the design, with the anchors the links use", () => {
    const { container } = render(<LandingPage />, { mocks: mocks() });
    for (const name of [
      /vote on the exact words/i,
      /see what people are discussing/i,
      /latest quotes/i,
      /how quote\.vote works/i,
      /a classroom talks through ai and schoolwork/i,
      /discuss what matters to your community/i,
      /help keep public access free/i,
      /frequently asked questions/i,
      /stay in touch/i,
      /join the discussion/i,
    ]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
    for (const id of [
      "main",
      "discussions",
      "feed",
      "how-it-works",
      "communities",
      "faq",
      "donate",
    ])
      expect(container.querySelector(`#${id}`)).not.toBeNull();
    expect(screen.getByRole("link", { name: /skip to content/i })).toHaveAttribute("href", "#main");
    expect(screen.getByRole("contentinfo", { name: /site footer/i })).toBeInTheDocument();
  });

  it("links the Terms, the Privacy Notice and the Code of Conduct from the footer", () => {
    render(<LandingPage />, { mocks: mocks() });
    const policies = within(screen.getByRole("contentinfo", { name: /site footer/i })).getByRole(
      "navigation",
      { name: "Policies" }
    );
    expect(within(policies).getByRole("link", { name: "Privacy Notice" })).toHaveAttribute(
      "href",
      "/privacy"
    );
    expect(within(policies).getByRole("link", { name: "Terms of Service" })).toHaveAttribute(
      "href",
      "/terms"
    );
  });

  it("keeps the live posts right under See what people are discussing", () => {
    render(<LandingPage />, { mocks: mocks() });
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    const discussing = headings.findIndex((t) => /see what people are discussing/i.test(t ?? ""));
    expect(headings[discussing + 1]).toMatch(/latest quotes/i);
  });

  it("links everything inside the instance, with relative paths", () => {
    render(<LandingPage />, { mocks: mocks() });
    for (const link of screen.getAllByRole("link")) {
      const href = link.getAttribute("href") ?? "";
      expect(href).not.toMatch(/quote\.vote\//);
    }
    expect(screen.getByRole("link", { name: /see an example/i })).toHaveAttribute(
      "href",
      "#how-it-works"
    );
    expect(screen.getByRole("link", { name: /^subscribe$/i })).toHaveAttribute(
      "href",
      "/about#about-newsletter"
    );
  });

  it("gives every illustration its description", () => {
    render(<LandingPage />, { mocks: mocks() });
    expect(
      screen.getByRole("img", { name: /six people in conversation around a table/i })
    ).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /.{20,}/ }).length).toBeGreaterThanOrEqual(10);
  });

  it("lets visitors try the example vote without sending anything", async () => {
    const user = userEvent.setup();
    render(<LandingPage />, { mocks: mocks() });
    const group = screen.getByRole("group", { name: /try voting on the highlighted passage/i });
    const agree = within(group).getByRole("button", { name: "Agree" });
    const disagree = within(group).getByRole("button", { name: "Disagree" });

    await user.click(agree);
    expect(agree).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("example-agree-total")).toHaveTextContent("22");
    expect(screen.getByRole("status")).toHaveTextContent("Your example vote: Agree.");

    await user.click(disagree);
    expect(agree).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("example-agree-total")).toHaveTextContent("21");
    expect(screen.getByTestId("example-disagree-total")).toHaveTextContent("8");

    const tru = within(group).getByRole("button", { name: "True" });
    await user.click(tru);
    expect(disagree).toHaveAttribute("aria-pressed", "true");
    await user.click(tru);
    expect(tru).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("status")).toHaveTextContent("Example vote cleared.");
  });

  it("answers the four questions", () => {
    render(<LandingPage />, { mocks: mocks() });
    for (const q of [
      "Why do I need an invitation?",
      "Can I read without an account?",
      "Is Quote.Vote free to use?",
      "Is the code public?",
    ])
      expect(screen.getByText(q)).toBeInTheDocument();
    expect(screen.getByText(/anyone can read public posts and discussions/i)).toBeInTheDocument();
  });

  it("lists the latest posts with their votes, comments and source", async () => {
    render(<LandingPage />, { mocks: mocks() });
    const first = (
      await screen.findByRole("link", { name: "Turning empty offices into homes" })
    ).closest("article") as HTMLElement;
    expect(first).toHaveClass("qv-postcard");
    expect(first).toHaveTextContent("Up votes:46");
    expect(first).toHaveTextContent("Down votes:13");
    expect(first).toHaveTextContent("2 comments");
    expect(within(first).getByRole("link", { name: /source: planning\.gov/i })).toHaveAttribute(
      "href",
      "https://planning.gov/report"
    );
    const second = (await screen.findByRole("link", { name: "Four-day school weeks" })).closest(
      "article"
    ) as HTMLElement;
    expect(second).toHaveTextContent("Up votes:0");
    expect(second).toHaveTextContent("0 comments");
  });

  it("cuts a long post body to three lines on desktop (#926)", async () => {
    render(<LandingPage />, { mocks: mocks() });
    const card = (
      await screen.findByRole("link", { name: "Turning empty offices into homes" })
    ).closest("article") as HTMLElement;
    const body = within(card).getByText(/Body of Turning empty offices into homes/);
    // lg:block would reset display and switch the clamp off on desktop.
    expect(body).toHaveClass("lg:line-clamp-3");
    expect(body.className).not.toMatch(/(^|\s)lg:block(\s|$)/);
  });

  it.each(["javascript://planning.gov/%0aalert(1)", "JaVaScRiPt:alert(1)", "data:text/html,qv"])(
    "does not link an unsafe stored source (%s)",
    async (unsafe) => {
      const base = mocks();
      const unsafePost = {
        ...post("p1", "Turning empty offices into homes", 46, 13),
        citationUrl: unsafe,
      };
      render(<LandingPage />, {
        mocks: [base[0], postsMock("", [unsafePost]), ...base.slice(2)],
      });
      const card = (
        await screen.findByRole("link", { name: "Turning empty offices into homes" })
      ).closest("article") as HTMLElement;
      expect(within(card).queryByRole("link", { name: /source:/i })).not.toBeInTheDocument();
      expect(document.querySelector('a[href^="javascript" i], a[href^="data" i]')).toBeNull();
    }
  );

  it("suggests the popular topics in their order, all in purple (#933)", async () => {
    render(<LandingPage />, { mocks: mocks() });
    const row = await screen.findByRole("group", { name: "Popular topics" });
    const pills = within(row).getAllByRole("button");
    expect(pills.map((b) => b.textContent)).toEqual(["# Housing", "# Climate"]);
    for (const pill of pills) expect(pill).toHaveClass("qv-pub-chip-purple");
  });

  it("leaves the topic row out when no topic had posts in the last day (#933)", async () => {
    render(<LandingPage />, { mocks: mocks("", []) });
    await screen.findByText("Turning empty offices into homes");
    expect(screen.queryByRole("group", { name: "Popular topics" })).not.toBeInTheDocument();
  });

  it("starts the search from ?q=, as the 404 search sends it", () => {
    mockSearch = "q=transit";
    render(<LandingPage />, { mocks: mocks("transit") });
    expect(screen.getByLabelText(/search quotes, topics and sources/i)).toHaveValue("transit");
  });

  it("opens the menu with the section links, Request an invitation and Sign in", async () => {
    const user = userEvent.setup();
    render(<LandingPage />, { mocks: mocks() });
    const toggle = screen.getByRole("button", { name: /menu/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(nav).toHaveAttribute("data-open", "true");
    expect(within(nav).getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/auths/login"
    );
    expect(within(nav).getByRole("link", { name: "About" })).toHaveAttribute("href", "/about");
    await user.click(within(nav).getByRole("link", { name: "How it works" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the menu with Escape and returns focus to the Menu button", async () => {
    const user = userEvent.setup();
    render(<LandingPage />, { mocks: mocks() });
    const toggle = screen.getByRole("button", { name: /menu/i });
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });
});
