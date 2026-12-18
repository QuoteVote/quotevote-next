/// <reference types="node" />
/**
 * Backs up the database at DATABASE_URL (#870).
 *
 * Usage:
 *   pnpm db:backup [--out-dir <dir>] [--keep-days <n>]
 *
 * Writes, in --out-dir (default `backups`):
 *   quotevote-<database>-<time>.archive.gz       the `mongodump` archive
 *   quotevote-<database>-<time>.archive.gz.enc   the same, encrypted, when BACKUP_PASSPHRASE is set
 *   quotevote-<database>-<time>.check.json       counts and indexes at backup time (`data:check`)
 *   quotevote-<database>-<time>.sha256           checksum of the archive
 *
 * --keep-days removes this database's backups older than that many days, after the new
 * one is written. --require-passphrase refuses to run without BACKUP_PASSPHRASE (the scheduled
 * job sets it). If the run fails and BACKUP_ALERT_EMAILS is set, it emails those maintainers
 * the time, the database and the reason, then exits 1. Needs `mongodump` (MongoDB Database Tools). Never prints the connection
 * string or the passphrase.
 */
import fs from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import { config } from 'dotenv';
import { backupFailureReason, sendBackupFailureAlert } from '~/data/utils/backupAlert';
import { formatSummary } from '~/data/utils/dataCheck';
import {
  backupBaseName,
  encryptChunks,
  expiredBackups,
  parseMongoUrl,
  sha256File,
} from '~/data/utils/databaseBackup';
import {
  checkDatabase,
  clientFor,
  startTool,
  toolFinished,
  withToolConfig,
} from '~/data/utils/databaseBackupRun';

config();

const startedAt = new Date();

/** The database name for the alert; `unknown` if DATABASE_URL is missing or unreadable. */
function databaseName(): string {
  try {
    return parseMongoUrl(process.env.DATABASE_URL ?? '').database || 'unknown';
  } catch {
    return 'unknown';
  }
}

function argValue(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const { database } = parseMongoUrl(url);
  if (!database) throw new Error('DATABASE_URL must name a database');

  const keepDaysArg = argValue(args, '--keep-days');
  const keepDays = keepDaysArg === undefined ? undefined : Number(keepDaysArg);
  if (keepDays !== undefined && (!Number.isInteger(keepDays) || keepDays < 1)) {
    throw new Error('--keep-days must be a whole number of days, 1 or more');
  }

  const dir = argValue(args, '--out-dir') ?? 'backups';
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const base = path.join(dir, backupBaseName(database, new Date()));
  const passphrase = process.env.BACKUP_PASSPHRASE || undefined;
  if (args.includes('--require-passphrase') && !passphrase) {
    throw new Error('BACKUP_PASSPHRASE is not set; refusing to write an unencrypted backup');
  }
  const archive = `${base}${passphrase ? '.archive.gz.enc' : '.archive.gz'}`;

  console.log(`Backing up ${database}${passphrase ? ' (encrypted)' : ''}...`);
  try {
    await withToolConfig(url, async (configPath) => {
      const child = startTool('mongodump', [
        `--config=${configPath}`,
        '--archive',
        '--gzip',
        '--quiet',
      ]);
      const finished = toolFinished(child, 'mongodump');
      const out = fs.createWriteStream(archive, { mode: 0o600 });
      const written = passphrase
        ? pipeline(
            child.stdout!,
            (src: AsyncIterable<Buffer>) => encryptChunks(src, passphrase),
            out
          )
        : pipeline(child.stdout!, out);
      await Promise.all([finished, written]);
    });
  } catch (err) {
    fs.rmSync(archive, { force: true });
    throw err;
  }

  const prisma = clientFor(url);
  try {
    const report = await checkDatabase(prisma, database);
    fs.writeFileSync(`${base}.check.json`, `${JSON.stringify(report, null, 2)}\n`, {
      mode: 0o600,
    });
    console.log(formatSummary(report));
  } finally {
    await prisma.$disconnect();
  }

  const hash = await sha256File(archive);
  fs.writeFileSync(`${base}.sha256`, `${hash}  ${path.basename(archive)}\n`, { mode: 0o600 });
  console.log(`\nBackup written: ${archive}`);

  if (keepDays !== undefined) {
    const files = fs.readdirSync(dir).map((name) => ({
      name,
      modified: fs.statSync(path.join(dir, name)).mtime,
    }));
    const expired = expiredBackups(files, database, keepDays, new Date());
    for (const name of expired) fs.rmSync(path.join(dir, name));
    console.log(`Removed ${expired.length} file(s) older than ${keepDays} day(s).`);
  }
}

main().catch(async (err: unknown) => {
  const reason = backupFailureReason(err);
  console.error('backup failed:', reason);
  const alert = await sendBackupFailureAlert({ database: databaseName(), startedAt, reason });
  if (alert === 'sent') console.error('Failure alert sent to the maintainers.');
  if (alert === 'failed') console.error('The failure alert could not be sent.');
  process.exit(1);
});
