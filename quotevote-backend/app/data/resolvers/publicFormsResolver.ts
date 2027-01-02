/**
 * The About page's two forms (#945): newsletter signup and contact. They are independent of
 * each other and of accounts and invites. The contact form stores nothing.
 */
import crypto from 'crypto';
import { GraphQLError } from 'graphql';
import {
  CONFIRM_TTL_DAYS,
  NEWSLETTER_CONSENT_VERSIONS,
  NEWSLETTER_SOURCES,
  confirmNewsletterOptIn,
  newsletterConfirmUrl,
  newsletterUnsubscribeUrl,
  recordNewsletterOptIn,
  withdrawNewsletterOptIn,
} from '~/data/utils/newsletter';
import { buildNewsletterConfirmEmail } from '~/data/utils/newsletterConfirmEmail';
import { DAY_MS, badInput, enforceRateLimit, trySend, validEmail } from '~/data/utils/publicForms';
import { logger } from '~/data/utils/logger';
import { checkRateLimit, resetRateLimit } from '~/data/utils/rateLimiter';
import { visitorIp } from '~/data/utils/trustProxy';
import { trimPrismaMessage } from '~/lib/errorTracking';
import type { GraphQLContext } from '~/types/graphql';

const CONTACT_RECIPIENT = 'admin@quote.vote';
export const MAX_CONTACT_MESSAGE_LENGTH = 5000;

/** Per address and per visitor per hour. The visitor cap leaves room for shared networks. */
const SIGNUPS_PER_EMAIL_PER_HOUR = 3;
const SIGNUPS_PER_IP_PER_HOUR = 30;
const MESSAGES_PER_EMAIL_PER_HOUR = 5;
const MESSAGES_PER_IP_PER_HOUR = 10;
/** Anyone can type in someone else's address, so an inbox gets few of these. */
const CONFIRM_EMAILS_PER_DAY = 1;
const CONFIRM_EMAIL_ACTION = 'newsletterConfirmEmail';

/** Open and click tracking rewrites links and records who read what, so it stays off. */
const NO_TRACKING = {
  clickTracking: { enable: false, enableText: false },
  openTracking: { enable: false },
};

const INVALID_CONFIRM_LINK = 'This confirmation link has expired or has already been used';
const INVALID_UNSUBSCRIBE_LINK = 'This unsubscribe link is not valid';

/** Counts are stored under this key, so it holds a digest rather than the address. */
const emailKey = (email: string): string =>
  `email:${crypto.createHash('sha256').update(email).digest('hex')}`;

/** Takes the address's confirmation email for the day. False when it is already used. */
async function claimConfirmEmail(context: GraphQLContext, email: string): Promise<boolean> {
  try {
    return await checkRateLimit(
      context.prisma,
      emailKey(email),
      CONFIRM_EMAIL_ACTION,
      CONFIRM_EMAILS_PER_DAY,
      DAY_MS
    );
  } catch {
    return false;
  }
}

/** Gives the day's email back when it didn't go out, so the visitor can try again. */
async function releaseConfirmEmail(context: GraphQLContext, email: string): Promise<void> {
  try {
    await resetRateLimit(context.prisma, emailKey(email), CONFIRM_EMAIL_ACTION);
  } catch (err) {
    logger.warn('Newsletter confirmation limit was not released', {
      error: trimPrismaMessage(err instanceof Error ? err.message : String(err)),
    });
  }
}

async function limitSubmissions(
  context: GraphQLContext,
  action: string,
  email: string,
  perEmail: number,
  perIp: number
): Promise<void> {
  const ip = visitorIp(context.req);
  if (ip) await enforceRateLimit(context.prisma, `ip:${ip}`, action, perIp);
  await enforceRateLimit(context.prisma, emailKey(email), action, perEmail);
}

/** Prisma's error text quotes its arguments, here an email or token, so never let it out. */
async function hidingArguments<T>(action: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    logger.error(`${action} failed`, {
      error: trimPrismaMessage(err instanceof Error ? err.message : String(err)),
    });
    throw new GraphQLError('Something went wrong. Please try again.', {
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    });
  }
}

