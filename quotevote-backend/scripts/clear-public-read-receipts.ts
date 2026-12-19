/// <reference types="node" />
/**
 * Remove the per-message read receipts stored in posts' discussions (#943).
 *
 * Usage:
 *   pnpm chat:clear-public-reads           Dry run: counts what would change.
 *   pnpm chat:clear-public-reads --write   Saves each reader's position, then clears them.
 *
 * Direct chats are not touched. Prints counts only. Take a backup before --write.
 */
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import {
  clearPublicReadReceipts,
  formatPublicReceiptsReport,
} from '~/data/utils/publicReadReceipts';

config();

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const report = await clearPublicReadReceipts(prisma, {
      write: process.argv.includes('--write'),
    });
    console.log(formatPublicReceiptsReport(report));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(
    'clearing read receipts failed:',
    err instanceof Error ? err.message : 'unknown error'
  );
  process.exit(1);
});
