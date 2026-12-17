/** Options for the email-shaped username fix (#942). */
export interface EmailUsernameRunOptions {
  /** Without it, nothing is changed and only the count is reported. */
  write?: boolean;
  /** Random bytes for new usernames; tests pass a fixed source. */
  random?: (size: number) => Buffer;
}

/** Counts only: never ids, usernames or addresses. */
export interface EmailUsernameReport {
  write: boolean;
  affected: number;
  renamed: number;
  namesReplaced: number;
  skipped: number;
  messagesUpdated: number;
}
