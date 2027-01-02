import { render, screen, within } from "@/__tests__/utils/test-utils";
import { AboutPageContent } from "@/app/components/AboutPage/AboutPageContent";

describe("About page", () => {
  it("leads with the mission and the two ways in", () => {
    render(<AboutPageContent />);
    expect(screen.getByTestId("about-page")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /better conversations start with specific ideas/i,
      })
    ).toBeInTheDocument();
    const requestLinks = screen.getAllByRole("link", { name: /^request invite$/i });
    for (const link of requestLinks) expect(link).toHaveAttribute("href", "/auths/request-access");
    expect(screen.getByRole("link", { name: /explore discussions/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /github repository/i })).toHaveAttribute(
      "href",
      "https://github.com/QuoteVote/quotevote-next"
    );
  });

  it("shows how voting on passages works, the values and the communities", () => {
    render(<AboutPageContent />);
    expect(
      screen.getByRole("heading", { name: /structured dialogue\. better decisions\./i })
    ).toBeInTheDocument();
    // Plain up and down votes, no agree bars or percentages (updated design).
    expect(screen.getByText("↑ 56")).toBeInTheDocument();
    expect(screen.getByText("↓ 41")).toBeInTheDocument();
    expect(screen.queryByText(/% agree/)).not.toBeInTheDocument();
    for (const value of ["No ads", "No engagement algorithms", "Open source", "Everyone welcome"]) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(screen.getByRole("heading", { name: /built for every community/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Schools & universities" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Organizations & government" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Teams & Enterprise" })).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Students voting on a class trip" })
    ).toBeInTheDocument();
  });

  it("links donations and the footer to real pages", () => {
    render(<AboutPageContent />);
    expect(screen.getByRole("link", { name: /donate to quote\.vote today/i })).toHaveAttribute(
      "href",
      "https://opencollective.com/quotevote/donate"
    );
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "FAQ" })).toHaveAttribute("href", "/#faq");
    expect(screen.getByRole("link", { name: "Docs" })).toHaveAttribute("href", "/contributing");
  });

  it("offers two separate forms", () => {
    render(<AboutPageContent />);
    expect(screen.getByRole("form", { name: "Newsletter signup" })).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Contact us" })).toBeInTheDocument();
  });

  it("links the Privacy Notice next to the contact form", () => {
    render(<AboutPageContent />);
    const contact = screen.getByRole("region", { name: "Contact us" });
    expect(within(contact).getByRole("link", { name: "Privacy Notice" })).toHaveAttribute(
      "href",
      "/privacy"
    );
  });
});
