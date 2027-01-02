/** Shared by the forms anyone can submit: access requests, contact and newsletter signup. */
import { GraphQLError } from 'graphql';
import sendGridEmail from '~/data/utils/send-grid-mail';
import { logger } from '~/data/utils/logger';
import { checkRateLimit, type RateLimitPrisma } from '~/data/utils/rateLimiter';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const badInput = (message: string): GraphQLError =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** Trimmed, lowercased email, or BAD_USER_INPUT when it isn't one. */
export function validEmail(raw: string | null | undefined): string {
  const email = raw?.trim().toLowerCase() ?? '';
  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    throw badInput('Please enter a valid email address');
  }
  return email;
}

export async function enforceRateLimit(
  prisma: RateLimitPrisma,
  key: string,
  action: string,
  limit: number
): Promise<void> {
  try {
    await checkRateLimit(prisma, key, action, limit, HOUR_MS);
  } catch {
    throw new GraphQLError('Too many requests. Please try again later.', {
      extensions: { code: 'TOO_MANY_REQUESTS' },
    });
  }
}

/** Sends an email and reports whether it went out. Never throws. */
export async function trySend(
  label: string,
  email: Parameters<typeof sendGridEmail>[0]
): Promise<boolean> {
  try {
    const result = await sendGridEmail(email);
    if (result.success) return true;
    logger.warn(`${label} email failed`, { error: result.error });
  } catch (err) {
    logger.warn(`${label} email error`, {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  return false;
}
