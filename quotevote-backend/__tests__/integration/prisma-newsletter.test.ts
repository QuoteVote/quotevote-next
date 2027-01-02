/**
 * Newsletter double opt-in against a real MongoDB (#945): confirmation, replay, withdrawal,
 * suppression and resubscription, and that no account or invite is ever touched.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test
 * drops the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import {
  NEWSLETTER_RECIPIENT_WHERE,
  confirmNewsletterOptIn,
  recordNewsletterOptIn,
  withdrawNewsletterOptIn,
} from '~/data/utils/newsletter';
import { applyIndexPlan, planDatabaseIndexes } from '~/data/utils/modelIndexRun';
import { TTL_INDEXES } from '~/data/utils/prismaOnlyIndexes';

const prisma = new PrismaClient();
const EMAIL = 'reader@newsletter-945.test';
const DAY_MS = 24 * 60 * 60 * 1000;

const cleanUp = () => prisma.newsletterSubscriber.deleteMany({ where: { email: EMAIL } });
const signUp = (now?: Date) =>
  recordNewsletterOptIn(
    prisma,
    { email: EMAIL, consentVersion: '2026-12-24', source: 'about_page' },
    now
  );
const signUpPending = async (now?: Date) => {
  const confirmation = await signUp(now);
  if (!confirmation) throw new Error('expected a confirmation');
  return confirmation;
};
const record = () => prisma.newsletterSubscriber.findUniqueOrThrow({ where: { email: EMAIL } });
const isRecipient = async () =>
  (await prisma.newsletterSubscriber.count({
    where: { AND: [NEWSLETTER_RECIPIENT_WHERE, { email: EMAIL }] },
  })) === 1;

beforeAll(async () => {
  await prisma.$runCommandRaw({
    createIndexes: 'newsletter_subscribers',
    indexes: [{ key: { email: 1 }, name: 'newsletter_subscribers_email_key', unique: true }],
  });
});
beforeEach(cleanUp);
afterAll(async () => {
  await cleanUp();
  await prisma.$disconnect();
});

it('sends only to an address that confirmed, and a token works once', async () => {
  const { confirmToken } = await signUpPending();
  expect(await record()).toMatchObject({ status: 'pending', confirmedAt: null });
  expect(await isRecipient()).toBe(false);

  const attempts = await Promise.all([
    confirmNewsletterOptIn(prisma, confirmToken),
    confirmNewsletterOptIn(prisma, confirmToken),
  ]);
  expect(attempts.filter(Boolean)).toHaveLength(1);
  expect(await isRecipient()).toBe(true);
  await expect(confirmNewsletterOptIn(prisma, confirmToken)).resolves.toBe(false);
});

it('refuses empty, unknown, expired and replaced tokens', async () => {
  const expired = await signUpPending(new Date(Date.now() - 8 * DAY_MS));
  for (const token of ['', 'unknown', expired.confirmToken]) {
    await expect(confirmNewsletterOptIn(prisma, token)).resolves.toBe(false);
  }
  const first = await signUpPending();
  const second = await signUpPending();
  await expect(confirmNewsletterOptIn(prisma, first.confirmToken)).resolves.toBe(false);
  await expect(confirmNewsletterOptIn(prisma, second.confirmToken)).resolves.toBe(true);
});

it('keeps one record for simultaneous and repeated signups', async () => {
  await Promise.all([signUp(), signUp(), signUp()]);
  await signUp();
  expect(await prisma.newsletterSubscriber.count({ where: { email: EMAIL } })).toBe(1);
});

it('leaves a subscribed address alone when it signs up again', async () => {
  const { confirmToken } = await signUpPending();
  await confirmNewsletterOptIn(prisma, confirmToken);
  const before = await record();
  await expect(signUp()).resolves.toBeNull();
  expect(await record()).toEqual(before);
});

it('suppresses a withdrawn address until its owner confirms again', async () => {
  const first = await signUpPending();
  await confirmNewsletterOptIn(prisma, first.confirmToken);
  await expect(withdrawNewsletterOptIn(prisma, 'unknown')).resolves.toBe(false);
  await expect(withdrawNewsletterOptIn(prisma, first.unsubscribeToken)).resolves.toBe(true);
  const { unsubscribedAt } = await record();
  expect(unsubscribedAt).toBeInstanceOf(Date);
  expect(await isRecipient()).toBe(false);

  // Repeating it is fine and keeps the first time.
  await expect(withdrawNewsletterOptIn(prisma, first.unsubscribeToken)).resolves.toBe(true);
  expect((await record()).unsubscribedAt).toEqual(unsubscribedAt);

  // Someone submitting the address isn't enough, and withdrawing again cancels that link.
  const cancelled = await signUpPending();
  expect(await record()).toMatchObject({ status: 'unsubscribed' });
  expect(await isRecipient()).toBe(false);
  await withdrawNewsletterOptIn(prisma, first.unsubscribeToken);
  await expect(confirmNewsletterOptIn(prisma, cancelled.confirmToken)).resolves.toBe(false);

  const again = await signUpPending();
  await expect(confirmNewsletterOptIn(prisma, again.confirmToken)).resolves.toBe(true);
  expect(await isRecipient()).toBe(true);
  // Unsubscribe links in older emails still work.
  await withdrawNewsletterOptIn(prisma, first.unsubscribeToken);
  expect(await isRecipient()).toBe(false);
});

it('builds the expiry index once, and it accepts every status', async () => {
  const name = TTL_INDEXES[0].indexes[0][1].name;
  const run = (command: Record<string, unknown>) => prisma.$runCommandRaw(command as never);
  const missing = async () =>
    (await planDatabaseIndexes(run)).missing.filter((index) => index.name === name);
  const toBuild = await missing();
  expect(toBuild).toHaveLength(1);
  try {
    await applyIndexPlan(
      run,
      { missing: toBuild, ttl: [], conflicts: [], present: 0, otherText: [] },
      () => undefined
    );
    expect(await missing()).toEqual([]);
    const { conflicts } = await planDatabaseIndexes(run);
    expect(conflicts.filter((c) => c.declared.name === name)).toEqual([]);
  } finally {
    await run({ dropIndexes: 'newsletter_subscribers', index: name });
  }
});

it('creates no account or invite', async () => {
  const { confirmToken } = await signUpPending();
  await confirmNewsletterOptIn(prisma, confirmToken);
  expect(await prisma.user.count({ where: { email: EMAIL } })).toBe(0);
  expect(await prisma.userInvite.count({ where: { email: EMAIL } })).toBe(0);
});
