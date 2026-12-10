/// <reference types="node" />
/**
 * Restores a backup from `pnpm db:backup` into a separate, empty database and checks it (#870).
 *
 * Usage:
 *   RESTORE_DATABASE_URL=<url of an empty database> pnpm db:restore --from <archive> [--drop-after]
 *
 * Refuses to run when the target is the live database (DATABASE_URL), has the same name as
 * the database the backup came from, or already has collections. It never writes to the
 * source. After the restore it runs the data check on the copy and compares it with the
 * report taken at backup time: same collections, counts and indexes, or it exits with 1.
 *
 * --drop-after removes the restored copy once the check is done, for a restore test.
 * Encrypted backups need BACKUP_PASSPHRASE. Needs `mongorestore` (MongoDB Database Tools).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { config } from 'dotenv';
import { compareReports } from '~/data/utils/dataCheck';
import {
  checkRestoreTarget,
  decryptBackup,
  isEncryptedBackup,
  parseMongoUrl,
  sha256File,
} from '~/data/utils/databaseBackup';
import {
  checkDatabase,
  clientFor,
  listCollections,
  startTool,
  toolFinished,
  withToolConfig,
} from '~/data/utils/databaseBackupRun';
import type { DataCheckReport } from '~/types/dataCheck';

config();

function argValue(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const from = argValue(args, '--from');
  if (!from) throw new Error('--from <archive> is required');
  const targetUrl = process.env.RESTORE_DATABASE_URL;
  if (!targetUrl) throw new Error('RESTORE_DATABASE_URL is not set');

  const base = from.replace(/\.archive\.gz(\.enc)?$/, '');
  if (base === from) throw new Error('--from must be a .archive.gz or .archive.gz.enc file');

  const expected = fs.readFileSync(`${base}.sha256`, 'utf8').split(/\s+/)[0];
  if ((await sha256File(from)) !== expected) {
    throw new Error('The archive does not match its checksum. It may be damaged.');
  }
  const report = JSON.parse(fs.readFileSync(`${base}.check.json`, 'utf8')) as DataCheckReport;
  if (report.tool !== 'data-check')
    throw new Error(`${base}.check.json is not a data check report`);

  const source = report.database;
  const target = parseMongoUrl(targetUrl).database;
  const prisma = clientFor(targetUrl);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qv-restore-'));
  try {
    const refusal = checkRestoreTarget({
      sourceDatabase: source,
      targetUrl,
      liveUrl: process.env.DATABASE_URL,
      targetCollections: await listCollections(prisma),
    });
    if (refusal) throw new Error(refusal);

    let archive = from;
    if (isEncryptedBackup(from)) {
      const passphrase = process.env.BACKUP_PASSPHRASE;
      if (!passphrase) throw new Error('This backup is encrypted. Set BACKUP_PASSPHRASE.');
      archive = path.join(tmp, 'backup.archive.gz');
      await decryptBackup(from, archive, passphrase);
    }

    console.log(`Restoring ${source} into ${target}...`);
    await withToolConfig(targetUrl, async (configPath) => {
      const child = startTool('mongorestore', [
        `--config=${configPath}`,
        `--archive=${archive}`,
        '--gzip',
        '--quiet',
        `--nsInclude=${source}.*`,
        `--nsFrom=${source}.*`,
        `--nsTo=${target}.*`,
      ]);
      child.stdout?.resume();
      await toolFinished(child, 'mongorestore');
    });

    const restored = await checkDatabase(prisma, target);
    const differences = compareReports(report, restored);
    if (differences.length === 0) {
      console.log(
        `Restore OK: ${Object.keys(restored.collections).length} collections, every count and index matches the backup.`
      );
    } else {
      console.log(`Restore differs from the backup in ${differences.length} place(s):`);
      for (const line of differences) console.log(`  ${line}`);
      process.exitCode = 1;
    }

    if (args.includes('--drop-after')) {
      await prisma.$runCommandRaw({ dropDatabase: 1 });
      console.log(`Dropped the restored copy ${target}.`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error('restore failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
