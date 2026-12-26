/// <reference types="node" />
/**
 * Switch step for #716 and #714: compares the indexes listed in
 * `app/data/utils/prismaOnlyIndexes.ts` with the database's, and builds the missing ones on
 * purpose instead of at startup.
 *
 *   pnpm db:model-indexes           report only, changes nothing
 *   pnpm db:model-indexes --apply   build missing indexes one at a time, and add the
 *                                   declared TTL to existing indexes with collMod
 *
 * Safe to run twice. Any conflict (same key, different options, or declared twice)
 * is reported and stops the run before anything is changed; nothing is ever dropped.
 * Prints collection and index names only, no data.
 */
import { Prisma, PrismaClient } from '@prisma/client';
import { applyIndexPlan, describePlan, planDatabaseIndexes } from '~/data/utils/modelIndexRun';

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const uri = process.env.MONGO_URI || process.env.DATABASE_URL;
  if (!uri) throw new Error('Set MONGO_URI or DATABASE_URL');

  const prisma = new PrismaClient({ datasourceUrl: uri });
  const run = (command: Record<string, unknown>) =>
    prisma.$runCommandRaw(command as Prisma.InputJsonObject);
  try {
    const plan = await planDatabaseIndexes(run);
    describePlan(plan).forEach((line) => console.log(line));

    if (plan.conflicts.length > 0) {
      console.log('Stopped: resolve the conflicts above by hand. Nothing was changed.');
      process.exitCode = 1;
      return;
    }
    if (plan.missing.length === 0 && plan.ttl.length === 0) {
      console.log('Nothing to do.');
      return;
    }
    if (!apply) {
      console.log('Report only. Run with --apply to make these changes.');
      return;
    }
    await applyIndexPlan(run, plan, (line) => console.log(line));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('model indexes failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
