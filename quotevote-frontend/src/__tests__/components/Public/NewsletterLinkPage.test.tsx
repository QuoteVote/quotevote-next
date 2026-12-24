import { GraphQLError } from "graphql";
import userEvent from "@testing-library/user-event";
import { render, screen } from "@/__tests__/utils/test-utils";
import { NewsletterLinkPage } from "@/components/Public/NewsletterLinkPage";
import {
  CONFIRM_NEWSLETTER_SUBSCRIPTION_MUTATION,
  UNSUBSCRIBE_FROM_NEWSLETTER_MUTATION,
} from "@/graphql/mutations";

const variables = { token: "abc" };

describe("NewsletterLinkPage (#945)", () => {
  beforeEach(() => {
    window.location.hash = "#token=abc";
  });
  afterEach(() => {
    window.location.hash = "";
  });

  it("confirms only when the button is pressed, so mail scanners can't", async () => {
    const result = jest.fn(() => ({ data: { confirmNewsletterSubscription: true } }));
    render(<NewsletterLinkPage action="confirm" />, {
      mocks: [{ request: { query: CONFIRM_NEWSLETTER_SUBSCRIPTION_MUTATION, variables }, result }],
    });
    expect(screen.getByRole("heading", { name: "Confirm your signup" })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(result).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Confirm signup" }));
    expect(await screen.findByRole("heading", { name: "You’re subscribed" })).toBeInTheDocument();
    expect(result).toHaveBeenCalledTimes(1);
  });

  it("unsubscribes without signing in", async () => {
    render(<NewsletterLinkPage action="unsubscribe" />, {
      mocks: [
        {
          request: { query: UNSUBSCRIBE_FROM_NEWSLETTER_MUTATION, variables },
          result: { data: { unsubscribeFromNewsletter: true } },
        },
      ],
    });
    await userEvent.click(screen.getByRole("button", { name: "Unsubscribe" }));
    expect(await screen.findByRole("heading", { name: "You’re unsubscribed" })).toBeInTheDocument();
  });

  it("explains a link that was already used", async () => {
    const message = "This confirmation link has expired or has already been used";
    render(<NewsletterLinkPage action="confirm" />, {
      mocks: [
        {
          request: { query: CONFIRM_NEWSLETTER_SUBSCRIPTION_MUTATION, variables },
          result: {
            errors: [new GraphQLError(message, { extensions: { code: "BAD_USER_INPUT" } })],
          },
        },
      ],
    });
    await userEvent.click(screen.getByRole("button", { name: "Confirm signup" }));
    expect(await screen.findByText(`${message}.`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm signup" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign up again" })).toHaveAttribute("href", "/about");
  });

  it("says so when the link has no token", () => {
    window.location.hash = "";
    render(<NewsletterLinkPage action="confirm" />);
    expect(screen.getByRole("heading", { name: "Invalid Link" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
