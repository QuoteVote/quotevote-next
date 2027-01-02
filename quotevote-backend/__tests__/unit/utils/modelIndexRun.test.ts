import { applyIndexPlan, describePlan, planDatabaseIndexes } from '~/data/utils/modelIndexRun';
import type { ExistingIndex, IndexPlan } from '~/types/modelIndexes';

/** Answers the commands the run sends, for a database with these collections and indexes. */
function mockRun(existing: Record<string, ExistingIndex[]>) {
  return jest.fn(async (command: Record<string, unknown>): Promise<unknown> => {
    if (command.listCollections) {
      return { cursor: { firstBatch: Object.keys(existing).map((name) => ({ name })) }, ok: 1 };
    }
    if (command.listIndexes) {
      return { cursor: { firstBatch: existing[command.listIndexes as string] }, ok: 1 };
    }
    return { ok: 1 };
  });
}

describe('model index run (#716)', () => {
  it('covers every collection the switch doc lists and the Prisma-only ones (#169)', async () => {
    const plan = await planDatabaseIndexes(mockRun({}));
    const collections = new Set(plan.missing.map((i) => i.collection));
    for (const name of [
      'messages',
      'posts',
      'users',
      'rosters',
      'votes',
      'messagerooms',
      'presences',
      'typings',
      'userblocks',
    ]) {
      expect(collections).toContain(name);
    }
    expect(plan.conflicts).toEqual([]);
  });

  it('expires only unconfirmed newsletter signups (#945)', async () => {
    const run = mockRun({});
    const { missing } = await planDatabaseIndexes(run);
    const expiring = missing.filter(
      (i) => i.collection === 'newsletter_subscribers' && i.expireAfterSeconds !== undefined
    );
    await applyIndexPlan(
      run,
      { missing: expiring, ttl: [], conflicts: [], present: 0, otherText: [] },
      jest.fn()
    );
    expect(run).toHaveBeenLastCalledWith({
      createIndexes: 'newsletter_subscribers',
      indexes: [
        {
          key: { confirmExpiresAt: 1 },
          name: 'newsletter_subscribers_pending_expiry',
          expireAfterSeconds: 0,
          partialFilterExpression: { status: 'pending' },
        },
      ],
    });
  });

  it('plans against the existing indexes and never lists those of a missing collection', async () => {
    const run = mockRun({
      messages: [
        { name: '_id_', key: { _id: 1 } },
        { name: 'userId_1', key: { userId: 1 } },
      ],
    });
    const plan = await planDatabaseIndexes(run);

    const missing = plan.missing.filter((i) => i.collection === 'messages');
    expect(missing.map((i) => i.fields)).toEqual([{ messageRoomId: 1, created: -1 }]);
    expect(plan.present).toBe(1);
    const listed = run.mock.calls.flatMap(([c]) => (c.listIndexes ? [c.listIndexes] : []));
    expect(listed).toEqual(['messages']);
  });

  const plan: IndexPlan = {
    present: 3,
    missing: [{ collection: 'things', fields: { name: 1 }, unique: false, sparse: false }],
    ttl: [
      {
        collection: 'things',
        fields: { at: 1 },
        unique: false,
        sparse: false,
        expireAfterSeconds: 60,
      },
    ],
    conflicts: [],
    otherText: [],
  };

  it('describes the plan with names only', () => {
    expect(describePlan(plan)).toEqual([
      '3 declared indexes already in place.',
      'missing: things.name_1',
      'needs TTL (collMod): things.at_1 (ttl 60s)',
    ]);
  });

  it('reports a text index it leaves alone because another one is there', () => {
    const kept: IndexPlan = {
      ...plan,
      missing: [],
      ttl: [],
      otherText: [
        {
          declared: {
            collection: 'posts',
            fields: { title: 'text', text: 'text' },
            unique: false,
            sparse: false,
          },
          existing: { name: 'content_text', key: { _fts: 'text', _ftsx: 1 } },
        },
      ],
    };
    expect(describePlan(kept)).toEqual([
      '3 declared indexes already in place.',
      'kept: posts.title_text_text_text not built, the collection already has the text index content_text (one per collection)',
    ]);
  });

  it('builds the missing indexes, then adds the TTLs', async () => {
    const run = mockRun({});
    const log = jest.fn();
    await applyIndexPlan(run, plan, log);

    expect(run.mock.calls.map(([command]) => command)).toEqual([
      { createIndexes: 'things', indexes: [{ key: { name: 1 }, name: 'name_1' }] },
      { collMod: 'things', index: { keyPattern: { at: 1 }, expireAfterSeconds: 60 } },
    ]);
    expect(log.mock.calls.map(([line]) => line)).toEqual([
      expect.stringMatching(/^built things\.name_1 in \d+\.\ds$/),
      'added TTL to things.at_1 (ttl 60s)',
    ]);
  });

  it('keeps the declared options and name', async () => {
    const run = mockRun({});
    const index = { collection: 'things', unique: true, sparse: true };
    await applyIndexPlan(
      run,
      {
        ...plan,
        missing: [
          { ...index, fields: { slot: 1, at: -1 } },
          { ...index, fields: { slot: 1 }, name: 'things_slot_idx' },
        ],
        ttl: [],
      },
      jest.fn()
    );

    expect(run.mock.calls.map(([command]) => command.indexes)).toEqual([
      [{ key: { slot: 1, at: -1 }, name: 'slot_1_at_-1', unique: true, sparse: true }],
      [{ key: { slot: 1 }, name: 'things_slot_idx', unique: true, sparse: true }],
    ]);
  });

  it('changes nothing when the plan has conflicts', async () => {
    const run = mockRun({});
    const withConflict: IndexPlan = {
      ...plan,
      conflicts: [{ declared: plan.missing[0], reason: 'unique differs' }],
    };
    await expect(applyIndexPlan(run, withConflict, jest.fn())).rejects.toThrow(
      /Nothing was changed/
    );
    expect(run).not.toHaveBeenCalled();
  });
});
