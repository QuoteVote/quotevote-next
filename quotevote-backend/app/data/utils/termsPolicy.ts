/**
 * Authoritative Terms of Service version and content digest.
 *
 * The backend owns the current version identifier and SHA-256 hash of the
 * published Terms source. Clients must send this version at signup; the server
 * rejects stale or forged values and stores these constants (never client time
 * or client-supplied hash).
 *
 * When the published Terms text changes (with #568), bump CURRENT_TERMS_VERSION
 * and CURRENT_TERMS_HASH together with the matching frontend policy mirror.
 *
 * @see https://github.com/QuoteVote/quotevote-next/issues/573
 */

/** Effective-date style version string for the current published Terms. */
export const CURRENT_TERMS_VERSION = '2026-12-25';

/**
 * SHA-256 (hex) of the published Terms source, quotevote-frontend/src/app/terms/page.tsx
 * as saved. The frontend's termsVersion.test.ts checks both packages against it.
 */
export const CURRENT_TERMS_HASH =
  '6df7c91dfece9b0af76b6d3c5f5f64272193c7dee4a667c35d4485ec0e1af669';

/**
 * Returns true when the client-submitted version matches the current policy.
 */
export function isCurrentTermsVersion(version: unknown): version is string {
  return typeof version === 'string' && version === CURRENT_TERMS_VERSION;
}

/** Terms every member must have accepted from a set date (#723). */
export interface TermsReacceptance {
  /** The oldest Terms version that still counts. Acceptances of it or later pass. */
  version: string;
  /** When it takes effect. Nothing changes before this. */
  effectiveFrom: Date;
}

/**
 * Re-acceptance for material Terms changes (#723). Null means members are not asked
 * again, so an editorial change can bump CURRENT_TERMS_VERSION without prompting anyone.
 *
 * For a material change: publish the new Terms, bump CURRENT_TERMS_VERSION, then set
 * this to that version and an effective date at least 30 days after the notice.
 */
export const TERMS_REACCEPTANCE: TermsReacceptance | null = {
  version: '2026-12-25',
  // The pages and the notice email say the new Terms apply to existing accounts from
  // January 30, 2027, at least 30 days after the email. Noon UTC is already January 30 in
  // every time zone from UTC-12, so nobody is asked a day early.
  effectiveFrom: new Date('2027-01-30T12:00:00Z'),
};

/** The re-acceptance in force at `now`, or null when members aren't being asked. */
export function activeTermsReacceptance(
  policy: TermsReacceptance | null = TERMS_REACCEPTANCE,
  now: Date = new Date()
): TermsReacceptance | null {
  return policy && now.getTime() >= policy.effectiveFrom.getTime() ? policy : null;
}
