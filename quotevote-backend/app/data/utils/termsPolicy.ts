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
export const CURRENT_TERMS_VERSION = '2026-10-15';

/**
 * SHA-256 (hex) of the published Terms source text (UTF-8, including trailing
 * newline). Keep in sync with the frontend contract test when #568 lands.
 */
export const CURRENT_TERMS_HASH =
  '580e4c35fdc769eecadbc09737aba93059e869f1ff9bdf580ff46f58435bd5b0';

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
export const TERMS_REACCEPTANCE: TermsReacceptance | null = null;

/** The re-acceptance in force at `now`, or null when members aren't being asked. */
export function activeTermsReacceptance(
  policy: TermsReacceptance | null = TERMS_REACCEPTANCE,
  now: Date = new Date()
): TermsReacceptance | null {
  return policy && now.getTime() >= policy.effectiveFrom.getTime() ? policy : null;
}
