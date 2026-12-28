import {
  formatPolicyNotice,
  formatPolicyNoticeReport,
  noticeFailureReason,
  noticeSiteUrl,
  NOTICE_TERMS_VERSION,
  policyNoticeAudience,
  policyNoticeSender,
  POLICY_NOTICE_ID,
  runPolicyNotice,
} from '~/data/utils/policyNotice';
import type { PolicyNoticeRecipient } from '~/types/policyNotice';

type FakeUser = { id: string; email: string | null; accountStatus: string | null };
type FakeSend = { noticeId: string; userId: string; status: string; error?: string | null };

/** In-memory stand-in for the three collections the notice reads and writes. Fictional data. */
function fakePrisma(users: FakeUser[], acceptances: string[] = [], sends: FakeSend[] = []) {
  const prisma = {
    user: {
      // The raw read returns ids as { $oid } and leaves out fields a legacy record lacks.
      findRaw: jest.fn(async () =>
        users.map(({ id, ...rest }) => ({ _id: { $oid: id }, ...rest }))
      ),
    },
    termsAcceptance: {
      findMany: jest.fn(async ({ where }: { where: { termsVersion: string } }) =>
        where.termsVersion === NOTICE_TERMS_VERSION ? acceptances.map((userId) => ({ userId })) : []
      ),
    },
    policyNoticeSend: {
      findMany: jest.fn(async ({ where }: { where: { noticeId: string } }) =>
        sends.filter((s) => s.noticeId === where.noticeId)
      ),
      upsert: jest.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { noticeId_userId: { noticeId: string; userId: string } };
          create: FakeSend;
          update: Partial<FakeSend>;
        }) => {
          const k = where.noticeId_userId;
          const hit = sends.find((s) => s.noticeId === k.noticeId && s.userId === k.userId);
          if (hit) Object.assign(hit, update);
          else sends.push({ ...create });
        }
      ),
      update: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { noticeId_userId: { noticeId: string; userId: string } };
          data: Partial<FakeSend>;
        }) => {
          const k = where.noticeId_userId;
          const hit = sends.find((s) => s.noticeId === k.noticeId && s.userId === k.userId);
          if (!hit) throw new Error('no row');
          Object.assign(hit, data);
        }
      ),
    },
  };
  return { prisma: prisma as never, sends, mocks: prisma };
}

const user = (id: string, email: string | null, accountStatus: string | null = 'active') => ({
  id,
  email,
  accountStatus,
});

const noSleep = jest.fn(async () => undefined);
const clock = () => {
  let t = Date.UTC(2026, 11, 25, 12, 0, 0);
  return () => new Date((t += 1000));
};

describe('noticeSiteUrl', () => {
  it('keeps only the origin', () => {
    expect(noticeSiteUrl(' https://quote.vote/some/path ')).toBe('https://quote.vote');
  });

  it('refuses a missing or non-web address', () => {
    expect(() => noticeSiteUrl(undefined)).toThrow('POLICY_NOTICE_SITE_URL');
    expect(() => noticeSiteUrl('  ')).toThrow('POLICY_NOTICE_SITE_URL');
    expect(() => noticeSiteUrl('ftp://quote.vote')).toThrow('https://');
  });
});

describe('formatPolicyNotice', () => {
  const email = formatPolicyNotice('https://quote.vote');

  it('links both pages and gives the date the new versions apply', () => {
    for (const body of [email.text, email.html]) {
      expect(body).toContain('https://quote.vote/terms');
      expect(body).toContain('https://quote.vote/privacy');
      expect(body).toContain('January 24, 2027');
      expect(body).toContain('we will ask you to review and accept the updated Terms of Service');
      expect(body).toContain('admin@quote.vote');
    }
    expect(email.subject).toBe('Updates to the Quote.Vote Terms of Service and Privacy Notice');
  });

  it('links the pages and the contact address in the HTML', () => {
    expect(email.html).toContain('href="https://quote.vote/terms"');
    expect(email.html).toContain('href="https://quote.vote/privacy"');
    expect(email.html).toContain('href="mailto:admin@quote.vote"');
  });

  it('has no em dashes', () => {
    expect(email.text).not.toContain('\u2014');
  });
});

