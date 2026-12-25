/**
 * The one-time email telling members about the Terms of Service and Privacy Notice that
 * take effect for them on January 24, 2027 (#568, #569).
 *
 * Goes to every finished account that isn't disabled, once per address. Members who
 * joined under the new Terms already accepted them and are left out. Before each email a
 * `policy_notice_sends` row is written, so a rerun skips everyone already sent and
 * retries only the failures. A row left `pending` means a send started and never
 * finished: it is reported, not retried, so nobody can get a second copy.
 *
 * Reports carry counts and account ids only, never addresses.
 */
import sgMail from '@sendgrid/mail';
import type { PrismaClient } from '@prisma/client';
import { CURRENT_TERMS_VERSION } from '~/data/utils/termsPolicy';
import { applySendGridMockBaseUrl, redactEmailAddresses } from '~/data/utils/send-grid-mail';
import type {
  PolicyNoticeAudience,
  PolicyNoticeEmail,
  PolicyNoticeReport,
  PolicyNoticeRunOptions,
  PolicyNoticeSender,
  RawNoticeUser,
} from '~/types/policyNotice';

/** Names this notice in `policy_notice_sends`. A later notice gets its own id. */
export const POLICY_NOTICE_ID = 'terms-privacy-2026-12-25';

/** The Terms version this notice is about. The backend must be serving it to send. */
export const NOTICE_TERMS_VERSION = '2026-12-25';

/** When the new versions apply to accounts created before they were published. */
export const EXISTING_MEMBER_EFFECTIVE_DATE = 'January 24, 2027';

/** Where members can write back. */
export const POLICY_CONTACT_EMAIL = 'admin@quote.vote';

const DEFAULT_DELAY_MS = 150;
const MAX_REASON_LENGTH = 200;
const SIMPLE_EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

type NoticePrisma = Pick<PrismaClient, 'user' | 'termsAcceptance' | 'policyNoticeSend'>;

/** The id from a raw read, which comes back as `{ $oid: '...' }`. */
function rawObjectId(value: unknown): string {
  if (value && typeof value === 'object' && '$oid' in value) {
    return String((value as { $oid: unknown }).$oid);
  }
  return String(value);
}

