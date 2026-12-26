import mongoose from 'mongoose';
// The models whose indexes the switch builds (#716), including every collection listed in
// docs/backend/model-indexes.md. They're loaded here rather than through `~/data/schema`, which
// no longer imports any Mongoose model, so the list doesn't shrink as the server stops using
// them (#169). `rosters` is only read by the roster migration audit, but its indexes still
// exist for the current API. Models whose only new indexes are unique stay out: those belong
// to `pnpm db:unique-indexes`, which checks for duplicate records before building.
import '~/data/models/Message';
import '~/data/models/MessageRoom';
import '~/data/models/Post';
import '~/data/models/Presence';
import '~/data/models/Roster';
import '~/data/models/Typing';
import '~/data/models/User';
import '~/data/models/Vote';
import {
  createIndexOptions,
  declaredIndexes,
  describeConflict,
  describeIndex,
  planIndexes,
  ttlCommand,
} from '~/data/utils/modelIndexes';
import { withPrismaOnlyIndexes } from '~/data/utils/prismaOnlyIndexes';
import type { ExistingIndex, IndexPlan, ModelIndexSource } from '~/types/modelIndexes';

/**
 * Runs the model index plan against a database (#716): `pnpm db:model-indexes` at the
 * switch and `setup indexes` on a new instance. Mongoose must be connected with
 * `autoIndex: false`.
 */

/** Every registered Mongoose model's indexes, plus the collections only Prisma uses. */
export function registeredIndexSources(): ModelIndexSource[] {
  return withPrismaOnlyIndexes(
    mongoose.modelNames().map((name) => {
      const model = mongoose.model(name);
      return {
        collection: model.collection.collectionName,
        indexes: model.schema.indexes() as ModelIndexSource['indexes'],
      };
    })
  );
}

async function existingIndexes(
  db: mongoose.mongo.Db,
  collections: string[]
): Promise<Record<string, ExistingIndex[]>> {
  const names = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)
  );
  const out: Record<string, ExistingIndex[]> = {};
  for (const name of collections) {
    out[name] = names.has(name)
      ? ((await db.collection(name).indexes()) as unknown as ExistingIndex[])
      : [];
  }
  return out;
}

/** Compares the declared indexes with the database's. Changes nothing. */
export async function planDatabaseIndexes(db: mongoose.mongo.Db): Promise<IndexPlan> {
  const declared = declaredIndexes(registeredIndexSources());
  const collections = [...new Set(declared.map((d) => d.collection))].sort();
  return planIndexes(declared, await existingIndexes(db, collections));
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
  db: mongoose.mongo.Db,
  plan: IndexPlan,
  log: (line: string) => void
): Promise<void> {
  if (plan.conflicts.length > 0) {
    throw new Error('Index conflicts need resolving by hand first. Nothing was changed.');
  }
  for (const index of plan.missing) {
    const started = Date.now();
    await db.collection(index.collection).createIndex(index.fields, createIndexOptions(index));
    log(`built ${describeIndex(index)} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
  for (const index of plan.ttl) {
    await db.command(ttlCommand(index));
    log(`added TTL to ${describeIndex(index)}`);
  }
}
