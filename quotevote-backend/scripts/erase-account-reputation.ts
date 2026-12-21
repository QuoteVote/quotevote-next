/// <reference types="node" />
/**
 * Erase a closed account's reputation and invitation links (#944).
 *
 * Usage:
 *   pnpm users:erase-reputation <accountId>                         Dry run: counts only.
 *   pnpm users:erase-reputation <accountId> --write                 Makes the changes.
 *   pnpm users:erase-reputation <accountId> --email=<address> ...   For an account whose
 *                                                                   record is already gone.
 *
 * Part of account deletion: run it as that runbook says, after a backup. Prints counts only.
 */
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import {
  eraseAccountReputation,
  formatReputationErasureReport,
} from '~/data/utils/reputationErasure';

config();

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const accountId = args.find((arg) => !arg.startsWith('--'));
  if (!accountId) throw new Error('Give the account id');
  const email = args.find((arg) => arg.startsWith('--email='))?.slice('--email='.length);

  const prisma = new PrismaClient();
  try {
    const report = await eraseAccountReputation(prisma, accountId, {
      write: args.includes('--write'),
      email,
    });
    console.log(formatReputationErasureReport(report));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('erasing reputation failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
