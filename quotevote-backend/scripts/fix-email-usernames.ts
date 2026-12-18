/// <reference types="node" />
/**
 * Give finished accounts with an email-shaped username a new neutral one (#942).
 *
 * Usage:
 *   pnpm users:fix-email-usernames           Dry run: prints how many accounts are affected.
 *   pnpm users:fix-email-usernames --write   Gives each one a new username.
 *
 * Prints counts only, never accounts, usernames, addresses or the connection string.
 * Take a backup before running with --write.
 */
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { formatEmailUsernameReport, remediateEmailUsernames } from '~/data/utils/emailUsernames';

config();

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const report = await remediateEmailUsernames(prisma, {
      write: process.argv.includes('--write'),
    });
    console.log(formatEmailUsernameReport(report));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('username fix failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
