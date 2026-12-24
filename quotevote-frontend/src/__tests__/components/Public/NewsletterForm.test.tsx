import { GraphQLError } from "graphql";
import userEvent from "@testing-library/user-event";
import { render, screen } from "@/__tests__/utils/test-utils";
import { NewsletterForm } from "@/components/Public/NewsletterForm";
import { SUBSCRIBE_TO_NEWSLETTER_MUTATION } from "@/graphql/mutations";

const request = {
  query: SUBSCRIBE_TO_NEWSLETTER_MUTATION,
  variables: { email: "ada@example.com", consentVersion: "2026-12-24", source: "about_page" },
};

async function submit(email: string) {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText("Email address"), email);
  await user.click(screen.getByRole("button", { name: "Subscribe" }));
}

describe("NewsletterForm (#945)", () => {
  // The consent wording is recorded by version: if this fails, add a new
  // NEWSLETTER_CONSENT_VERSION in both packages and in docs/backend/newsletter.md.
  it("shows what signing up means and links the Privacy Notice", () => {
    render(<NewsletterForm id="n" variant="desktop" />);
    expect(screen.getByLabelText("Email address")).toHaveAttribute("aria-describedby", "n-consent");
    expect(document.getElementById("n-consent")?.textContent).toBe(
      "By subscribing, you agree to receive future Quote.Vote newsletters and occasional product updates by email. You can unsubscribe at any time. See our Privacy Notice."
    );
    expect(screen.getByRole("link", { name: "Privacy Notice" })).toHaveAttribute(
      "href",
      "/privacy"
    );
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("asks a new subscriber to confirm by email", async () => {
    render(<NewsletterForm id="n" variant="desktop" />, {
      mocks: [{ request, result: { data: { subscribeToNewsletter: true } } }],
    });
    await submit(" ada@example.com ");
    expect(await screen.findByRole("status")).toHaveTextContent(/check your inbox/i);
    expect(screen.getByLabelText("Email address")).toHaveValue("");
  });

  it.each(["", "not-an-email"])("refuses the email %p without sending it", async (email) => {
    render(<NewsletterForm id="n" variant="desktop" />);
    await submit(email);
    expect(await screen.findByRole("alert")).toHaveTextContent(/email/i);
  });

  it.each([
    ["TOO_MANY_REQUESTS", "Too many requests. Please try again later."],
    ["INTERNAL_SERVER_ERROR", "Failed to submit. Please try again."],
  ])("explains a %s error", async (code, shown) => {
    const error = new GraphQLError(
      code === "TOO_MANY_REQUESTS" ? "Too many requests. Please try again later." : "secret",
      { extensions: { code } }
    );
    render(<NewsletterForm id="n" variant="desktop" />, {
      mocks: [{ request, result: { errors: [error] } }],
    });
    await submit("ada@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(shown);
    expect(screen.getByLabelText("Email address")).toHaveValue("ada@example.com");
  });
});
