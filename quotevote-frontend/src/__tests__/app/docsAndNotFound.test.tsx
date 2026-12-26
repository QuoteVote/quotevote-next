import { render, screen, within } from "@/__tests__/utils/test-utils";
import NotFound from "@/app/not-found";
import ContributingPage from "@/app/contributing/page";
import TermsPage from "@/app/terms/page";
import PrivacyPage from "@/app/privacy/page";

beforeAll(() => {
  // jsdom has no IntersectionObserver; the contents list only needs it to highlight.
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
});

describe("Documents", () => {
  it("marks the current document and numbers its sections in the contents", () => {
    render(<ContributingPage />);
    expect(screen.getByRole("link", { name: "Contributing" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "1. Where the code lives" })
    ).toBeInTheDocument();
    const toc = screen.getByRole("complementary", { name: "On this page" });
    expect(within(toc).getByRole("link", { name: "1. Where the code lives" })).toHaveAttribute(
      "href",
      "#code"
    );
    expect(within(toc).getAllByRole("link")).toHaveLength(4);
  });

  const TERMS = [
    "Eligibility and Accounts",
    "Participating in Discussions",
    "Your Content and Ownership",
    "Quoting and Third-Party Material",
    "Moderation and Community Standards",
    "Copyright Complaints and DMCA Policy",
    "Account Closure and Data Requests",
    "Service Availability and Changes",
    "Open-Source Software and Intellectual Property",
    "External Links and Third-Party Services",
    "Disclaimers",
    "Limitation of Liability",
    "Your Responsibility for Claims About Your Content",
    "Paid Services",
    "Termination",
    "Changes to These Terms",
    "Governing Law, Disputes, and General Provisions",
    "Contact",
  ];

  const PRIVACY = [
    "Information We Collect",
    "How We Use Information",
    "Public Information and Discussions",
    "Direct Messages and Private Communications",
    "Moderation Reports",
    "Cookies, Browser Storage, and Do Not Track",
    "Third-Party Service Providers",
    "Sharing and Disclosure",
    "Law Enforcement and Legal Requests",
    "Data Retention",
    "Account Closure and Deletion",
    "Your Privacy Rights and Choices",
    "Information Security",
    "Children's Privacy",
    "International Participation",
    "Open Source, Solid Pods, and Data Portability",
    "Other Quote.Vote Deployments",
    "Changes to This Privacy Notice",
    "Contact",
  ];

  it.each([
    ["Terms of Service", TermsPage, TERMS],
    ["Privacy Notice", PrivacyPage, PRIVACY],
  ])("publishes the %s with every numbered section, in order", (title, Page, sections) => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText("Effective December 25, 2026")).toBeInTheDocument();
    expect(
      screen.getByText(
        "For accounts created before December 25, 2026, this version takes effect on January 24, 2027. Until then, the previous version continues to apply."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: title })).toHaveAttribute("aria-current", "page");
    const numbered = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent)
      .filter((t) => /^\d+\. /.test(t ?? ""));
    expect(numbered).toEqual(sections.map((s, i) => `${i + 1}. ${s}`));
    expect(screen.queryByText(/To be established|\[[A-Z ]+\]/)).not.toBeInTheDocument();
  });

  it("links the Terms and the Privacy Notice to each other", () => {
    const { unmount } = render(<TermsPage />);
    const main = screen.getByRole("main");
    expect(within(main).getByRole("link", { name: "Privacy Notice" })).toHaveAttribute(
      "href",
      "/privacy"
    );
    unmount();
    render(<PrivacyPage />);
    expect(
      within(screen.getByRole("main")).getAllByRole("link", { name: "Terms of Service" })[0]
    ).toHaveAttribute("href", "/terms");
  });
});

describe("404", () => {
  it("says the page wasn't found and offers search and three ways on", () => {
    render(<NotFound />);
    expect(screen.getByRole("img", { name: "404" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /we couldn’t find that page/i })
    ).toBeInTheDocument();
    const search = screen.getByRole("search");
    expect(search).toHaveAttribute("action", "/");
    expect(within(search).getByLabelText(/search quotes, people and topics/i)).toHaveAttribute(
      "name",
      "q"
    );
    expect(screen.getByRole("link", { name: /latest quotes/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /about quote\.vote/i })).toHaveAttribute(
      "href",
      "/about"
    );
    expect(screen.getByRole("link", { name: /request an invite/i })).toHaveAttribute(
      "href",
      "/auths/request-access"
    );
  });
});
