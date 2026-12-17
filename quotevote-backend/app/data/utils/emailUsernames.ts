/**
 * Email-shaped usernames on finished accounts (#942).
 *
 * #859 stopped new ones, but accounts that finished signup with an email address as their
 * username kept it, and other members see usernames. This gives each of those accounts a
 * new neutral username, unrelated to their email or name, and updates the names copied
 * onto their chat messages. Nothing else about the account changes.
 *
 * Reports only counts, never account ids, usernames or addresses.
 */
import { randomBytes } from 'crypto';
import type { PrismaClient } from '@prisma/client';
import { FINISHED_SIGNUP_WHERE } from '~/data/utils/userPrismaMapper';
import { findUsernameOwner, isValidUsername } from '~/data/utils/usernames';
import type { EmailUsernameReport, EmailUsernameRunOptions } from '~/types/emailUsernames';

/** An email address, as the data check counts them. */
const EMAIL_SHAPED = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Any `@` makes a username unsafe to show, email-shaped or not. */
export const isUnsafeUsername = (username: string | null | undefined): boolean =>
  typeof username === 'string' && username.includes('@');

/** Whether a display name is an email address. */
export const isEmailShaped = (value: string | null | undefined): boolean =>
  typeof value === 'string' && EMAIL_SHAPED.test(value.trim());

const HANDLE_PREFIX = 'member_';
const HANDLE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const HANDLE_RANDOM_LENGTH = 8;
const MAX_HANDLE_ATTEMPTS = 10;

/**
 * A neutral username like `member_k3x9q2ab`: random, so it says nothing about the member,
 * and it follows the username rule, so the member can change it like any other.
 */
export function generateNeutralHandle(random: (size: number) => Buffer = randomBytes): string {
  const bytes = random(HANDLE_RANDOM_LENGTH);
  let suffix = '';
  for (let i = 0; i < HANDLE_RANDOM_LENGTH; i += 1) {
    suffix += HANDLE_ALPHABET[bytes[i] % HANDLE_ALPHABET.length];
  }
  return `${HANDLE_PREFIX}${suffix}`;
}

async function freeHandle(
  prisma: Pick<PrismaClient, 'user'>,
  random: (size: number) => Buffer
): Promise<string> {
  for (let attempt = 0; attempt < MAX_HANDLE_ATTEMPTS; attempt += 1) {
    const handle = generateNeutralHandle(random);
    if (isValidUsername(handle) && !(await findUsernameOwner(prisma, handle))) return handle;
  }
  throw new Error('Could not find a free username');
}

/**
 * Finds finished accounts with an unsafe username and, with `write`, gives each a new
 * neutral one. Safe to run again: fixed accounts no longer match. An account whose
 * username changed while this ran is left alone and counted as skipped.
 */
export async function remediateEmailUsernames(
  prisma: Pick<PrismaClient, 'user' | 'message'>,
  options: EmailUsernameRunOptions = {}
): Promise<EmailUsernameReport> {
  const random = options.random ?? randomBytes;
  const affected = await prisma.user.findMany({
    where: { ...FINISHED_SIGNUP_WHERE, username: { contains: '@' } },
    select: { id: true, username: true, name: true },
  });
  const report: EmailUsernameReport = {
    write: Boolean(options.write),
    affected: affected.length,
    renamed: 0,
    namesReplaced: 0,
    skipped: 0,
    messagesUpdated: 0,
  };
  if (!options.write) return report;

  for (const user of affected) {
    if (!isUnsafeUsername(user.username)) continue;
    const handle = await freeHandle(prisma, random);
    const replaceName = isEmailShaped(user.name);
    // Only if the username is still the one read above, so a change made meanwhile wins.
    const { count } = await prisma.user.updateMany({
      where: { id: user.id, username: user.username },
      data: { username: handle, ...(replaceName ? { name: handle } : {}) },
    });
    if (count !== 1) {
      report.skipped += 1;
      continue;
    }
    report.renamed += 1;
    if (replaceName) report.namesReplaced += 1;
  }

  report.messagesUpdated = await refreshMessageNames(prisma);
  return report;
}

/**
 * Chat messages keep a copy of the sender's name. Any copy that is an email address is
 * replaced with the sender's current name or username, when that one is safe. Runs every
 * time, so a run that stopped part way is finished by the next one.
 */
async function refreshMessageNames(
  prisma: Pick<PrismaClient, 'user' | 'message'>
): Promise<number> {
  const messages = await prisma.message.findMany({
    where: { userName: { contains: '@' } },
    select: { userId: true },
    distinct: ['userId'],
  });
  let updated = 0;
  for (const { userId } of messages) {
    const sender = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, username: true },
    });
    const name = !isEmailShaped(sender?.name) && sender?.name?.trim() ? sender.name : null;
    const replacement = name ?? (isUnsafeUsername(sender?.username) ? null : sender?.username);
    if (!replacement) continue;
    const { count } = await prisma.message.updateMany({
      where: { userId, userName: { contains: '@' } },
      data: { userName: replacement },
    });
    updated += count;
  }
  return updated;
}

/** The report as printed: counts only. */
export function formatEmailUsernameReport(report: EmailUsernameReport): string {
  const lines = [
    report.write
      ? 'Email-shaped usernames: fixed'
      : 'Email-shaped usernames: dry run, nothing changed',
    `Finished accounts with an unsafe username: ${report.affected}`,
  ];
  if (report.write) {
    lines.push(
      `Given a new username: ${report.renamed}`,
      `Display names that were an email address, replaced: ${report.namesReplaced}`,
      `Skipped because the username changed meanwhile: ${report.skipped}`,
      `Chat messages with an email address as the sender name, updated: ${report.messagesUpdated}`
    );
  } else if (report.affected > 0) {
    lines.push('Run with --write to give these accounts new usernames.');
  }
  return lines.join('\n');
}