export const publicFormsResolver = {
  Mutation: {
    /** Always answers true for a valid address, so it doesn't reveal who is subscribed. */
    subscribeToNewsletter: async (
      _parent: unknown,
      args: { email: string; consentVersion: string; source: string },
      context: GraphQLContext
    ): Promise<boolean> => {
      const email = validEmail(args.email);
      if (!NEWSLETTER_CONSENT_VERSIONS.has(args.consentVersion)) {
        throw badInput('Please reload the page and try again');
      }
      if (!NEWSLETTER_SOURCES.has(args.source)) throw badInput('Unknown signup form');
      await limitSubmissions(
        context,
        'subscribeToNewsletter',
        email,
        SIGNUPS_PER_EMAIL_PER_HOUR,
        SIGNUPS_PER_IP_PER_HOUR
      );

      // Checked before recording: a new opt-in replaces the token, which would break the link
      // already emailed today. Every address uses it up, so it doesn't reveal who is subscribed.
      if (!(await claimConfirmEmail(context, email))) return true;

      let confirmation;
      try {
        confirmation = await hidingArguments('subscribeToNewsletter', () =>
          recordNewsletterOptIn(context.prisma, {
            email,
            consentVersion: args.consentVersion,
            source: args.source,
          })
        );
      } catch (err) {
        await releaseConfirmEmail(context, email);
        throw err;
      }
      if (confirmation) {
        const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
        // Not awaited: waiting would make a new address answer slower than a subscribed one.
        void trySend('subscribeToNewsletter', {
          to: email,
          ...buildNewsletterConfirmEmail({
            confirmUrl: newsletterConfirmUrl(clientUrl, confirmation.confirmToken),
            unsubscribeUrl: newsletterUnsubscribeUrl(clientUrl, confirmation.unsubscribeToken),
            expiresInDays: CONFIRM_TTL_DAYS,
          }),
          trackingSettings: NO_TRACKING,
        }).then((sent) => (sent ? undefined : releaseConfirmEmail(context, email)));
      }
      return true;
    },

    confirmNewsletterSubscription: async (
      _parent: unknown,
      args: { token: string },
      context: GraphQLContext
    ): Promise<boolean> => {
      const confirmed = await hidingArguments('confirmNewsletterSubscription', () =>
        confirmNewsletterOptIn(context.prisma, args.token)
      );
      if (!confirmed) throw badInput(INVALID_CONFIRM_LINK);
      return true;
    },

    unsubscribeFromNewsletter: async (
      _parent: unknown,
      args: { token: string },
      context: GraphQLContext
    ): Promise<boolean> => {
      const withdrawn = await hidingArguments('unsubscribeFromNewsletter', () =>
        withdrawNewsletterOptIn(context.prisma, args.token)
      );
      if (!withdrawn) throw badInput(INVALID_UNSUBSCRIBE_LINK);
      return true;
    },

    sendContactMessage: async (
      _parent: unknown,
      args: { email: string; message: string },
      context: GraphQLContext
    ): Promise<boolean> => {
      const email = validEmail(args.email);
      const message = args.message.trim();
      if (!message) throw badInput('Please enter a message');
      if (message.length > MAX_CONTACT_MESSAGE_LENGTH) {
        throw badInput(`Please keep your message under ${MAX_CONTACT_MESSAGE_LENGTH} characters`);
      }
      await limitSubmissions(
        context,
        'sendContactMessage',
        email,
        MESSAGES_PER_EMAIL_PER_HOUR,
        MESSAGES_PER_IP_PER_HOUR
      );

      const sent = await trySend('sendContactMessage', {
        to: CONTACT_RECIPIENT,
        replyTo: { email },
        subject: 'New message from the About page',
        text: `From: ${email}\n\n${message}`,
        trackingSettings: NO_TRACKING,
      });
      if (!sent) {
        throw new GraphQLError('We couldn’t send your message. Please try again later.', {
          extensions: { code: 'EMAIL_NOT_SENT' },
        });
      }
      return true;
    },
  },
};