describe('policyNoticeAudience', () => {
  it('sends once per address to members who are not disabled', async () => {
    const { prisma } = fakePrisma(
      [
        user('a1', 'Ada@Example.test'),
        user('a2', 'ada@example.test'),
        user('b1', 'bo@example.test', 'disabled'),
        user('c1', null),
        user('c2', 'not-an-address'),
        user('d1', 'dee@example.test', null),
        user('e1', 'eve@example.test', 'suspended'),
        user('f1', 'fay@example.test'),
        user('g1', 'gus@example.test'),
        user('h1', 'hal@example.test'),
      ],
      ['f1'],
      [
        { noticeId: POLICY_NOTICE_ID, userId: 'g1', status: 'sent' },
        { noticeId: POLICY_NOTICE_ID, userId: 'h1', status: 'pending' },
        { noticeId: 'an-older-notice', userId: 'd1', status: 'sent' },
      ]
    );
    const audience = await policyNoticeAudience(prisma);
    expect(audience.recipients).toEqual([
      { userId: 'a1', email: 'ada@example.test' },
      { userId: 'd1', email: 'dee@example.test' },
      { userId: 'e1', email: 'eve@example.test' },
    ]);
    expect(audience).toMatchObject({
      accounts: 10,
      disabled: 1,
      noValidEmail: 2,
      duplicateEmail: 1,
      acceptedNewTerms: 1,
      alreadySent: 1,
      unconfirmed: 1,
    });
  });

  it('reads members raw, so a null or missing email does not stop the run', async () => {
    const { prisma, mocks } = fakePrisma([]);
    mocks.user.findRaw.mockResolvedValueOnce([
      { _id: { $oid: 'a1' }, email: 'ada@example.test', accountStatus: 'active' },
      { _id: { $oid: 'b1' }, email: null, accountStatus: 'active' },
      { _id: { $oid: 'c1' } } as never,
    ]);
    const audience = await policyNoticeAudience(prisma);
    expect(mocks.user.findRaw).toHaveBeenCalledWith({
      filter: { hash_password: { $exists: true, $ne: null } },
      options: { projection: { _id: 1, email: 1, accountStatus: 1 }, sort: { _id: 1 } },
    });
    expect(audience.recipients).toEqual([{ userId: 'a1', email: 'ada@example.test' }]);
    expect(audience).toMatchObject({ accounts: 3, noValidEmail: 2 });
  });

  it('retries members whose last send failed', async () => {
    const { prisma } = fakePrisma(
      [user('a1', 'ada@example.test')],
      [],
      [{ noticeId: POLICY_NOTICE_ID, userId: 'a1', status: 'failed' }]
    );
    expect((await policyNoticeAudience(prisma)).recipients).toHaveLength(1);
  });
});

