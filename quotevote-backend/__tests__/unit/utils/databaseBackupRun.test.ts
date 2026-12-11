import { EventEmitter } from 'events';
import fs from 'fs';
import type { ChildProcess } from 'child_process';
import type { PrismaClient } from '@prisma/client';
import {
  checkDatabase,
  clientFor,
  listCollections,
  startTool,
  toolFinished,
  withToolConfig,
} from '~/data/utils/databaseBackupRun';

function fakeChild(): ChildProcess {
  return new EventEmitter() as unknown as ChildProcess;
}

describe('database backup runner (#870)', () => {
  describe('toolFinished', () => {
    it('resolves on a clean exit', async () => {
      const child = fakeChild();
      const done = toolFinished(child, 'mongodump');
      child.emit('close', 0);
      await expect(done).resolves.toBeUndefined();
    });

    it('reports the exit code of a failed run', async () => {
      const child = fakeChild();
      const done = toolFinished(child, 'mongorestore');
      child.emit('close', 2);
      await expect(done).rejects.toThrow('mongorestore exited with code 2');
    });

    it('says how to get the tool when it is missing', async () => {
      const child = fakeChild();
      const done = toolFinished(child, 'mongodump');
      child.emit('error', Object.assign(new Error('spawn'), { code: 'ENOENT' }));
      await expect(done).rejects.toThrow(
        'mongodump not found. Install the MongoDB Database Tools.'
      );
    });

    it('reports any other start failure without details', async () => {
      const child = fakeChild();
      const done = toolFinished(child, 'mongodump');
      child.emit('error', Object.assign(new Error('secret detail'), { code: 'EACCES' }));
      await expect(done).rejects.toThrow('mongodump failed to start');
    });
  });

  it('starts a tool with its output piped', async () => {
    const child = startTool(process.execPath, ['-e', 'process.stdout.write("ok")']);
    let out = '';
    child.stdout?.on('data', (d: Buffer) => (out += d.toString()));
    await toolFinished(child, 'node');
    expect(out).toBe('ok');
  });

  it('keeps the connection string in a private file that is removed afterwards', async () => {
    let seen = '';
    const result = await withToolConfig('mongodb://u:p@h/db', async (configPath) => {
      seen = configPath;
      expect(fs.readFileSync(configPath, 'utf8')).toBe('uri: "mongodb://u:p@h/db"\n');
      expect(fs.statSync(configPath).mode & 0o777).toBe(0o600);
      return 42;
    });
    expect(result).toBe(42);
    expect(fs.existsSync(seen)).toBe(false);
  });

  it('removes the file even when the run fails', async () => {
    let seen = '';
    await expect(
      withToolConfig('mongodb://h/db', async (configPath) => {
        seen = configPath;
        throw new Error('boom');
      })
    ).rejects.toThrow('boom');
    expect(fs.existsSync(seen)).toBe(false);
  });

  describe('listCollections', () => {
    it('returns the names, sorted', async () => {
      const prisma = {
        $runCommandRaw: jest
          .fn()
          .mockResolvedValue({ cursor: { firstBatch: [{ name: 'users' }, { name: 'posts' }] } }),
      } as unknown as PrismaClient;
      await expect(listCollections(prisma)).resolves.toEqual(['posts', 'users']);
    });

    it('returns nothing for an empty reply', async () => {
      const prisma = { $runCommandRaw: jest.fn().mockResolvedValue({}) } as unknown as PrismaClient;
      await expect(listCollections(prisma)).resolves.toEqual([]);
    });
  });

  it('runs the data check through the given client', async () => {
    const run = jest.fn().mockResolvedValue({ cursor: { firstBatch: [] }, n: 0 });
    const report = await checkDatabase({ $runCommandRaw: run } as unknown as PrismaClient, 'x');
    expect(report.tool).toBe('data-check');
    expect(report.database).toBe('x');
    expect(run).toHaveBeenCalled();
  });

  it('makes a client for a given connection string', async () => {
    const client = clientFor('mongodb://127.0.0.1:1/unused');
    expect(typeof client.$runCommandRaw).toBe('function');
    await client.$disconnect();
  });
});
