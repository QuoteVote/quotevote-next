/**
 * Terms re-acceptance (#723): a request refused with TERMS_ACCEPTANCE_REQUIRED opens the
 * prompt, keeps the member signed in and shows no error toast.
 */

jest.mock("sonner", () => ({ toast: { info: jest.fn(), error: jest.fn() } }));
jest.mock("@/lib/auth-gate", () => ({ triggerAuthGate: jest.fn() }));
jest.mock("@/lib/terms-gate", () => ({
  ...jest.requireActual("@/lib/terms-gate"),
  triggerTermsGate: jest.fn(),
}));

import { gql } from "@apollo/client";
import { toast } from "sonner";
import { triggerAuthGate } from "@/lib/auth-gate";
import { triggerTermsGate } from "@/lib/terms-gate";
import { createApolloClient } from "@/lib/apollo/apollo-client";
import { getToken, setRefreshToken, setToken } from "@/lib/auth";
import { installMemoryStorage, restoreStorage } from "../utils/memoryStorage";

const FEED = gql`
  query Feed {
    posts {
      _id
    }
  }
`;

const b64url = (value: Record<string, unknown>): string =>
  Buffer.from(JSON.stringify(value)).toString("base64").replace(/=/g, "");
const validToken = `${b64url({ alg: "HS256" })}.${b64url({
  exp: Math.floor(Date.now() / 1000) + 900,
})}.sig`;

const originalFetch = global.fetch;

beforeAll(() => installMemoryStorage());
afterAll(() => restoreStorage());
afterEach(() => {
  global.fetch = originalFetch;
});

it("opens the Terms prompt and keeps the member signed in", async () => {
  setToken(validToken);
  setRefreshToken("refresh-1");
  const body = {
    data: null,
    errors: [
      {
        message: "Please accept the updated Terms of Service to continue.",
        extensions: { code: "TERMS_ACCEPTANCE_REQUIRED" },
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

  await createApolloClient()
    .query({ query: FEED, fetchPolicy: "network-only" })
    .catch(() => undefined);

  expect(triggerTermsGate).toHaveBeenCalled();
  expect(toast.error).not.toHaveBeenCalled();
  expect(triggerAuthGate).not.toHaveBeenCalled();
  expect(getToken()).toBe(validToken);
});
