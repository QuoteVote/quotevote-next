/**
 * `/` is served by two routes (#87): visitors get the static landing route, rendered on the
 * server so its content is in the HTML, and members get `/`, whose feed renders in the
 * browser from their session. The proxy picks one (see proxy.test.ts).
 */

import { renderToString } from "react-dom/server.node";
import { AllTheProviders, render, screen } from "../utils/test-utils";
import LandingRoute from "@/app/landing/page";
import RootPage from "@/app/page";
import { useAppStore } from "@/store";

// On a static page, Next.js renders a boundary whose content reads the address in the
// browser only; on the server it stops there, which this stands in for.
let staticRender = false;
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => "/",
  useSearchParams: () => {
    if (staticRender) throw new Error("Rendered in the browser only");
    return new URLSearchParams("");
  },
}));

const signIn = () =>
  useAppStore.getState().setUserData({ _id: "member-1", id: "member-1", username: "member" });

const serverHtml = (page: React.ReactElement) =>
  renderToString(<AllTheProviders>{page}</AllTheProviders>);

describe("Home routes (#87)", () => {
  beforeEach(() => {
    staticRender = true;
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    staticRender = false;
    jest.restoreAllMocks();
    useAppStore.getState().logout();
  });

  it("puts the landing page in the visitor's HTML: hero, sections and the feed's heading", () => {
    const html = serverHtml(<LandingRoute />);

    expect(html).toContain('data-testid="landing-page"');
    expect(html).toContain('id="hero-title"');
    expect(html).toContain('id="feed"');
    expect(html).toContain("Latest quotes");
    expect(html).toContain('fetchPriority="high"');
  });

  it("renders the landing page on the server even when the store has a member", () => {
    // The server can't see the browser's session: the route decides, not the store.
    signIn();
    expect(serverHtml(<LandingRoute />)).toContain('data-testid="landing-page"');
  });

  it("keeps the members' / as the placeholder on the server, never the landing page", () => {
    signIn();
    const html = serverHtml(<RootPage />);

    expect(html).not.toContain('data-testid="landing-page"');
    expect(html).toContain("animate-pulse");
  });

  it("renders the members' / in the browser: the feed for a member", async () => {
    staticRender = false;
    signIn();
    render(<RootPage />);
    expect(await screen.findByTestId("authenticated-directory")).toBeInTheDocument();
  });
});
