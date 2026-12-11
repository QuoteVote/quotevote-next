import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Prisma, PrismaClient } from '@prisma/client';
import { runDataCheck } from '~/data/utils/dataCheck';
import { toolConfig } from '~/data/utils/databaseBackup';
import type { DataCheckEnum, DataCheckModel, DataCheckReport } from '~/types/dataCheck';

/**
 * The parts of `pnpm db:backup` and `pnpm db:restore` that touch a database or run
 * MongoDB's tools (#870). Kept apart from `databaseBackup.ts`, which is all plain logic.
 */

/** A Prisma client for one connection string, closed by the caller. */
export function clientFor(url: string): PrismaClient {
  return new PrismaClient({ datasourceUrl: url });
}

/** The data check report (#183) for a database: counts, indexes and unreadable records. */
export async function checkDatabase(
  prisma: PrismaClient,
  database: string
): Promise<DataCheckReport> {
  return runDataCheck({
    run: (command) => prisma.$runCommandRaw(command as Prisma.InputJsonObject),
    database,
    models: Prisma.dmmf.datamodel.models as unknown as DataCheckModel[],
    enums: Prisma.dmmf.datamodel.enums as unknown as DataCheckEnum[],
  });
}

/** Names of the collections in a database. */
export async function listCollections(prisma: PrismaClient): Promise<string[]> {
  const result = (await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true })) as {
    cursor?: { firstBatch?: { name: string }[] };
  };
  return (result.cursor?.firstBatch ?? []).map((c) => c.name).sort();
}

/**
 * Writes the connection string to a private config file for `mongodump` or `mongorestore`,
 * runs `run` with its path, and removes the file afterwards.
 */
export async function withToolConfig<T>(
  uri: string,
  run: (configPath: string) => Promise<T>
): Promise<T> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qv-backup-'));
  const configPath = path.join(dir, 'tool.yaml');
  fs.writeFileSync(configPath, toolConfig(uri), { mode: 0o600 });
  try {
    return await run(configPath);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Starts a MongoDB tool. Its messages go to this terminal; its output stream is piped. */
export function startTool(command: string, args: string[]): ChildProcess {
  return spawn(command, args, { stdio: ['ignore', 'pipe', 'inherit'] });
}

/** Resolves when the tool exits cleanly, with a readable error when it doesn't. */
export function toolFinished(child: ChildProcess, command: string): Promise<void> {
  return new Promise((resolve, reject) => {
    child.on('error', (err: NodeJS.ErrnoException) => {
      reject(
        new Error(
          err.code === 'ENOENT'
            ? `${command} not found. Install the MongoDB Database Tools.`
            : `${command} failed to start`
        )
      );
    });
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code}`));
    });
  });
}
