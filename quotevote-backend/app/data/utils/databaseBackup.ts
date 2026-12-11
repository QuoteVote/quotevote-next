import crypto from 'crypto';
import fs from 'fs';
import { pipeline } from 'stream/promises';
import type { BackupFile, RestoreTarget } from '~/types/databaseBackup';

/**
 * Helpers for `pnpm db:backup` and `pnpm db:restore` (#870). The commands themselves
 * run MongoDB's own `mongodump` and `mongorestore`; these are the parts worth testing:
 * names, the restore guard, pruning and the optional encryption.
 */

/** First bytes of an encrypted backup, so restore can tell it apart from a plain one. */
const MAGIC = Buffer.from('QVBK1');
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = MAGIC.length + SALT_BYTES + IV_BYTES;

/** Every file a backup writes starts with this and ends with one of these. */
export const BACKUP_SUFFIXES = ['.archive.gz', '.archive.gz.enc', '.check.json', '.sha256'];

/** The hosts and database name of a MongoDB connection string. Never includes credentials. */
export function parseMongoUrl(url: string): { hosts: string; database: string } {
  const match = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?]+)\/?([^?]*)/.exec(url.trim());
  if (!match) throw new Error('Not a MongoDB connection string');
  return { hosts: match[1].toLowerCase(), database: decodeURIComponent(match[2]) };
}

/** `quotevote-<database>-<UTC time>`, the shared start of a backup's file names. */
export function backupBaseName(database: string, at: Date): string {
  const stamp = at
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  return `quotevote-${database}-${stamp}`;
}

/** Why a restore into this target must not run, or null when it may. */
export function checkRestoreTarget(target: RestoreTarget): string | null {
  const { hosts, database } = parseMongoUrl(target.targetUrl);
  if (!database) return 'RESTORE_DATABASE_URL must name the database to restore into.';
  if (database === target.sourceDatabase) {
    return `Refusing to restore into "${database}", the database the backup was taken from. Restore into a separate database.`;
  }
  if (target.liveUrl) {
    const live = parseMongoUrl(target.liveUrl);
    if (live.hosts === hosts && live.database === database) {
      return 'Refusing to restore into the live database (DATABASE_URL). Restore into a separate database.';
    }
  }
  const existing = target.targetCollections.filter((c) => !c.startsWith('system.'));
  if (existing.length > 0) {
    return `Refusing to restore into "${database}": it already has ${existing.length} collection(s). Restore into an empty database.`;
  }
  return null;
}

/** Backup files older than `keepDays`, for one database's backups only. */
export function expiredBackups(
  files: BackupFile[],
  database: string,
  keepDays: number,
  now: Date
): string[] {
  const prefix = `quotevote-${database}-`;
  const cutoff = now.getTime() - keepDays * 24 * 60 * 60 * 1000;
  return files
    .filter((f) => f.name.startsWith(prefix) && BACKUP_SUFFIXES.some((s) => f.name.endsWith(s)))
    .filter((f) => f.modified.getTime() < cutoff)
    .map((f) => f.name)
    .sort();
}

/**
 * A config file for `mongodump` and `mongorestore`, so the connection string never
 * appears on a command line where other users of the machine could see it.
 */
export function toolConfig(uri: string): string {
  return `uri: ${JSON.stringify(uri)}\n`;
}

function keyFor(passphrase: string, salt: Buffer): Buffer {
  return crypto.scryptSync(passphrase, salt, 32);
}

/**
 * Encrypts a stream with AES-256-GCM: magic, salt and IV first, the authentication tag
 * last. Used between `mongodump` and the backup file, so nothing unencrypted is written.
 */
export async function* encryptChunks(
  source: AsyncIterable<Buffer>,
  passphrase: string
): AsyncGenerator<Buffer> {
  const salt = crypto.randomBytes(SALT_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(passphrase, salt), iv);
  yield Buffer.concat([MAGIC, salt, iv]);
  for await (const chunk of source) {
    const out = cipher.update(chunk);
    if (out.length > 0) yield out;
  }
  // GCM's final block is always empty; the tag closes the file.
  yield Buffer.concat([cipher.final(), cipher.getAuthTag()]);
}

/** Whether a file starts like an encrypted backup. */
export function isEncryptedBackup(path: string): boolean {
  const fd = fs.openSync(path, 'r');
  try {
    const head = Buffer.alloc(MAGIC.length);
    const read = fs.readSync(fd, head, 0, MAGIC.length, 0);
    return read === MAGIC.length && head.equals(MAGIC);
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Decrypts an encrypted backup to `dest`. Throws, and removes `dest`, when the passphrase
 * is wrong or the file was changed, so a damaged backup is never restored.
 */
export async function decryptBackup(src: string, dest: string, passphrase: string): Promise<void> {
  const size = fs.statSync(src).size;
  if (size < HEADER_BYTES + TAG_BYTES) throw new Error('Backup file is too short');

  const fd = fs.openSync(src, 'r');
  const header = Buffer.alloc(HEADER_BYTES);
  const tag = Buffer.alloc(TAG_BYTES);
  try {
    fs.readSync(fd, header, 0, HEADER_BYTES, 0);
    fs.readSync(fd, tag, 0, TAG_BYTES, size - TAG_BYTES);
  } finally {
    fs.closeSync(fd);
  }
  if (!header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Not an encrypted backup');

  const salt = header.subarray(MAGIC.length, MAGIC.length + SALT_BYTES);
  const iv = header.subarray(MAGIC.length + SALT_BYTES);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFor(passphrase, salt), iv);
  decipher.setAuthTag(tag);

  try {
    await pipeline(
      fs.createReadStream(src, { start: HEADER_BYTES, end: size - TAG_BYTES - 1 }),
      decipher,
      fs.createWriteStream(dest, { mode: 0o600 })
    );
  } catch {
    fs.rmSync(dest, { force: true });
    throw new Error('Could not decrypt the backup: wrong passphrase, or the file was changed');
  }
}

/** SHA-256 of a file, as `sha256sum` prints it. */
export async function sha256File(path: string): Promise<string> {
  const hash = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(path), hash);
  return hash.digest('hex');
}
