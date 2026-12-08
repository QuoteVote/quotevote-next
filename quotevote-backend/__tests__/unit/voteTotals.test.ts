import { formatVoteTotalsReport, recountVoteTotals } from '~/data/utils/voteTotals';
import type { VoteTotalsPrisma } from '~/types/voteTotals';

const postId = '6a0000000000000000008810';

function mockPrisma(runResult: unknown) {
  return {
    vote: {
      aggregateRaw: jest
        .fn()
        .mockResolvedValue([{ _id: { postId: { $oid: postId }, type: 'up' }, count: 1 }]),
    },
    post: {
      findRaw: jest
        .fn()
        .mockResolvedValue([{ _id: { $oid: postId }, upvotes: { $numberInt: '8' }, downvotes: 6 }]),
    },
    $runCommandRaw: jest.fn().mockResolvedValue(runResult),
  } as unknown as VoteTotalsPrisma & { $runCommandRaw: jest.Mock };
}

describe('recountVoteTotals (#881)', () => {
  it('writes only if the stored totals are still what was read', async () => {
    const prisma = mockPrisma({ n: 1, ok: 1 });

    await recountVoteTotals(prisma, { write: true });

    expect(prisma.$runCommandRaw).toHaveBeenCalledWith({
      update: 'posts',
      updates: [
        {
          q: { _id: { $oid: postId }, $and: [{ upvotes: 8 }, { downvotes: 6 }] },
          u: { $set: { upvotes: 1, downvotes: 0 } },
        },
      ],
    });
  });

  it('reports a post that changed during the run as not written', async () => {
    const report = await recountVoteTotals(mockPrisma({ n: 0, ok: 1 }), { write: true });
    expect(report.changes[0].written).toBe(false);
  });

  it('throws when the write fails', async () => {
    await expect(
      recountVoteTotals(mockPrisma({ n: 0, ok: 1, writeErrors: [{ code: 1 }] }), { write: true })
    ).rejects.toThrow(`Writing the totals of post ${postId} failed`);
  });

  it('a dry run sends no write', async () => {
    const prisma = mockPrisma({ n: 1 });
    await recountVoteTotals(prisma);
    expect(prisma.$runCommandRaw).not.toHaveBeenCalled();
  });
});

describe('formatVoteTotalsReport', () => {
  const change = { postId, stored: { up: 8, down: 6 }, live: { up: 1, down: 0 } };

  it('prints a dry run with ids and counts only', () => {
    expect(formatVoteTotalsReport({ postsChecked: 86, changes: [change], written: false })).toBe(
      [
        "86 posts checked, 1 with totals that don't match their live votes.",
        `  ${postId}: stored 8 up / 6 down, live 1 up / 0 down`,
        'Dry run: nothing was written. Run with --write to set these totals.',
      ].join('\n')
    );
  });

  it('marks each post on a write run', () => {
    const text = formatVoteTotalsReport({
      postsChecked: 2,
      changes: [
        { ...change, written: true },
        { ...change, postId: 'other', written: false },
      ],
      written: true,
    });
    expect(text).toContain(`${postId}: stored 8 up / 6 down, live 1 up / 0 down  written`);
    expect(text).toContain('other: stored 8 up / 6 down, live 1 up / 0 down  changed meanwhile');
    expect(text).not.toContain('Dry run');
  });
});