describe('runPolicyNotice', () => {
  const members = () => [
    user('a1', 'ada@example.test'),
    user('b1', 'bo@example.test'),
    user('c1', 'cy@example.test'),
  ];

  it('refuses to send from a backend without the new Terms', async () => {
    const { prisma } = fakePrisma(members());
    const send = jest.fn();
    await expect(
      runPolicyNotice(prisma, send, { mode: 'send', currentTermsVersion: '2026-10-15' })
    ).rejects.toThrow('deploy the 2026-12-25 Terms before sending');
    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing on a dry run', async () => {
    const { prisma, mocks } = fakePrisma(members());
    const send = jest.fn();
    const report = await runPolicyNotice(prisma, send, { mode: 'dry-run', now: clock() });
    expect(report.termsVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(send).not.toHaveBeenCalled();
    expect(mocks.policyNoticeSend.upsert).not.toHaveBeenCalled();
    expect(report).toMatchObject({ attempted: 0, sent: 0, remaining: 3 });
    expect(report.audience.toSend).toBe(3);
  });

  it('records each member before sending, then marks them sent', async () => {
    const { prisma, sends } = fakePrisma(members());
    const seenPending: string[] = [];
    const send = jest.fn(async (r: PolicyNoticeRecipient) => {
      seenPending.push(sends.find((s) => s.userId === r.userId)?.status ?? 'missing');
      return { success: true };
    });
    const report = await runPolicyNotice(prisma, send, {
      mode: 'send',
      currentTermsVersion: NOTICE_TERMS_VERSION,
      now: clock(),
      sleep: noSleep,
    });
    expect(seenPending).toEqual(['pending', 'pending', 'pending']);
    expect(sends.map((s) => s.status)).toEqual(['sent', 'sent', 'sent']);
    expect(report).toMatchObject({ attempted: 3, sent: 3, failed: [], remaining: 0 });
    expect(noSleep).toHaveBeenCalledTimes(2);
    expect(report.finishedAt.getTime()).toBeGreaterThan(report.startedAt.getTime());
  });

  it('emails nobody twice when run again', async () => {
    const { prisma, sends } = fakePrisma(members());
    const send = jest.fn(async () => ({ success: true }));
    await runPolicyNotice(prisma, send, {
      mode: 'send',
      currentTermsVersion: NOTICE_TERMS_VERSION,
      sleep: noSleep,
    });
    const again = await runPolicyNotice(prisma, send, {
      mode: 'send',
      currentTermsVersion: NOTICE_TERMS_VERSION,
      sleep: noSleep,
    });
    expect(send).toHaveBeenCalledTimes(3);
    expect(again).toMatchObject({ attempted: 0, sent: 0 });
    expect(again.audience.alreadySent).toBe(3);
    expect(sends).toHaveLength(3);
  });

  it('records failures without addresses and retries them next time', async () => {
    const { prisma, sends } = fakePrisma(members());
    const send = jest
      .fn()
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false, error: 'Bounced for bo@example.test' })
      .mockRejectedValueOnce(new Error('socket hang up'));
    const report = await runPolicyNotice(prisma, send, {
      mode: 'send',
      currentTermsVersion: NOTICE_TERMS_VERSION,
      sleep: noSleep,
    });
    expect(report.sent).toBe(1);
    expect(report.failed).toEqual([
      { userId: 'b1', reason: 'Bounced for [email]' },
      { userId: 'c1', reason: 'socket hang up' },
    ]);
    expect(sends.find((s) => s.userId === 'b1')).toMatchObject({
      status: 'failed',
      error: 'Bounced for [email]',
    });

    const retry = jest.fn(async () => ({ success: true }));
    const second = await runPolicyNotice(prisma, retry, {
      mode: 'send',
      currentTermsVersion: NOTICE_TERMS_VERSION,
      sleep: noSleep,
    });
    expect(retry).toHaveBeenCalledTimes(2);
    expect(second.sent).toBe(2);
    expect(sends.every((s) => s.status === 'sent' && s.error === null)).toBe(true);
  });

  it('stops at the limit and leaves the rest for the next run', async () => {
    const { prisma } = fakePrisma(members());
    const send = jest.fn(async () => ({ success: true }));
    const report = await runPolicyNotice(prisma, send, {
      mode: 'send',
      currentTermsVersion: NOTICE_TERMS_VERSION,
      limit: 2,
      delayMs: 0,
      sleep: noSleep,
    });
    expect(report).toMatchObject({ attempted: 2, sent: 2, remaining: 1 });
    const zero = await runPolicyNotice(prisma, send, {
      mode: 'send',
      currentTermsVersion: NOTICE_TERMS_VERSION,
      limit: 0,
    });
    expect(zero).toMatchObject({ attempted: 0, remaining: 1 });
    const all = await runPolicyNotice(prisma, send, {
      mode: 'send',
      currentTermsVersion: NOTICE_TERMS_VERSION,
      limit: -1,
      sleep: noSleep,
    });
    expect(all).toMatchObject({ attempted: 1, remaining: 0 });
  });

  it('waits between emails with the real timer by default', async () => {
    jest.useFakeTimers();
    try {
      const { prisma } = fakePrisma(members().slice(0, 2));
      const send = jest.fn(async () => ({ success: true }));
      const run = runPolicyNotice(prisma, send, {
        mode: 'send',
        currentTermsVersion: NOTICE_TERMS_VERSION,
      });
      await jest.runAllTimersAsync();
      expect((await run).sent).toBe(2);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('noticeFailureReason', () => {
  it('is one short line with no address', () => {
    expect(noticeFailureReason(new Error('a\n  b to x@y.test'))).toBe('a b to [email]');
    expect(noticeFailureReason('plain')).toBe('plain');
    expect(noticeFailureReason(undefined)).toBe('unknown error');
    expect(noticeFailureReason(new Error('   '))).toBe('unknown error');
    const long = noticeFailureReason('x'.repeat(500));
    expect(long).toHaveLength(200);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('formatPolicyNoticeReport', () => {
  const base = {
    noticeId: POLICY_NOTICE_ID,
    termsVersion: NOTICE_TERMS_VERSION,
    startedAt: new Date('2026-12-25T12:00:00Z'),
    finishedAt: new Date('2026-12-25T12:05:00Z'),
    audience: {
      accounts: 5,
      disabled: 1,
      noValidEmail: 0,
      duplicateEmail: 0,
      acceptedNewTerms: 1,
      alreadySent: 0,
      unconfirmed: 0,
      toSend: 3,
    },
    attempted: 3,
    sent: 2,
    failed: [{ userId: 'b1', reason: 'Bounced' }],
    remaining: 0,
  };

  it('prints counts only on a dry run', () => {
    const lines = formatPolicyNoticeReport({ ...base, mode: 'dry-run' });
    expect(lines).toContain('To send: 3');
    expect(lines.join('\n')).not.toContain('Attempted');
    expect(lines).toContain('Started but not confirmed: 0');
    expect(lines).toContain('Terms on this backend: 2026-12-25');
  });

  it('says when sending is blocked by an older Terms version', () => {
    const lines = formatPolicyNoticeReport({
      ...base,
      mode: 'dry-run',
      termsVersion: '2026-10-15',
    });
    expect(lines.join('\n')).toContain('sending is blocked until it is deployed');
  });

  it('prints the send totals and each failure by account id', () => {
    const lines = formatPolicyNoticeReport({
      ...base,
      mode: 'send',
      audience: { ...base.audience, unconfirmed: 2 },
    });
    expect(lines).toContain('Started 2026-12-25T12:00:00.000Z, finished 2026-12-25T12:05:00.000Z');
    expect(lines).toContain('Attempted: 3, sent: 2, failed: 1, left for the next run: 0');
    expect(lines).toContain('  failed b1: Bounced');
    expect(lines).toContain('Started but not confirmed: 2 (check these before retrying)');
  });
});

describe('policyNoticeSender', () => {
  const email = formatPolicyNotice('https://quote.vote');
  const env = { SENDGRID_API_KEY: 'SG.test', SENDGRID_SENDER_EMAIL: 'noreply@quotevote.test' };

  it('needs the SendGrid key and sender', () => {
    expect(() => policyNoticeSender(email, {})).toThrow('SENDGRID_API_KEY');
    expect(() => policyNoticeSender(email, { SENDGRID_API_KEY: 'SG.test' })).toThrow(
      'SENDGRID_SENDER_EMAIL'
    );
  });

  it('sends one message to the member, with replies to the contact address', async () => {
    const send = jest.fn(async () => undefined);
    const result = await policyNoticeSender(
      email,
      env,
      send
    )({
      userId: 'a1',
      email: 'ada@example.test',
    });
    expect(result).toEqual({ success: true });
    expect(send).toHaveBeenCalledWith({
      from: 'Team Quote.Vote <noreply@quotevote.test>',
      replyTo: 'admin@quote.vote',
      subject: email.subject,
      text: email.text,
      html: email.html,
      personalizations: [{ to: [{ email: 'ada@example.test' }] }],
    });
  });

  it('turns a provider error into a failure without the address', async () => {
    const send = jest.fn(async () => {
      throw new Error('Rejected ada@example.test');
    });
    const result = await policyNoticeSender(
      email,
      env,
      send
    )({
      userId: 'a1',
      email: 'ada@example.test',
    });
    expect(result).toEqual({ success: false, error: 'Rejected [email]' });
  });

  it('uses SendGrid by default', () => {
    expect(typeof policyNoticeSender(email, env)).toBe('function');
  });
});
