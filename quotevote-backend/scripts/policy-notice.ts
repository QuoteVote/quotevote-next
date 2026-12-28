/// <reference types="node" />
/**
 * One-time email about the Terms of Service and Privacy Notice (#568, #569).
 *
 * Usage:
 *   pnpm policy:notice                      Dry run: who it would go to, sends nothing.
 *   pnpm policy:notice --test=<address>     Sends one copy to that address only. Records nothing.
 *   pnpm policy:notice --send [--limit=N]   Sends to every member not already sent, at most N.
 *
 * Links point at POLICY_NOTICE_SITE_URL, or CLIENT_URL when that isn't set. A send can be
 * run again: members already sent are skipped and only failures are retried.
 * Prints counts and account ids only, never addresses or the connection string.
 */
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import {
  formatPolicyNotice,
  formatPolicyNoticeReport,
  noticeFailureReason,
  noticeSiteUrl,
  POLICY_CONTACT_EMAIL,
  policyNoticeSender,
  runPolicyNotice,
} from '~/data/utils/policyNotice';

config();

function argValue(name: string): string | undefined {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  return arg?.slice(name.length + 3);
}

async function main(): Promise<void> {
  const siteUrl = noticeSiteUrl(process.env.POLICY_NOTICE_SITE_URL || process.env.CLIENT_URL);
  const email = formatPolicyNotice(siteUrl);
  const senderDomain = process.env.SENDGRID_SENDER_EMAIL?.split('@')[1] ?? 'not set';
  console.log(`Links: ${siteUrl}/terms and ${siteUrl}/privacy`);
  console.log(`Sender domain: ${senderDomain}, replies to ${POLICY_CONTACT_EMAIL}`);
  console.log(`Subject: ${email.subject}`);

  const testTo = argValue('test');
  if (testTo !== undefined) {
    const result = await policyNoticeSender(email)({ userId: 'test', email: testTo });
    console.log(result.success ? 'Test sent.' : `Test failed: ${result.error}`);
    if (!result.success) process.exitCode = 1;
    return;
  }

  const limitArg = argValue('limit');
  const limit = limitArg === undefined ? undefined : Number.parseInt(limitArg, 10);
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 0)) {
    throw new Error('--limit must be a whole number');
  }

  const mode = process.argv.includes('--send') ? 'send' : 'dry-run';
  const send = mode === 'send' ? policyNoticeSender(email) : async () => ({ success: false });
  const prisma = new PrismaClient();
  try {
    const report = await runPolicyNotice(prisma, send, { mode, limit });
    formatPolicyNoticeReport(report).forEach((line) => console.log(line));
    if (report.failed.length > 0) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('policy notice failed:', noticeFailureReason(err));
  process.exit(1);
});
