/**
 * Newsletter subscriptions with double opt-in (#945).
 *
 * A signup is `pending` until the address confirms it. An address that withdrew stays
 * `unsubscribed` when someone submits it again, and only its owner opening a new
 * confirmation link turns it back on. See docs/backend/newsletter.md.
 */
import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import type {
  NewsletterConfirmation,
  NewsletterOptIn,
  NewsletterPrisma,
  NewsletterRecipientWhere,
} from '~/types/newsletter';

export const NEWSLETTER_PURPOSE = 'newsletter_and_product_updates';

/**
 * Versions of the consent wording shown at signup. The wording itself is in
 * docs/backend/newsletter.md and the frontend's NewsletterForm; changing it needs a new
 * version here and there.
 */
export const NEWSLETTER_CONSENT_VERSIONS: ReadonlySet<string> = new Set(['2026-12-24']);
export const NEWSLETTER_SOURCES: ReadonlySet<string> = new Set(['about_page']);

export const CONFIRM_TTL_DAYS = 7;
const CONFIRM_TTL_MS = CONFIRM_TTL_DAYS * 24 * 60 * 60 * 1000;

const newToken = (): string => crypto.randomBytes(32).toString('base64url');
const hashToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');

/**
 * Records an opt-in and returns what its confirmation email needs, or null when there is
 * nothing to confirm because the address is already subscribed. Callers must answer the
 * visitor the same way in both cases.
 */
export async function recordNewsletterOptIn(
  prisma: NewsletterPrisma,
  { email, consentVersion, source }: NewsletterOptIn,
  now = new Date()
): Promise<NewsletterConfirmation | null> {
  const confirmToken = newToken();
  const optIn = {
    purpose: NEWSLETTER_PURPOSE,
    consentVersion,
    source,
    optedInAt: now,
    confirmTokenHash: hashToken(confirmToken),
    confirmExpiresAt: new Date(now.getTime() + CONFIRM_TTL_MS),
  };

  const existing = await prisma.newsletterSubscriber.findUnique({
    where: { email },
    select: { id: true, unsubscribeToken: true },
  });
  if (existing) {
    // The status isn't touched: a withdrawn address stays withdrawn until it confirms.
    const { count } = await prisma.newsletterSubscriber.updateMany({
      where: { id: existing.id, status: { not: 'subscribed' } },
      data: optIn,
    });
    return count > 0 ? { confirmToken, unsubscribeToken: existing.unsubscribeToken } : null;
  }

  const unsubscribeToken = newToken();
  try {
    await prisma.newsletterSubscriber.create({ data: { email, unsubscribeToken, ...optIn } });
  } catch (err) {
    // The same address was submitted at the same moment; that request sends the email.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return null;
    throw err;
  }
  return { confirmToken, unsubscribeToken };
}

/** Uses up a confirmation token. False when it is unknown, expired or already used. */
export async function confirmNewsletterOptIn(
  prisma: NewsletterPrisma,
  token: string,
  now = new Date()
): Promise<boolean> {
  if (!token) return false;
  // One conditional update, so a token can't be used twice.
  const { count } = await prisma.newsletterSubscriber.updateMany({
    where: { confirmTokenHash: hashToken(token), confirmExpiresAt: { gt: now } },
    data: {
      status: 'subscribed',
      confirmedAt: now,
      confirmTokenHash: null,
      confirmExpiresAt: null,
    },
  });
  return count > 0;
}

/**
 * Withdraws the subscription a link belongs to and cancels any open confirmation. Safe to
 * repeat: the first withdrawal's time is kept. False when the link is unknown.
 */
export async function withdrawNewsletterOptIn(
  prisma: NewsletterPrisma,
  token: string,
  now = new Date()
): Promise<boolean> {
  if (!token) return false;
  const subscriber = await prisma.newsletterSubscriber.findUnique({
    where: { unsubscribeToken: token },
    select: { id: true },
  });
  if (!subscriber) return false;
  const cancelConfirmation = { confirmTokenHash: null, confirmExpiresAt: null };
  const { count } = await prisma.newsletterSubscriber.updateMany({
    where: { id: subscriber.id, status: { not: 'unsubscribed' } },
    data: { status: 'unsubscribed', unsubscribedAt: now, ...cancelConfirmation },
  });
  if (count === 0) {
    await prisma.newsletterSubscriber.updateMany({
      where: { id: subscriber.id },
      data: cancelConfirmation,
    });
  }
  return true;
}

/**
 * The only addresses a newsletter or product update may go to. Every future send must
 * select its recipients with this, at send time.
 */
export const NEWSLETTER_RECIPIENT_WHERE: NewsletterRecipientWhere = {
  status: 'subscribed',
  confirmedAt: { not: null },
  purpose: NEWSLETTER_PURPOSE,
};

/**
 * Links carry the token after `#`, which browsers don't send to the server, so it stays out
 * of access logs and referrers.
 */
const newsletterUrl = (clientUrl: string, page: string, token: string): string =>
  `${clientUrl.replace(/\/$/, '')}/newsletter/${page}#token=${token}`;

export const newsletterConfirmUrl = (clientUrl: string, token: string): string =>
  newsletterUrl(clientUrl, 'confirm', token);

export const newsletterUnsubscribeUrl = (clientUrl: string, token: string): string =>
  newsletterUrl(clientUrl, 'unsubscribe', token);
