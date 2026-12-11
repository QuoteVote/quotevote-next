import fs from 'fs';
import os from 'os';
import path from 'path';
import { Readable } from 'stream';
import {
  backupBaseName,
  checkRestoreTarget,
  decryptBackup,
  encryptChunks,
  expiredBackups,
  isEncryptedBackup,
  parseMongoUrl,
  sha256File,
  toolConfig,
} from '~/data/utils/databaseBackup';

describe('database backup helpers (#870)', () => {
  describe('parseMongoUrl', () => {
    it('reads hosts and database, never the credentials', () => {
      expect(parseMongoUrl('mongodb://user:secret@db1:27017,db2:27017/quotevote?rs=rs0')).toEqual({
        hosts: 'db1:27017,db2:27017',
        database: 'quotevote',
      });
      expect(parseMongoUrl('mongodb+srv://u:p@Cluster0.example.net/live')).toEqual({
        hosts: 'cluster0.example.net',
        database: 'live',
      });
    });

    it('returns an empty database name when none is given', () => {
      expect(parseMongoUrl('mongodb://localhost:27017').database).toBe('');
      expect(parseMongoUrl('mongodb://localhost:27017/?directConnection=true').database).toBe('');
    });

    it('rejects anything that is not a MongoDB URL', () => {
      expect(() => parseMongoUrl('postgres://localhost/db')).toThrow('Not a MongoDB');
    });
  });

  it('names backups by database and UTC time', () => {
    expect(backupBaseName('quotevote', new Date('2026-12-11T09:05:07.123Z'))).toBe(
      'quotevote-quotevote-20261211T090507Z'
    );
  });

  describe('checkRestoreTarget', () => {
    const base = {
      sourceDatabase: 'quotevote',
      liveUrl: 'mongodb://u:p@db1:27017/quotevote',
      targetCollections: [],
    };

    it('allows an empty, separately named database', () => {
      expect(
        checkRestoreTarget({ ...base, targetUrl: 'mongodb://db1:27017/quotevote_restore' })
      ).toBeNull();
    });

    it('refuses the database the backup came from, on any host', () => {
      expect(
        checkRestoreTarget({ ...base, targetUrl: 'mongodb://elsewhere:27017/quotevote' })
      ).toMatch(/database the backup was taken from/);
    });

    it('refuses the live database', () => {
      expect(
        checkRestoreTarget({
          ...base,
          sourceDatabase: 'other',
          targetUrl: 'mongodb://x:y@DB1:27017/quotevote?retryWrites=true',
        })
      ).toMatch(/live database/);
    });

    it('refuses a database that already has collections', () => {
      expect(
        checkRestoreTarget({
          ...base,
          targetUrl: 'mongodb://db1:27017/quotevote_restore',
          targetCollections: ['system.views', 'users'],
        })
      ).toMatch(/already has 1 collection/);
    });

    it('needs a database name', () => {
      expect(checkRestoreTarget({ ...base, targetUrl: 'mongodb://db1:27017/' })).toMatch(
        /must name the database/
      );
    });
  });

  describe('expiredBackups', () => {
    const now = new Date('2026-12-11T00:00:00Z');
    const day = 24 * 60 * 60 * 1000;
    const at = (daysAgo: number): Date => new Date(now.getTime() - daysAgo * day);

    it('lists only this database’s backup files older than the limit', () => {
      const files = [
        { name: 'quotevote-live-20261201T000000Z.archive.gz', modified: at(10) },
        { name: 'quotevote-live-20261201T000000Z.check.json', modified: at(10) },
        { name: 'quotevote-live-20261201T000000Z.sha256', modified: at(10) },
        { name: 'quotevote-live-20261209T000000Z.archive.gz.enc', modified: at(2) },
        { name: 'quotevote-other-20261201T000000Z.archive.gz', modified: at(10) },
        { name: 'quotevote-live-notes.txt', modified: at(10) },
      ];
      expect(expiredBackups(files, 'live', 7, now)).toEqual([
        'quotevote-live-20261201T000000Z.archive.gz',
        'quotevote-live-20261201T000000Z.check.json',
        'quotevote-live-20261201T000000Z.sha256',
      ]);
    });

    it('keeps everything inside the limit', () => {
      const files = [{ name: 'quotevote-live-x.archive.gz', modified: at(6) }];
      expect(expiredBackups(files, 'live', 7, now)).toEqual([]);
    });
  });

  it('writes the connection string as a quoted config value', () => {
    expect(toolConfig('mongodb://u:p"q@h/db')).toBe('uri: "mongodb://u:p\\"q@h/db"\n');
  });

  describe('encryption', () => {
    let dir: string;
    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-test-'));
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    async function encryptTo(file: string, data: Buffer, passphrase: string): Promise<void> {
      const chunks: Buffer[] = [];
      const source = Readable.from([data.subarray(0, 1000), data.subarray(1000)]);
      for await (const c of encryptChunks(source, passphrase)) chunks.push(c);
      fs.writeFileSync(file, Buffer.concat(chunks));
    }

    it('round-trips and never stores the plain data', async () => {
      const data = Buffer.from('member data '.repeat(500));
      const enc = path.join(dir, 'b.archive.gz.enc');
      const out = path.join(dir, 'b.archive.gz');
      await encryptTo(enc, data, 'correct horse');

      expect(isEncryptedBackup(enc)).toBe(true);
      expect(fs.readFileSync(enc).includes(Buffer.from('member data'))).toBe(false);

      await decryptBackup(enc, out, 'correct horse');
      expect(fs.readFileSync(out).equals(data)).toBe(true);
    });

    it('refuses a wrong passphrase and leaves no output', async () => {
      const enc = path.join(dir, 'b.enc');
      const out = path.join(dir, 'b.out');
      await encryptTo(enc, Buffer.from('x'.repeat(2000)), 'right');
      await expect(decryptBackup(enc, out, 'wrong')).rejects.toThrow(/wrong passphrase/);
      expect(fs.existsSync(out)).toBe(false);
    });

    it('refuses a changed file', async () => {
      const enc = path.join(dir, 'b.enc');
      const out = path.join(dir, 'b.out');
      await encryptTo(enc, Buffer.from('y'.repeat(2000)), 'pass');
      const bytes = fs.readFileSync(enc);
      bytes[100] ^= 0xff;
      fs.writeFileSync(enc, bytes);
      await expect(decryptBackup(enc, out, 'pass')).rejects.toThrow(/file was changed/);
      expect(fs.existsSync(out)).toBe(false);
    });

    it('tells a plain archive from an encrypted one', () => {
      const plain = path.join(dir, 'p.archive.gz');
      fs.writeFileSync(plain, Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00]));
      expect(isEncryptedBackup(plain)).toBe(false);
    });
  });

  it('hashes a file like sha256sum', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-hash-'));
    const file = path.join(dir, 'f');
    fs.writeFileSync(file, 'abc');
    expect(await sha256File(file)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('database backup edge cases (#870)', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-edge-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('allows a restore when no live database is set', () => {
    expect(
      checkRestoreTarget({
        sourceDatabase: 'live',
        targetUrl: 'mongodb://db1:27017/live_copy',
        targetCollections: [],
      })
    ).toBeNull();
  });

  it('allows the same database name on the live host only when it differs from the source', () => {
    expect(
      checkRestoreTarget({
        sourceDatabase: 'live',
        liveUrl: 'mongodb://db1:27017/live',
        targetUrl: 'mongodb://db1:27017/other',
        targetCollections: [],
      })
    ).toBeNull();
  });

  it('skips empty chunks while encrypting', async () => {
    const chunks: Buffer[] = [];
    const source = Readable.from([Buffer.alloc(0), Buffer.from('abc')]);
    for await (const c of encryptChunks(source, 'p')) chunks.push(c);
    const file = path.join(dir, 'e.enc');
    fs.writeFileSync(file, Buffer.concat(chunks));
    await decryptBackup(file, path.join(dir, 'out'), 'p');
    expect(fs.readFileSync(path.join(dir, 'out'), 'utf8')).toBe('abc');
  });

  it('rejects a file too short to be a backup', async () => {
    const file = path.join(dir, 'short');
    fs.writeFileSync(file, 'QVBK1');
    expect(isEncryptedBackup(file)).toBe(true);
    await expect(decryptBackup(file, path.join(dir, 'out'), 'p')).rejects.toThrow('too short');
  });

  it('rejects a plain archive passed for decryption', async () => {
    const file = path.join(dir, 'plain');
    fs.writeFileSync(file, Buffer.alloc(100, 1));
    await expect(decryptBackup(file, path.join(dir, 'out'), 'p')).rejects.toThrow(
      'Not an encrypted backup'
    );
  });

  it('treats a file shorter than the marker as plain', () => {
    const file = path.join(dir, 'tiny');
    fs.writeFileSync(file, 'QV');
    expect(isEncryptedBackup(file)).toBe(false);
  });
});
