import { CombinedGraphQLErrors } from "@apollo/client/errors";

const SHOWN_CODES: ReadonlySet<unknown> = new Set(["BAD_USER_INPUT", "TOO_MANY_REQUESTS"]);

/** True when the backend refused what was sent, so sending it again can't work. */
export function isRefusedInput(error: unknown): boolean {
  return (
    CombinedGraphQLErrors.is(error) &&
    error.errors.some((e) => e.extensions?.code === "BAD_USER_INPUT")
  );
}

/** The backend's message when it was written for the visitor, otherwise `fallback`. */
export function publicFormError(error: unknown, fallback: string): string {
  if (!CombinedGraphQLErrors.is(error)) return fallback;
  return error.errors.find((e) => SHOWN_CODES.has(e.extensions?.code))?.message ?? fallback;
}
