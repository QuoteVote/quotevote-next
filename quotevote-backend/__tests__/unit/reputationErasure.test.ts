/**
 * Unit tests for erasing a closed account's reputation and invitation links (#944).
 * The database behaviour is covered by prisma-account-reputation-erasure.test.ts; these check
 * which reads and writes are made, with a fake client.
 */
jest.mock('~/data/resolvers/utils/reputation', () => ({
  calculateUserReputation: jest.fn(),
}));

import { calculateUserReputation } from '~/data/resolvers/utils/reputation';
import {
  eraseAccountReputation,
  formatReputationErasureReport,
  type ErasurePrisma,
} from '~/data/utils/reputationErasure';

const USER = 'aaaaaaaaaaaaaaaaaaaaaa44';
const INVITER = 'bbbbbbbbbbbbbbbbbbbbbb44';
const OTHER_INVITER = 'cccccccccccccccccccccc44';

type Rows = Record<string, unknown[]>;

/**
 * A fake client. `invites` answers each invite read by which filter it was given; `scores`
 * answers the stored score reads (the account's own, then the inviters').
 */
function fakePrisma({
  account = { email: 'Sam@Example.com', reputation: { overallScore: 300 } } as unknown,
  invites = {} as Rows,
  scores = [[], []] as unknown[][],
} = {}) {
  const scoreReads = [...scores];
  const invite = (filter: Record<string, unknown>): unknown[] => {
    const text = JSON.stringify(filter);
    if (text.includes('acceptedBy') && !text.includes('"$in":[null]'))
      return invites.accepted ?? [];
    if (text.includes('"$in":[null]')) return invites.unlinked ?? [];
    if (text.includes('invitedBy') && filter.status === 'pending') return invites.pendingSent ?? [];
    if (text.includes('invitedBy')) return invites.sent ?? [];
    if (filter.status === 'pending') return invites.pendingReceived ?? [];
    return [];
  };
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(account) },
    userReputation: { findRaw: jest.fn(async () => scoreReads.shift() ?? []) },
    userInvite: {
      findRaw: jest.fn(async ({ filter }: { filter: Record<string, unknown> }) => invite(filter)),
    },
    $runCommandRaw: jest.fn().mockResolvedValue({ ok: 1 }),
  };
  return prisma as typeof prisma & ErasurePrisma;
}

const row = (id: string, extra: Record<string, unknown> = {}) => ({ _id: { $oid: id }, ...extra });

const commands = (prisma: ReturnType<typeof fakePrisma>) =>
  prisma.$runCommandRaw.mock.calls.map(([cmd]) => cmd as Record<string, unknown>);

beforeEach(() => {
  jest.clearAllMocks();
  (calculateUserReputation as jest.Mock).mockResolvedValue({
    overallScore: 410,
    inviteNetworkScore: 50,
    conductScore: 300,
    activityScore: 60,
    metrics: { totalInvited: 1 },
    lastCalculated: new Date('2026-12-21T00:00:00.000Z'),
  });
});

