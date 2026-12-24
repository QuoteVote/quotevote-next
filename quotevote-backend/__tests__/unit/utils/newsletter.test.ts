import { Prisma } from '@prisma/client';
import {
  confirmNewsletterOptIn,
  newsletterConfirmUrl,
  newsletterUnsubscribeUrl,
  recordNewsletterOptIn,
  withdrawNewsletterOptIn,
} from '~/data/utils/newsletter';

const NOW = new Date('2026-12-24T12:00:00Z');
const optIn = { email: 'ada@example.com', consentVersion: '2026-12-24', source: 'about_page' };

const createPrisma = () => ({
  newsletterSubscriber: {
    findUnique: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({ id: 's1' }),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  },
});
type Prismalike = ReturnType<typeof createPrisma>;

const record = (prisma: Prismalike) => recordNewsletterOptIn(prisma as never, optIn, NOW);
const confirm = (prisma: Prismalike, token: string) =>
  confirmNewsletterOptIn(prisma as never, token, NOW);
const withdraw = (prisma: Prismalike, token: string) =>
  withdrawNewsletterOptIn(prisma as never, token, NOW);

const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('failed', { code, clientVersion: 'test' });

describe('recordNewsletterOptIn', () => {
  it('creates a record that expires in seven days and stores only a digest', async () => {
    const prisma = createPrisma();
    const result = await record(prisma);

    const { data } = prisma.newsletterSubscriber.create.mock.calls[0][0];
    expect(data.confirmExpiresAt).toEqual(new Date('2026-12-31T12:00:00Z'));
    expect(data.confirmTokenHash).not.toBe(result?.confirmToken);
    expect(data.unsubscribeToken).toBe(result?.unsubscribeToken);
  });

  it('renews an unconfirmed address and keeps its unsubscribe token', async () => {
    const prisma = createPrisma();
    prisma.newsletterSubscriber.findUnique.mockResolvedValue({ id: 's1', unsubscribeToken: 'u1' });

    await expect(record(prisma)).resolves.toMatchObject({ unsubscribeToken: 'u1' });
    expect(prisma.newsletterSubscriber.create).not.toHaveBeenCalled();
    expect(prisma.newsletterSubscriber.updateMany.mock.calls[0][0].data).not.toHaveProperty(
      'status'
    );
  });

  it('has nothing to confirm for a subscribed address', async () => {
    const prisma = createPrisma();
    prisma.newsletterSubscriber.findUnique.mockResolvedValue({ id: 's1', unsubscribeToken: 'u1' });
    prisma.newsletterSubscriber.updateMany.mockResolvedValue({ count: 0 });

    await expect(record(prisma)).resolves.toBeNull();
  });

  it('leaves the email to the other request when both create the same address', async () => {
    const prisma = createPrisma();
    prisma.newsletterSubscriber.create.mockRejectedValue(knownError('P2002'));

    await expect(record(prisma)).resolves.toBeNull();
  });

  it.each([knownError('P2010'), new Error('down')])('passes on other failures', async (err) => {
    const prisma = createPrisma();
    prisma.newsletterSubscriber.create.mockRejectedValue(err);

    await expect(record(prisma)).rejects.toBe(err);
  });
});

describe('confirmNewsletterOptIn', () => {
  it('rejects an empty token without touching the database', async () => {
    const prisma = createPrisma();

    await expect(confirm(prisma, '')).resolves.toBe(false);
    expect(prisma.newsletterSubscriber.updateMany).not.toHaveBeenCalled();
  });

  it('subscribes on an unexpired token and uses it up', async () => {
    const prisma = createPrisma();

    await expect(confirm(prisma, 'token')).resolves.toBe(true);
    expect(prisma.newsletterSubscriber.updateMany.mock.calls[0][0]).toMatchObject({
      where: { confirmExpiresAt: { gt: NOW } },
      data: { status: 'subscribed', confirmedAt: NOW, confirmTokenHash: null },
    });
  });

  it('refuses a token that matches nothing', async () => {
    const prisma = createPrisma();
    prisma.newsletterSubscriber.updateMany.mockResolvedValue({ count: 0 });

    await expect(confirm(prisma, 'token')).resolves.toBe(false);
  });
});

describe('withdrawNewsletterOptIn', () => {
  it.each(['', 'unknown'])('refuses the token "%s"', async (token) => {
    const prisma = createPrisma();

    await expect(withdraw(prisma, token)).resolves.toBe(false);
    expect(prisma.newsletterSubscriber.updateMany).not.toHaveBeenCalled();
  });

  it('withdraws and cancels an open confirmation', async () => {
    const prisma = createPrisma();
    prisma.newsletterSubscriber.findUnique.mockResolvedValue({ id: 's1' });

    await expect(withdraw(prisma, 'token')).resolves.toBe(true);
    expect(prisma.newsletterSubscriber.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.newsletterSubscriber.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'unsubscribed',
      unsubscribedAt: NOW,
      confirmTokenHash: null,
    });
  });

  it('keeps the first withdrawal time when repeated', async () => {
    const prisma = createPrisma();
    prisma.newsletterSubscriber.findUnique.mockResolvedValue({ id: 's1' });
    prisma.newsletterSubscriber.updateMany.mockResolvedValue({ count: 0 });

    await expect(withdraw(prisma, 'token')).resolves.toBe(true);
    expect(prisma.newsletterSubscriber.updateMany.mock.calls[1][0].data).toEqual({
      confirmTokenHash: null,
      confirmExpiresAt: null,
    });
  });
});

describe('newsletter links', () => {
  it('put the token in the fragment and drop a trailing slash', () => {
    expect(newsletterConfirmUrl('https://quote.vote/', 't')).toBe(
      'https://quote.vote/newsletter/confirm#token=t'
    );
    expect(newsletterUnsubscribeUrl('https://quote.vote', 't')).toBe(
      'https://quote.vote/newsletter/unsubscribe#token=t'
    );
  });
});
