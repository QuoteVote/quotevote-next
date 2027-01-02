import sendGridEmail from '~/data/utils/send-grid-mail';
import { publicFormsResolver } from '~/data/resolvers/publicFormsResolver';
import { logger } from '~/data/utils/logger';
import { resetExpiryIndexState } from '~/data/utils/rateLimiter';
import { requireAuth } from '~/data/utils/requireAuth';
import { createRateLimitStore, type RateLimitStore } from '../../helpers/rateLimitStore';

jest.mock('~/data/utils/send-grid-mail', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('~/data/utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const sendMail = sendGridEmail as jest.Mock;
const { subscribeToNewsletter, sendContactMessage } = publicFormsResolver.Mutation;
let rateLimits: RateLimitStore;

/** Has only the models the forms may touch: using `user` or `userInvite` would throw. */
const createContext = (trustProxy: number | false = false) => ({
  req: {
    ip: '203.0.113.7',
    app: { get: (name: string) => (name === 'trust proxy' ? trustProxy : undefined) },
  },
  prisma: {
    newsletterSubscriber: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 's1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $runCommandRaw: rateLimits.$runCommandRaw,
  },
});
type Context = ReturnType<typeof createContext>;

const signUp = (context: Context, email: string, extra = {}) =>
  subscribeToNewsletter(
    null,
    { email, consentVersion: '2026-12-24', source: 'about_page', ...extra },
    context as never
  );
const contact = (context: Context, email: string, message: string) =>
  sendContactMessage(null, { email, message }, context as never);

beforeEach(() => {
  jest.clearAllMocks();
  sendMail.mockReset().mockResolvedValue({ success: true });
  resetExpiryIndexState();
  rateLimits = createRateLimitStore();
});

const loggedText = () =>
  JSON.stringify(Object.values(logger).flatMap((fn) => (fn as unknown as jest.Mock).mock.calls));

describe('subscribeToNewsletter (#945)', () => {
  it('records a pending opt-in with its consent evidence and emails a confirmation', async () => {
    const context = createContext();
    await expect(signUp(context, ' Ada@Example.com ')).resolves.toBe(true);

    const { data } = context.prisma.newsletterSubscriber.create.mock.calls[0][0];
    expect(data).toMatchObject({
      email: 'ada@example.com',
      purpose: 'newsletter_and_product_updates',
      consentVersion: '2026-12-24',
      source: 'about_page',
      optedInAt: expect.any(Date),
    });
    expect(data).not.toHaveProperty('confirmedAt');

    const email = sendMail.mock.calls[0][0];
    const confirm = /newsletter\/confirm#token=([\w-]+)/.exec(email.text)?.[1] ?? '';
    expect(email.to).toBe('ada@example.com');
    expect(email.trackingSettings.clickTracking.enable).toBe(false);
    expect(email.text).toContain(`newsletter/unsubscribe#token=${data.unsubscribeToken}`);
    // Only a digest of the emailed token is stored.
    expect(confirm).toHaveLength(43);
    expect(JSON.stringify(data)).not.toContain(confirm);
  });

  it.each(['', 'nope', 'a@b', `${'a'.repeat(250)}@x.io`])('refuses the email %p', async (email) => {
    const context = createContext();
    await expect(signUp(context, email)).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(context.prisma.newsletterSubscriber.create).not.toHaveBeenCalled();
  });

  it('refuses consent wording or a form it does not know', async () => {
    const context = createContext();
    await expect(signUp(context, 'a@example.com', { consentVersion: 'x' })).rejects.toThrow();
    await expect(signUp(context, 'a@example.com', { source: 'x' })).rejects.toThrow();
    expect(context.prisma.newsletterSubscriber.create).not.toHaveBeenCalled();
  });

  it('answers a subscribed address the same way, without an email', async () => {
    const context = createContext();
    context.prisma.newsletterSubscriber.findUnique.mockResolvedValue({
      id: 's1',
      unsubscribeToken: 'u',
    });
    context.prisma.newsletterSubscriber.updateMany.mockResolvedValue({ count: 0 });
    await expect(signUp(context, 'ada@example.com')).resolves.toBe(true);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('limits signups per address and per visitor, storing no address in the count', async () => {
    const context = createContext(1);
    for (let i = 0; i < 3; i++) await signUp(context, 'ada@example.com');
    await expect(signUp(context, 'ADA@example.com')).rejects.toMatchObject({
      extensions: { code: 'TOO_MANY_REQUESTS' },
    });
    for (let i = 0; i < 26; i++) await signUp(context, `p${i}@example.com`);
    await expect(signUp(context, 'last@example.com')).rejects.toThrow('Too many requests');
    expect([...rateLimits.docs.keys()].join()).not.toContain('example.com');
  });

  it('keeps the signup when the email fails, and logs no address or token', async () => {
    sendMail.mockResolvedValue({ success: false, error: 'provider down' });
    await expect(signUp(createContext(), 'ada@example.com')).resolves.toBe(true);
    await new Promise(setImmediate);
    expect(logger.warn).toHaveBeenCalled();
    expect(loggedText()).not.toMatch(/ada@example|token=/);
  });

  it('emails an address once a day and keeps the link it already has', async () => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    try {
      const context = createContext();
      await signUp(context, 'ada@example.com');
      await expect(signUp(context, 'Ada@example.com')).resolves.toBe(true);
      jest.advanceTimersByTime(23 * 60 * 60 * 1000);
      await expect(signUp(context, 'ada@example.com')).resolves.toBe(true);
      expect(sendMail).toHaveBeenCalledTimes(1);
      // Recording again would replace the token in the email already sent.
      expect(context.prisma.newsletterSubscriber.create).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(60 * 60 * 1000);
      await signUp(context, 'ada@example.com');
      expect(sendMail).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('lets the visitor try again when the email or the record failed', async () => {
    const context = createContext();
    sendMail.mockResolvedValueOnce({ success: false, error: 'provider down' });
    await signUp(context, 'ada@example.com');
    await new Promise(setImmediate);
    context.prisma.newsletterSubscriber.findUnique.mockRejectedValueOnce(new Error('down'));
    await expect(signUp(context, 'ada@example.com')).rejects.toThrow('Something went wrong');
    await signUp(context, 'ada@example.com');
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it('hides a database error that quotes the address', async () => {
    const context = createContext();
    context.prisma.newsletterSubscriber.findUnique.mockRejectedValue(
      new Error('Invalid `prisma.x()` invocation:\n{ email: "ada@example.com" }\nTimed out')
    );
    await expect(signUp(context, 'ada@example.com')).rejects.toThrow('Something went wrong');
    expect(loggedText()).toContain('Timed out');
    expect(loggedText()).not.toContain('ada@example.com');
  });
});

describe('sendContactMessage (#945)', () => {
  it('emails the team with Reply-To set to the visitor and stores nothing', async () => {
    const context = createContext();
    await expect(contact(context, ' Ada@Example.com ', '  Hello\nthere ')).resolves.toBe(true);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject({
      to: 'admin@quote.vote',
      replyTo: { email: 'ada@example.com' },
      text: 'From: ada@example.com\n\nHello\nthere',
    });
    expect(sendMail.mock.calls[0][0]).not.toHaveProperty('from');
    for (const call of Object.values(context.prisma.newsletterSubscriber)) {
      expect(call).not.toHaveBeenCalled();
    }
  });

  it.each([
    ['', 'Hello'],
    ['nope', 'Hello'],
    ['ada@example.com', ''],
    ['ada@example.com', ' \n\t '],
    ['ada@example.com', 'x'.repeat(5001)],
  ])('refuses %p with an invalid field', async (email, message) => {
    await expect(contact(createContext(), email, message)).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['is refused', () => sendMail.mockResolvedValue({ success: false, error: 'down' })],
    ['throws', () => sendMail.mockRejectedValue(new Error('not configured'))],
  ])('reports a failure when sending %s', async (_name, fail) => {
    fail();
    await expect(contact(createContext(), 'ada@example.com', 'Hello')).rejects.toMatchObject({
      extensions: { code: 'EMAIL_NOT_SENT' },
    });
  });

  it('limits messages per address and per visitor, apart from newsletter signups', async () => {
    const context = createContext(1);
    for (let i = 0; i < 5; i++) await contact(context, 'ada@example.com', 'Hello');
    await expect(contact(context, 'ada@example.com', 'Hello')).rejects.toThrow('Too many requests');
    for (let i = 0; i < 4; i++) await contact(context, `p${i}@example.com`, 'Hello');
    await expect(contact(context, 'last@example.com', 'Hello')).rejects.toMatchObject({
      extensions: { code: 'TOO_MANY_REQUESTS' },
    });
    await expect(signUp(context, 'ada@example.com')).resolves.toBe(true);
  });
});

it.each([
  'subscribeToNewsletter(email: "a", consentVersion: "b", source: "c")',
  'confirmNewsletterSubscription(token: "a")',
  'unsubscribeFromNewsletter(token: "a")',
  'sendContactMessage(email: "a", message: "b")',
])('needs no sign-in: %s', (field) => {
  expect(requireAuth(`mutation { ${field} }`)).toBe(false);
});
