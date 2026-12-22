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
  "0eb9ef1018240abce3273bbec5b9178694e7ec80ac9b53560d1fa0d0b490d35a";