/** The site the links point to, without a trailing slash. Must be http(s). */
export function noticeSiteUrl(value: string | undefined): string {
  const raw = value?.trim();
  if (!raw) throw new Error('Set POLICY_NOTICE_SITE_URL or CLIENT_URL to the live site');
  const url = new URL(raw);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('The site address must start with https://');
  }
  return url.origin;
}

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The email itself, the same for every member. */
export function formatPolicyNotice(siteUrl: string): PolicyNoticeEmail {
  const terms = `${siteUrl}/terms`;
  const privacy = `${siteUrl}/privacy`;
  const subject = 'Updates to the Quote.Vote Terms of Service and Privacy Notice';
  const paragraphs = [
    'Hello,',
    'With the release of Quote.Vote 2.0, we have published an updated Terms of Service and a new Privacy Notice.',
    'The Terms of Service explain how accounts, discussions, quoting, moderation and account closure work. The Privacy Notice explains what information we collect, how we use and share it, how long we keep it, and the choices you have, including how to ask us to delete your account.',
    `For your account, both take effect on ${EXISTING_MEMBER_EFFECTIVE_DATE}. Until then, the previous versions continue to apply. The first time you sign in on or after that date, we will ask you to review and accept the updated Terms of Service.`,
  ];
  const closing = [
    `If you have questions, write to us at ${POLICY_CONTACT_EMAIL}.`,
    'You are receiving this one-time notice because you have a Quote.Vote account.',
    'The Quote.Vote team',
  ];

  const text = [
    ...paragraphs,
    `Terms of Service: ${terms}`,
    `Privacy Notice: ${privacy}`,
    ...closing,
  ].join('\n\n');

  const p = (body: string) => `<p style="margin:0 0 16px">${body}</p>`;
  const link = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="color:#1f6f4a">${escapeHtml(label)}</a>`;
  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1d2420;max-width:560px">',
    ...paragraphs.map((t) => p(escapeHtml(t))),
    p(`${link(terms, 'Read the Terms of Service')}<br>${link(privacy, 'Read the Privacy Notice')}`),
    p(
      `If you have questions, write to us at ${link(`mailto:${POLICY_CONTACT_EMAIL}`, POLICY_CONTACT_EMAIL)}.`
    ),
    p(escapeHtml(closing[1])),
    p(escapeHtml(closing[2])),
    '</div>',
  ].join('\n');

  return { subject, text, html };
}

/**
 * Who gets the notice. Disabled accounts, accounts without a usable address, second
 * accounts on the same address, members who joined under the new Terms and members
 * already sent are left out and counted.
 */
export async function policyNoticeAudience(prisma: NoticePrisma): Promise<PolicyNoticeAudience> {
  // A raw read, because a typed read of `email` fails on legacy accounts where it is null.
  // The filter matches FINISHED_SIGNUP_WHERE: `password` is stored as `hash_password`.
  const rawUsers = (await prisma.user.findRaw({
    filter: { hash_password: { $exists: true, $ne: null } },
    options: { projection: { _id: 1, email: 1, accountStatus: 1 }, sort: { _id: 1 } },
  } as never)) as unknown as RawNoticeUser[];
  const users = rawUsers.map((raw) => ({
    id: rawObjectId(raw._id),
    email: raw.email,
    accountStatus: raw.accountStatus,
  }));
  const acceptedNew = new Set(
    (
      await prisma.termsAcceptance.findMany({
        where: { termsVersion: NOTICE_TERMS_VERSION },
        select: { userId: true },
      })
    ).map((row) => row.userId)
  );
  const sends = await prisma.policyNoticeSend.findMany({
    where: { noticeId: POLICY_NOTICE_ID },
    select: { userId: true, status: true },
  });
  const sent = new Set(sends.filter((s) => s.status === 'sent').map((s) => s.userId));
  const pending = new Set(sends.filter((s) => s.status === 'pending').map((s) => s.userId));

  const audience: PolicyNoticeAudience = {
    recipients: [],
    accounts: users.length,
    disabled: 0,
    noValidEmail: 0,
    duplicateEmail: 0,
    acceptedNewTerms: 0,
    alreadySent: 0,
    unconfirmed: 0,
  };
  const seen = new Set<string>();
  for (const user of users) {
    if (user.accountStatus === 'disabled') {
      audience.disabled += 1;
      continue;
    }
    const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!SIMPLE_EMAIL.test(email)) {
      audience.noValidEmail += 1;
      continue;
    }
    if (seen.has(email)) {
      audience.duplicateEmail += 1;
      continue;
    }
    seen.add(email);
    if (acceptedNew.has(user.id)) {
      audience.acceptedNewTerms += 1;
    } else if (sent.has(user.id)) {
      audience.alreadySent += 1;
    } else if (pending.has(user.id)) {
      audience.unconfirmed += 1;
    } else {
      audience.recipients.push({ userId: user.id, email });
    }
  }
  return audience;
}

/** A failure reason that is safe to print: no addresses, one line, short. */
export function noticeFailureReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const cleaned = redactEmailAddresses(raw).replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'unknown error';
  return cleaned.length > MAX_REASON_LENGTH
    ? `${cleaned.slice(0, MAX_REASON_LENGTH - 1)}…`
    : cleaned;
}

type SendMail = (message: Parameters<typeof sgMail.send>[0]) => Promise<unknown>;

/**
 * Sends the notice through SendGrid with only `SENDGRID_API_KEY` and
 * `SENDGRID_SENDER_EMAIL`, so it runs from a one-off job without the API's other
 * settings. Replies go to the contact address. A provider error becomes a failed send.
 */
export function policyNoticeSender(
  email: PolicyNoticeEmail,
  env: NodeJS.ProcessEnv = process.env,
  send: SendMail = (message) => sgMail.send(message)
): PolicyNoticeSender {
  const apiKey = env.SENDGRID_API_KEY?.trim();
  const sender = env.SENDGRID_SENDER_EMAIL?.trim();
  if (!apiKey || !sender) {
    throw new Error('Set SENDGRID_API_KEY and SENDGRID_SENDER_EMAIL to send the notice');
  }
  sgMail.setApiKey(apiKey);
  applySendGridMockBaseUrl();
  return async (recipient) => {
    try {
      await send({
        from: `Team Quote.Vote <${sender}>`,
        replyTo: POLICY_CONTACT_EMAIL,
        subject: email.subject,
        text: email.text,
        html: email.html,
        personalizations: [{ to: [{ email: recipient.email }] }],
      } as Parameters<typeof sgMail.send>[0]);
      return { success: true };
    } catch (err) {
      return { success: false, error: noticeFailureReason(err) };
    }
  };
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Dry run: works out the audience and sends nothing. Send: emails each recipient in
 * turn, up to `limit`, recording each one before and after it goes out.
 */
export async function runPolicyNotice(
  prisma: NoticePrisma,
  send: PolicyNoticeSender,
  options: PolicyNoticeRunOptions
): Promise<PolicyNoticeReport> {
  const now = options.now ?? (() => new Date());
  const sleep = options.sleep ?? defaultSleep;
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS;
  const termsVersion = options.currentTermsVersion ?? CURRENT_TERMS_VERSION;
  if (options.mode === 'send' && termsVersion !== NOTICE_TERMS_VERSION) {
    throw new Error(
      `This backend serves Terms ${termsVersion}; deploy the ${NOTICE_TERMS_VERSION} Terms before sending`
    );
  }
  const startedAt = now();
  const { recipients, ...counts } = await policyNoticeAudience(prisma);
  const limit =
    options.limit !== undefined && options.limit >= 0 ? options.limit : recipients.length;
  const batch = options.mode === 'send' ? recipients.slice(0, limit) : [];

  const report: PolicyNoticeReport = {
    noticeId: POLICY_NOTICE_ID,
    mode: options.mode,
    termsVersion,
    startedAt,
    finishedAt: startedAt,
    audience: { ...counts, toSend: recipients.length },
    attempted: 0,
    sent: 0,
    failed: [],
    remaining: recipients.length - batch.length,
  };

  for (const [index, recipient] of batch.entries()) {
    const key = { noticeId: POLICY_NOTICE_ID, userId: recipient.userId };
    await prisma.policyNoticeSend.upsert({
      where: { noticeId_userId: key },
      create: { ...key, status: 'pending' },
      update: { status: 'pending', error: null },
    });
    report.attempted += 1;
    let outcome: { success: boolean; error?: string };
    try {
      outcome = await send(recipient);
    } catch (err) {
      outcome = { success: false, error: noticeFailureReason(err) };
    }
    if (outcome.success) {
      await prisma.policyNoticeSend.update({
        where: { noticeId_userId: key },
        data: { status: 'sent', error: null },
      });
      report.sent += 1;
    } else {
      const reason = noticeFailureReason(outcome.error);
      await prisma.policyNoticeSend.update({
        where: { noticeId_userId: key },
        data: { status: 'failed', error: reason },
      });
      report.failed.push({ userId: recipient.userId, reason });
    }
    if (index < batch.length - 1 && delayMs > 0) await sleep(delayMs);
  }

  report.finishedAt = now();
  return report;
}

/** The report as printed lines. */
export function formatPolicyNoticeReport(report: PolicyNoticeReport): string[] {
  const a = report.audience;
  const lines = [
    `Policy notice ${report.noticeId} (${report.mode})`,
    report.termsVersion === NOTICE_TERMS_VERSION
      ? `Terms on this backend: ${report.termsVersion}`
      : `Terms on this backend: ${report.termsVersion}, not ${NOTICE_TERMS_VERSION}: sending is blocked until it is deployed`,
    `Started ${report.startedAt.toISOString()}, finished ${report.finishedAt.toISOString()}`,
    `Finished accounts: ${a.accounts}`,
    `Left out: ${a.disabled} disabled, ${a.noValidEmail} without a usable address, ${a.duplicateEmail} sharing an address, ${a.acceptedNewTerms} joined under the new Terms`,
    `Already sent: ${a.alreadySent}`,
    `Started but not confirmed: ${a.unconfirmed}${a.unconfirmed > 0 ? ' (check these before retrying)' : ''}`,
    `To send: ${a.toSend}`,
  ];
  if (report.mode === 'send') {
    lines.push(
      `Attempted: ${report.attempted}, sent: ${report.sent}, failed: ${report.failed.length}, left for the next run: ${report.remaining}`
    );
    for (const f of report.failed) lines.push(`  failed ${f.userId}: ${f.reason}`);
  }
  return lines;
}
