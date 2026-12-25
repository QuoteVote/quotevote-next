/** The one-time policy notice email (#568, #569). */
export interface PolicyNoticeEmail {
  subject: string;
  text: string;
  html: string;
}

/** A member the notice goes to. Kept in memory only; reports never include it. */
export interface PolicyNoticeRecipient {
  userId: string;
  email: string;
}

/** Who the notice goes to, and why the rest are left out. Counts only. */
export interface PolicyNoticeAudience {
  recipients: PolicyNoticeRecipient[];
  /** Finished accounts looked at. */
  accounts: number;
  disabled: number;
  noValidEmail: number;
  /** A second account with an address already on the list gets no second copy. */
  duplicateEmail: number;
  /** Joined under the new Terms, so they have already read them. */
  acceptedNewTerms: number;
  alreadySent: number;
  /** A send started but never finished; check these by hand before retrying. */
  unconfirmed: number;
}

export type PolicyNoticeMode = 'dry-run' | 'send';

export interface PolicyNoticeRunOptions {
  mode: PolicyNoticeMode;
  /** Most emails this run sends; the rest wait for the next run. */
  limit?: number;
  /** Pause between emails, in milliseconds. */
  delayMs?: number;
  /** The Terms version the backend serves; defaults to the live constant. */
  currentTermsVersion?: string;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
}

/** Sends one email; resolves false or throws when it wasn't accepted. */
export type PolicyNoticeSender = (
  recipient: PolicyNoticeRecipient
) => Promise<{ success: boolean; error?: string }>;

/** What a run did. Failures name the account id, never the address. */
export interface PolicyNoticeReport {
  noticeId: string;
  mode: PolicyNoticeMode;
  /** The Terms version the backend served for this run. */
  termsVersion: string;
  startedAt: Date;
  finishedAt: Date;
  audience: Omit<PolicyNoticeAudience, 'recipients'> & { toSend: number };
  attempted: number;
  sent: number;
  failed: Array<{ userId: string; reason: string }>;
  /** Left for the next run because of `limit`. */
  remaining: number;
}

/** A member as the notice's raw read returns it: legacy fields can be missing or null. */
export interface RawNoticeUser {
  _id: unknown;
  email?: unknown;
  accountStatus?: unknown;
}
