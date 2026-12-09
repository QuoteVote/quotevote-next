import { randomUUID } from 'crypto';
import type {
  AppliedUpgradeStep,
  DatabaseVersionState,
  RawCommandRunner,
  UpgradePlan,
  UpgradeResult,
  UpgradeStep,
} from '~/types/databaseUpgrades';

/** The collection holding the database version, and its one document (#879). */
export const VERSION_COLLECTION = 'databaseversion';
const VERSION_ID = 'quotevote';

/** How long a run holds the lock before another run may take it over. */
export const UPGRADE_LOCK_MS = 30 * 60 * 1000;

type RawDate = { $date: string } | Date | string;
type VersionDocument = {
  version?: number;
  steps?: { version: number; release: string; name: string; appliedAt: RawDate }[];
};

const toDate = (value: RawDate): Date =>
  value instanceof Date ? value : new Date(typeof value === 'string' ? value : value.$date);
const rawDate = (date: Date) => ({ $date: date.toISOString() });

/** Checks the step list: versions 1, 2, 3, ... with no gaps or repeats. */
export function validateSteps(steps: readonly UpgradeStep[]): void {
  steps.forEach((step, i) => {
    if (step.version !== i + 1) {
      throw new Error(
        `Upgrade step "${step.name}" has version ${step.version}; expected ${i + 1}. ` +
          'Steps must be numbered 1, 2, 3, ... in order.'
      );
    }
  });
}

export async function readDatabaseVersion(
  run: RawCommandRunner,
  collection: string = VERSION_COLLECTION
): Promise<DatabaseVersionState> {
  const result = (await run({
    find: collection,
    filter: { _id: VERSION_ID },
    limit: 1,
  })) as { cursor?: { firstBatch?: VersionDocument[] } };
  const doc = result.cursor?.firstBatch?.[0];
  return {
    version: doc?.version ?? 0,
    applied: (doc?.steps ?? []).map((step): AppliedUpgradeStep => ({
      ...step,
      appliedAt: toDate(step.appliedAt),
    })),
  };
}

/** The steps a database at `current` still needs. Refuses a database newer than this code. */
export function planUpgrade(current: number, steps: readonly UpgradeStep[]): UpgradePlan {
  validateSteps(steps);
  const latest = steps.length;
  if (current > latest) {
    throw new Error(
      `The database is at version ${current}, newer than this release knows (${latest}). ` +
        'Deploy the matching release instead of running an older one against it.'
    );
  }
  return { current, latest, pending: steps.slice(current) };
}

async function takeLock(
  run: RawCommandRunner,
  collection: string,
  lockId: string,
  now: Date
): Promise<void> {
  // The document exists from the first run on, so the lock below can't race an insert.
  await run({
    update: collection,
    updates: [
      {
        q: { _id: VERSION_ID },
        u: { $setOnInsert: { version: 0, steps: [], createdAt: rawDate(now) } },
        upsert: true,
      },
    ],
  });
  const taken = (await run({
    findAndModify: collection,
    query: {
      _id: VERSION_ID,
      $or: [{ lock: { $exists: false } }, { 'lock.expiresAt': { $lt: rawDate(now) } }],
    },
    update: {
      $set: {
        lock: {
          id: lockId,
          startedAt: rawDate(now),
          expiresAt: rawDate(new Date(now.getTime() + UPGRADE_LOCK_MS)),
        },
      },
    },
    new: true,
  })) as { value?: unknown };
  if (!taken.value) {
    throw new Error('Another upgrade is running on this database. Nothing was changed.');
  }
}

async function releaseLock(
  run: RawCommandRunner,
  collection: string,
  lockId: string
): Promise<void> {
  await run({
    update: collection,
    updates: [{ q: { _id: VERSION_ID, 'lock.id': lockId }, u: { $unset: { lock: '' } } }],
  });
}

/**
 * Brings the database up to the latest version (#879). Without `apply` it only reports what
 * would run. Each step is recorded as soon as it finishes, so a run that stops part way picks
 * up at the step that failed next time.
 */
export async function upgradeDatabase(options: {
  run: RawCommandRunner;
  steps: readonly UpgradeStep[];
  apply: boolean;
  log?: (line: string) => void;
  now?: () => Date;
  /** Only tests change this. */
  collection?: string;
}): Promise<UpgradeResult> {
  const { run, steps, apply } = options;
  const collection = options.collection ?? VERSION_COLLECTION;
  const log = options.log ?? (() => undefined);
  const now = options.now ?? (() => new Date());

  const plan = planUpgrade((await readDatabaseVersion(run, collection)).version, steps);
  if (!apply || plan.pending.length === 0) return { ...plan, applied: [], dryRun: !apply };

  const lockId = randomUUID();
  await takeLock(run, collection, lockId, now());
  const applied: UpgradeStep[] = [];
  try {
    // Read again under the lock, in case another run finished in between.
    const locked = planUpgrade((await readDatabaseVersion(run, collection)).version, steps);
    for (const step of locked.pending) {
      log(`Step ${step.version} (${step.release}): ${step.name}`);
      await step.run({ run, log });
      const recorded = (await run({
        update: collection,
        updates: [
          {
            q: { _id: VERSION_ID, version: step.version - 1, 'lock.id': lockId },
            u: {
              $set: { version: step.version, updatedAt: rawDate(now()) },
              $push: {
                steps: {
                  version: step.version,
                  release: step.release,
                  name: step.name,
                  appliedAt: rawDate(now()),
                },
              },
            },
          },
        ],
      })) as { nModified?: number; n?: number };
      if ((recorded.nModified ?? recorded.n ?? 0) !== 1) {
        throw new Error(`Step ${step.version} ran but could not be recorded. Stopping.`);
      }
      applied.push(step);
    }
    return { ...locked, applied, dryRun: false };
  } finally {
    await releaseLock(run, collection, lockId);
  }
}

export function formatUpgradeResult(result: UpgradeResult): string[] {
  const lines = [
    `Database version: ${result.current === 0 ? '0 (none recorded yet)' : result.current}`,
    `This release: version ${result.latest}`,
  ];
  if (result.pending.length === 0) return [...lines, 'Up to date. Nothing to run.'];
  if (result.dryRun) {
    return [
      ...lines,
      'Would run:',
      ...result.pending.map((s) => `  ${s.version}. ${s.name} (${s.release})`),
      'Report only. Run with --apply to upgrade.',
    ];
  }
  const now = result.current + result.applied.length;
  return [
    `Database version: ${result.current} before, ${now} now`,
    lines[1],
    `Upgraded to version ${now}: ${result.applied.length} step(s) applied.`,
  ];
}
