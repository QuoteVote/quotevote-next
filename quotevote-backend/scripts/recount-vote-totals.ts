/// <reference types="node" />
/**
 * Recount post vote totals from live votes (#881).
 *
 * Usage:
 *   pnpm votes:recount           Dry run: lists every post whose stored totals differ.
 *   pnpm votes:recount --write   Sets those totals to the live counts.
 *
 * Prints post ids and counts only, never the connection string.
 */
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { formatVoteTotalsReport, recountVoteTotals } from '~/data/utils/voteTotals';

config();

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const report = await recountVoteTotals(prisma, { write: process.argv.includes('--write') });
    console.log(formatVoteTotalsReport(report));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('vote recount failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
