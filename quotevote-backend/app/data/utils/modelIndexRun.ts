import {
  createIndexOptions,
  declaredIndexes,
  describeConflict,
  describeIndex,
  indexName,
  planIndexes,
  ttlCommand,
} from '~/data/utils/modelIndexes';
import { MODEL_INDEXES, PRISMA_ONLY_INDEXES, TTL_INDEXES } from '~/data/utils/prismaOnlyIndexes';
import type { RawCommandRunner } from '~/types/databaseUpgrades';
import type { ExistingIndex, IndexPlan } from '~/types/modelIndexes';

/**
 * Runs the model index plan against a database (#716): `pnpm db:model-indexes` at the
 * switch and `setup indexes` on a new instance. Commands go through Prisma's
 * `$runCommandRaw` (#169).
 */

/** The documents a list command returns. The batch size below fits them all in one reply. */
async function list<T>(run: RawCommandRunner, command: Record<string, unknown>): Promise<T[]> {
  const reply = (await run({ ...command, cursor: { batchSize: 1000 } })) as {
    cursor: { firstBatch: T[] };
  };
  return reply.cursor.firstBatch;
}

async function existingIndexes(
  run: RawCommandRunner,
  collections: string[]
): Promise<Record<string, ExistingIndex[]>> {
  const found = await list<{ name: string }>(run, {
    listCollections: 1,
    filter: { name: { $in: collections } },
    nameOnly: true,
  });
  const out: Record<string, ExistingIndex[]> = {};
  for (const { name } of found) {
    out[name] = await list<ExistingIndex>(run, { listIndexes: name });
  }
  return out;
}

/** Compares the declared indexes with the database's. Changes nothing. */
export async function planDatabaseIndexes(run: RawCommandRunner): Promise<IndexPlan> {
  const declared = declaredIndexes([...MODEL_INDEXES, ...PRISMA_ONLY_INDEXES, ...TTL_INDEXES]);
  const collections = [...new Set(declared.map((d) => d.collection))].sort();
  return planIndexes(declared, await existingIndexes(run, collections));
}

/** The plan as report lines: collection and index names only, no data. */
export function describePlan(plan: IndexPlan): string[] {
  return [
    `${plan.present} declared indexes already in place.`,
    ...plan.missing.map((i) => `missing: ${describeIndex(i)}`),
    ...plan.otherText.map(
      ({ declared, existing }) =>
        `kept: ${describeIndex(declared)} not built, the collection already has the text index ${existing.name} (one per collection)`
    ),
    ...plan.ttl.map((i) => `needs TTL (collMod): ${describeIndex(i)}`),
    ...plan.conflicts.map((c) => `CONFLICT: ${describeConflict(c)}`),
  ];
}

/** Builds the missing indexes one at a time, then adds the missing TTLs. Never drops. */
export async function applyIndexPlan(
  run: RawCommandRunner,
  plan: IndexPlan,
  log: (line: string) => void
): Promise<void> {
  if (plan.conflicts.length > 0) {
    throw new Error('Index conflicts need resolving by hand first. Nothing was changed.');
  }
  for (const index of plan.missing) {
    const started = Date.now();
    await run({
      createIndexes: index.collection,
      indexes: [{ key: index.fields, name: indexName(index), ...createIndexOptions(index) }],
    });
    log(`built ${describeIndex(index)} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
  for (const index of plan.ttl) {
    await run(ttlCommand(index));
    log(`added TTL to ${describeIndex(index)}`);
  }
}
