import { GraphQLError } from "graphql";
import userEvent from "@testing-library/user-event";
import { render, screen } from "@/__tests__/utils/test-utils";
import { ContactForm } from "@/components/Public/ContactForm";
import { SEND_CONTACT_MESSAGE_MUTATION } from "@/graphql/mutations";

const request = {
  query: SEND_CONTACT_MESSAGE_MUTATION,
  variables: { email: "ada@example.com", message: "Hello there" },
};

async function submit(email: string, message: string) {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText("Email address"), email);
  if (message) await user.type(screen.getByLabelText("Message"), message);
  await user.click(screen.getByRole("button", { name: "Send message" }));
}

describe("ContactForm (#945)", () => {
  it("sends the email and message, then clears the form", async () => {
    render(<ContactForm id="c" />, {
      mocks: [{ request, result: { data: { sendContactMessage: true } } }],
    });
    await submit("ada@example.com", "  Hello there ");
    expect(await screen.findByRole("status")).toHaveTextContent(/your message was sent/i);
    expect(screen.getByLabelText("Message")).toHaveValue("");
  });

  it("requires a valid email and a message that isn't blank", async () => {
    render(<ContactForm id="c" />);
    await submit("nope", "   ");
    expect(await screen.findByText("Please enter a valid email address")).toBeInTheDocument();
    expect(screen.getByText("Please enter a message")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it.each([
    ["EMAIL_NOT_SENT", "down", /couldn’t send your message/i],
    ["TOO_MANY_REQUESTS", "Too many requests.", /too many requests/i],
  ])("keeps the message after a %s error", async (code, message, shown) => {
    render(<ContactForm id="c" />, {
      mocks: [
        { request, result: { errors: [new GraphQLError(message, { extensions: { code } })] } },
      ],
    });
    await submit("ada@example.com", "Hello there");
    expect(await screen.findByRole("alert")).toHaveTextContent(shown);
    expect(screen.getByLabelText("Message")).toHaveValue("Hello there");
  });
});
