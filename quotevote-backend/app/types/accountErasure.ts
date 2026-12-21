/** Counts from erasing a closed account's reputation and invitation links (#944). */
export interface ReputationErasureReport {
  /** False for a dry run: the counts are what would change. */
  write: boolean;
  /** Whether the account itself still exists. */
  accountFound: boolean;
  /** Stored reputation rows for the account, in the old (`_userId`) or new (`userId`) shape. */
  storedScores: number;
  /** 1 when the account still has a reputation embedded on its own record. */
  embeddedScores: number;
  /** Invites this account accepted, linked by account (their link and email are removed). */
  acceptedInvites: number;
  /** Older accepted invites with no account link, matched only by the account's email address. Their email is removed; nothing is linked. */
  unlinkedAcceptedInvites: number;
  /** Pending invites addressed to the account's email address (cancelled, email removed). */
  pendingInvitesReceived: number;
  /** Invites this account sent (sender link removed). */
  invitesSent: number;
  /** Of those, the ones still pending (cancelled, email removed). */
  pendingInvitesSent: number;
  /** Members who invited this account and have a stored score to refresh without it. */
  invitersRefreshed: number;
}

export interface ReputationErasureOptions {
  /** Make the changes. Without it, only counts are returned. */
  write?: boolean;
  /**
   * The account's email address, needed once the account record is gone (a later run, or a
   * replay after a restore). Read from the account when it still exists.
   */
  email?: string;
}
