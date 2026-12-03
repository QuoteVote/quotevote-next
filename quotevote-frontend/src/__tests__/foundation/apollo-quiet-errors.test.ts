/**
 * An operation that shows its own error message sets `quietErrors`, so the app-wide error
 * toast doesn't repeat it (#850). Other operations still get the toast.
 */

jest.mock("sonner", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@/lib/auth-gate", () => ({ triggerAuthGate: jest.fn() }));

import { gql } from "@apollo/client";
import { toast } from "sonner";
import { createApolloClient } from "@/lib/apollo/apollo-client";

const SEND = gql`
  mutation Send {
    createMessage(message: { text: "Hi" }) {
      _id
    }
  }
`;

const originalFetch = global.fetch;

beforeEach(() => {
  jest.clearAllMocks();
  const body = {
    data: null,
    errors: [
      {
        message: "Cannot send message: a block exists between these users",
        extensions: { code: "FORBIDDEN" },
      },
    ],
  };
  global.fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-type": "application/json" }),
    text: async () => JSON.stringify(body),
    json: async () => body,
  })) as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

it("shows no app-wide toast for an operation that says its own errors", async () => {
  await createApolloClient()
    .mutate({ mutation: SEND, context: { quietErrors: true } })
    .catch(() => undefined);

  expect(toast.error).not.toHaveBeenCalled();
});

it("still shows the toast for other operations", async () => {
  await createApolloClient()
    .mutate({ mutation: SEND })
    .catch(() => undefined);

  expect(toast.error).toHaveBeenCalledWith(
    "Cannot send message: a block exists between these users"
  );
});
