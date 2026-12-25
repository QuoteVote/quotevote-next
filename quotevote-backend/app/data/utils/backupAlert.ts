import sgMail from '@sendgrid/mail';
import { applySendGridMockBaseUrl } from '~/data/utils/send-grid-mail';
import type { BackupAlertEmail, BackupAlertResult, BackupFailure } from '~/types/databaseBackup';

/** Longest reason an alert carries; the job's own log has the rest. */
const MAX_REASON_LENGTH = 300;

const SIMPLE_EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/**
 * Who gets the alert: `BACKUP_ALERT_EMAILS`, a comma-separated list. Anything that isn't a
 * plain address is dropped, and duplicates are removed.
 */
export function backupAlertRecipients(value: string | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  for (const part of value.split(',')) {
    const address = part.trim();
    if (SIMPLE_EMAIL.test(address)) seen.add(address.toLowerCase());
  }
  return [...seen];
}

/**
 * The failure reason, safe to email: connection strings, `user:password@` pairs and
 * `key=value` secrets are replaced, line breaks collapse to spaces, and it's cut short.
 */
export function backupFailureReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'unknown error';
  const cleaned = raw
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, '<database address>')
    .replace(/\b[^\s:/@]+:[^\s@/]+@/g, '<credentials>@')
    .replace(/\b(passphrase|password|secret|token|key)\s*[=:]\s*\S+/gi, '$1=<hidden>')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'unknown error';
  return cleaned.length > MAX_REASON_LENGTH
    ? `${cleaned.slice(0, MAX_REASON_LENGTH - 1)}…`
    : cleaned;
}

/** The alert's subject and plain-text body: the time, the database and the reason. */
export function formatBackupAlert(failure: BackupFailure): BackupAlertEmail {
  return {
    subject: `Quote.Vote backup failed: ${failure.database}`,
    text: [
      `The scheduled backup of ${failure.database} failed.`,
      '',
      `Started: ${failure.startedAt.toISOString()}`,
      `Reason: ${failure.reason}`,
      '',
      "Don't rely on anything this run wrote. Earlier backups were not removed.",
      "The backup job's log has the full output.",
    ].join('\n'),
  };
}

type SendAlert = (message: Parameters<typeof sgMail.send>[0]) => Promise<unknown>;

/**
 * Emails the maintainers in `BACKUP_ALERT_EMAILS` that a backup failed. Needs
 * `SENDGRID_API_KEY` and `SENDGRID_SENDER_EMAIL`; without them, or without recipients, it
 * sends nothing and says so. Never throws.
 */
export async function sendBackupFailureAlert(
  failure: BackupFailure,
  env: NodeJS.ProcessEnv = process.env,
  send: SendAlert = (message) => sgMail.send(message)
): Promise<BackupAlertResult> {
  const recipients = backupAlertRecipients(env.BACKUP_ALERT_EMAILS);
  const apiKey = env.SENDGRID_API_KEY?.trim();
  const sender = env.SENDGRID_SENDER_EMAIL?.trim();
  if (recipients.length === 0 || !apiKey || !sender) return 'not-configured';

  const { subject, text } = formatBackupAlert(failure);
  try {
    sgMail.setApiKey(apiKey);
    applySendGridMockBaseUrl();
    // One message per address, so maintainers don't see each other's addresses.
    await send({
      from: `Quote.Vote backups <${sender}>`,
      subject,
      text,
      personalizations: recipients.map((to) => ({ to: [{ email: to }] })),
    } as Parameters<typeof sgMail.send>[0]);
    return 'sent';
  } catch {
    return 'failed';
  }
}
