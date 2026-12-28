/**
 * Mirror of CURRENT_TERMS_VERSION in quotevote-backend/app/data/utils/termsPolicy.ts.
 * completeSignup rejects any other value, so bump both together when the Terms change.
 */
export const CURRENT_TERMS_VERSION = "2026-12-25";

/**
 * SHA-256 of the published Terms source, `src/app/terms/page.tsx`, as it is saved.
 * Mirrors CURRENT_TERMS_HASH in the backend. Any change to that file, even formatting,
 * changes the hash: `termsVersion.test.ts` fails until both packages are updated.
 */
export const CURRENT_TERMS_HASH =
  "21ebc2833d95c4d9dde16918137cbb258963eb9ed0d8fe9d6ae84c7b3e370b3a";
