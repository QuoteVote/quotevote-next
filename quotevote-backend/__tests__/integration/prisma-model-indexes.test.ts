/**
 * The index list is built and read back through Prisma on a real database (#169).
 *
 * Requires MongoDB in DATABASE_URL, on a database whose name contains "test": the test drops
 * that database before and after it runs.
 *
 * Run: pnpm test:prisma
 */
import { Prisma, PrismaClient } from '@prisma/client';
import { applyIndexPlan, planDatabaseIndexes } from '~/data/utils/modelIndexRun';

const prisma = new PrismaClient();
const run = (command: Record<string, unknown>) =>
  prisma.$runCommandRaw(command as Prisma.InputJsonObject);

const databaseName = (): string =>
  decodeURIComponent(new URL(process.env.DATABASE_URL ?? '').pathname.replace(/^\//, ''));

describe('model indexes on a real database (#169)', () => {
  beforeAll(async () => {
    if (!databaseName().includes('test')) {
      throw new Error('DATABASE_URL must name a throwaway database containing "test"');
    }
    await run({ dropDatabase: 1 });
  });

  afterAll(async () => {
    await run({ dropDatabase: 1 });
    await prisma.$disconnect();
  });

  it('builds every index once, then finds nothing to do', async () => {
    const first = await planDatabaseIndexes(run);
    expect(first.present).toBe(0);
    await applyIndexPlan(run, first, () => undefined);

    expect(await planDatabaseIndexes(run)).toEqual({
      missing: [],
      ttl: [],
      conflicts: [],
      present: first.missing.length,
      otherText: [],
    });
  });

  it('names the indexes the way the MongoDB driver did', async () => {
    const reply = (await run({ listIndexes: 'posts', cursor: {} })) as {
      cursor: { firstBatch: { name: string }[] };
    };
    const names = reply.cursor.firstBatch.map((i) => i.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'title_text_text_text',
        'featuredSlot_1',
        'featuredSlot_1_created_-1',
      ])
    );
  });
});