describe('eraseAccountReputation', () => {
  it('rejects anything that is not an account id', async () => {
    await expect(eraseAccountReputation(fakePrisma(), '$where')).rejects.toThrow(
      'Not an account id'
    );
  });

  it('only counts on a dry run', async () => {
    const prisma = fakePrisma({
      invites: {
        accepted: [row('1', { invitedBy: { $oid: INVITER } })],
        unlinked: [row('2')],
        pendingReceived: [row('3')],
        sent: [row('4'), row('5')],
        pendingSent: [row('5')],
      },
      scores: [[row('s1'), row('s2')], [row('s3', { _userId: { $oid: INVITER } })]],
    });

    const report = await eraseAccountReputation(prisma, USER);

    expect(report).toEqual({
      write: false,
      accountFound: true,
      storedScores: 2,
      embeddedScores: 1,
      acceptedInvites: 1,
      unlinkedAcceptedInvites: 1,
      pendingInvitesReceived: 1,
      invitesSent: 2,
      pendingInvitesSent: 1,
      invitersRefreshed: 1,
    });
    expect(prisma.$runCommandRaw).not.toHaveBeenCalled();
    expect(calculateUserReputation).not.toHaveBeenCalled();
  });

  it('matches the email address exactly, ignoring case and treating it as text', async () => {
    const prisma = fakePrisma({ account: { email: ' a.b+1@Example.com ', reputation: null } });
    await eraseAccountReputation(prisma, USER);
    const filters = prisma.userInvite.findRaw.mock.calls.map(([args]) => args.filter);
    expect(filters).toContainEqual(
      expect.objectContaining({
        status: 'pending',
        email: { $regex: '^a\\.b\\+1@Example\\.com$', $options: 'i' },
      })
    );
  });

  it('writes every step, sent invites after the pending ones, then refreshes inviters', async () => {
    const prisma = fakePrisma({
      invites: {
        accepted: [
          row('1', { invitedBy: { $oid: INVITER } }),
          row('2', { _inviterId: OTHER_INVITER }),
          // An invite the account sent to itself doesn't refresh its own score.
          row('3', { invitedBy: USER }),
          row('4', { invitedBy: 'not-an-id' }),
        ],
        unlinked: [row('5')],
        pendingReceived: [row('6')],
        sent: [row('7')],
        pendingSent: [row('7')],
      },
      scores: [
        [row('s1')],
        [
          row('s2', { _userId: { $oid: INVITER } }),
          row('s3', { userId: OTHER_INVITER }),
          // A stored row without an owner is skipped.
          row('s4', { userId: { $oid: 42 } }),
        ],
      ],
    });

    const report = await eraseAccountReputation(prisma, USER, { write: true });

    expect(report.write).toBe(true);
    expect(report.invitersRefreshed).toBe(3);
    const cmds = commands(prisma);
    expect(cmds[0]).toMatchObject({ delete: 'userreputations' });
    expect(cmds[1]).toMatchObject({
      update: 'users',
      updates: [{ u: { $unset: { reputation: '' } } }],
    });
    expect(cmds[2]).toMatchObject({
      update: 'userinvites',
      updates: [{ u: { $set: { status: 'expired', email: '' } } }],
    });
    expect(cmds[3]).toMatchObject({
      updates: [{ u: { $unset: { invitedBy: '', _inviterId: '' } } }],
    });
    expect(cmds[4]).toMatchObject({
      updates: [{ u: { $set: { email: '' }, $unset: { acceptedBy: '', _invitedUserId: '' } } }],
    });
    expect(cmds[5]).toMatchObject({ updates: [{ u: { $set: { email: '' } } }] });
    expect(cmds[6]).toMatchObject({
      updates: [{ u: { $set: { status: 'expired', email: '' } } }],
    });
    // Both inviters get fresh scores; the account itself and the ownerless row don't.
    expect((calculateUserReputation as jest.Mock).mock.calls.map(([, id]) => id)).toEqual([
      INVITER,
      OTHER_INVITER,
    ]);
    expect(cmds.slice(7)).toHaveLength(2);
    expect(cmds[7]).toMatchObject({
      update: 'userreputations',
      updates: [
        {
          q: { _id: { $oid: 's2' } },
          u: { $set: { overallScore: 410, lastCalculated: { $date: '2026-12-21T00:00:00.000Z' } } },
        },
      ],
    });
    const calls = prisma.userReputation.findRaw.mock.calls as unknown as [
      { filter: { $or: { _userId?: { $in: unknown[] } }[] } },
    ][];
    const inviterRead = calls[1][0];
    expect(inviterRead.filter.$or[0]._userId?.$in).toEqual([
      { $oid: INVITER },
      { $oid: OTHER_INVITER },
    ]);
  });

  it('changes nothing when nothing is left, so a rerun is safe', async () => {
    const prisma = fakePrisma({ account: null });
    const report = await eraseAccountReputation(prisma, USER, { write: true });
    expect(report).toMatchObject({ accountFound: false, storedScores: 0, embeddedScores: 0 });
    expect(prisma.$runCommandRaw).not.toHaveBeenCalled();
    // No address to match by, so the email-only reads aren't made.
    expect(prisma.userInvite.findRaw).toHaveBeenCalledTimes(3);
    expect(prisma.userReputation.findRaw).toHaveBeenCalledTimes(1);
  });

  it('uses the address given when the account record is already gone', async () => {
    const prisma = fakePrisma({ account: null, invites: { unlinked: [row('5')] } });
    const report = await eraseAccountReputation(prisma, USER, {
      write: true,
      email: 'sam@example.com',
    });
    expect(report.unlinkedAcceptedInvites).toBe(1);
    expect(commands(prisma)).toEqual([
      expect.objectContaining({
        updates: [expect.objectContaining({ u: { $set: { email: '' } } })],
      }),
    ]);
  });
});

describe('formatReputationErasureReport', () => {
  const report = {
    write: false,
    accountFound: true,
    storedScores: 2,
    embeddedScores: 1,
    acceptedInvites: 1,
    unlinkedAcceptedInvites: 0,
    pendingInvitesReceived: 0,
    invitesSent: 3,
    pendingInvitesSent: 1,
    invitersRefreshed: 1,
  };

  it('says a dry run changed nothing', () => {
    const text = formatReputationErasureReport(report);
    expect(text.split('\n')[0]).toBe('Dry run (nothing changed). Would erase:');
    expect(text).toContain('account record found:            yes');
    expect(text).toContain('invites sent:                    3');
  });

  it('says what was erased', () => {
    const text = formatReputationErasureReport({ ...report, write: true, accountFound: false });
    expect(text.split('\n')[0]).toBe('Erased:');
    expect(text).toContain('account record found:            no');
  });
});
