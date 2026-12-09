/**
 * Versioned database upgrades (#879), against a real MongoDB replica set.
 *
 * Uses its own version collection and its own data collection, and drops both afterwards, so
 * it never touches a real version record.
 *
 * Run: pnpm test:prisma
 */
import { Prisma, PrismaClient } from '@prisma/client';
import {
  formatUpgradeResult,
  readDatabaseVersion,
  upgradeDatabase,
} from '~/data/utils/databaseUpgrade';
import { UPGRADE_STEPS } from '~/data/upgrades/steps';
import type { RawCommandRunner, UpgradeStep } from '~/types/databaseUpgrades';

const prisma = new PrismaClient();
const collection = 'test_databaseversion_879';
const dataCollection = 'test_upgrade_data_879';
const run: RawCommandRunner = (command) => prisma.$runCommandRaw(command as Prisma.InputJsonObject);

const drop = (name: string) => run({ drop: name }).catch(() => undefined); // missing collection is fine

const count = async (filter: Record<string, unknown> = {}) =>
  ((await run({ count: dataCollection, query: filter })) as { n: number }).n;

/** The 2.0 baseline, then two later steps that add a field to existing records. */
const futureSteps = (calls: string[], failOn?: number, delayMs = 0): UpgradeStep[] => [
  ...UPGRADE_STEPS,
  {
    version: 2,
    release: '2.1.0',
    name: 'Add a field',
    run: async ({ run: cmd }) => {
      calls.push('2');
      if (failOn === 2) throw new Error('step 2 failed');
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      await cmd({
        update: dataCollection,
        updates: [{ q: { added: { $exists: false } }, u: { $set: { added: true } }, multi: true }],
      });
    },
  },
  {
    version: 3,
    release: '2.1.0',
    name: 'Add another field',
    run: async ({ run: cmd }) => {
      calls.push('3');
      await cmd({
        update: dataCollection,
        updates: [{ q: { also: { $exists: false } }, u: { $set: { also: 1 } }, multi: true }],
      });
    },
  },
];

const upgrade = (steps: readonly UpgradeStep[], apply: boolean) =>
  upgradeDatabase({ run, steps, apply, collection });

beforeEach(async () => {
  await drop(collection);
  await drop(dataCollection);
  // Existing records, as on an instance that has been running for a while.
  await run({
    insert: dataCollection,
    documents: [1, 2, 3].map((n) => ({ _id: n, text: `record ${n}` })),
  });
});

afterAll(async () => {
  await drop(collection);
  await drop(dataCollection);
  await prisma.$disconnect();
});

describe('database upgrades (#879)', () => {
  it('reports the 2.0 baseline on a database with no version, and changes nothing', async () => {
    const result = await upgrade(UPGRADE_STEPS, false);

    expect(result).toMatchObject({ current: 0, latest: 1, dryRun: true, applied: [] });
    expect(result.pending.map((s) => s.name)).toEqual(['Quote.Vote 2.0 baseline']);
    expect(formatUpgradeResult(result)).toContain('Report only. Run with --apply to upgrade.');
    await expect(readDatabaseVersion(run, collection)).resolves.toEqual({
      version: 0,
      applied: [],
    });
  });

  it('records the baseline once, keeping existing data, and has nothing to do next time', async () => {
    const first = await upgrade(UPGRADE_STEPS, true);
    expect(first.applied.map((s) => s.version)).toEqual([1]);

    const state = await readDatabaseVersion(run, collection);
    expect(state.version).toBe(1);
    expect(state.applied).toEqual([
      expect.objectContaining({ version: 1, release: '2.0.0', name: 'Quote.Vote 2.0 baseline' }),
    ]);
    expect(state.applied[0].appliedAt).toBeInstanceOf(Date);
    expect(await count()).toBe(3);

    const again = await upgrade(UPGRADE_STEPS, true);
    expect(again.pending).toEqual([]);
    expect(formatUpgradeResult(again)).toContain('Up to date. Nothing to run.');
  });

  it('runs later steps in order, once each, on existing records', async () => {
    await upgrade(UPGRADE_STEPS, true);
    const calls: string[] = [];

    const result = await upgrade(futureSteps(calls), true);

    expect(calls).toEqual(['2', '3']);
    expect(result.applied.map((s) => s.version)).toEqual([2, 3]);
    expect((await readDatabaseVersion(run, collection)).version).toBe(3);
    expect(await count({ added: true, also: 1 })).toBe(3);
    await upgrade(futureSteps(calls), true);
    expect(calls).toEqual(['2', '3']);
  });

  it('stops at a failed step, keeps the steps before it, and resumes there next time', async () => {
    const calls: string[] = [];
    await expect(upgrade(futureSteps(calls, 2), true)).rejects.toThrow('step 2 failed');
    expect((await readDatabaseVersion(run, collection)).version).toBe(1);
    expect(calls).toEqual(['2']);

    // The lock was released, so the next run goes ahead from step 2.
    await upgrade(futureSteps(calls), true);
    expect(calls).toEqual(['2', '2', '3']);
    expect((await readDatabaseVersion(run, collection)).version).toBe(3);
  });

  it('lets only one of two runs at once apply the steps', async () => {
    await upgrade(UPGRADE_STEPS, true);
    const calls: string[] = [];
    // Step 2 takes a moment, so the second run starts while the first holds the lock.
    const first = upgrade(futureSteps(calls, undefined, 300), true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect(upgrade(futureSteps(calls), true)).rejects.toThrow(
      'Another upgrade is running on this database. Nothing was changed.'
    );
    await first;

    expect(calls).toEqual(['2', '3']);
    expect((await readDatabaseVersion(run, collection)).version).toBe(3);
  });

  it('takes over a lock left by a run that stopped long ago', async () => {
    await upgrade(UPGRADE_STEPS, true);
    await run({
      update: collection,
      updates: [
        {
          q: { _id: 'quotevote' },
          u: {
            $set: {
              lock: { id: 'crashed', expiresAt: { $date: '2026-01-01T00:00:00.000Z' } },
            },
          },
        },
      ],
    });

    const calls: string[] = [];
    await upgrade(futureSteps(calls), true);
    expect(calls).toEqual(['2', '3']);
  });

  it('refuses to run an older release against a newer database', async () => {
    await upgrade(futureSteps([]), true);
    await expect(upgrade(UPGRADE_STEPS, false)).rejects.toThrow(
      'newer than this release knows (1)'
    );
  });
});
