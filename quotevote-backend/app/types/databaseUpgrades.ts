/** Runs one raw MongoDB command, as `prisma.$runCommandRaw` does. */
export type RawCommandRunner = (command: Record<string, unknown>) => Promise<unknown>;

/** What an upgrade step gets to work with. */
export interface UpgradeStepContext {
  run: RawCommandRunner;
  log: (line: string) => void;
}

/**
 * One database upgrade step (#879). Steps run once each, in version order. A step must be safe
 * to run again if it stopped part way: check before changing, and only add, never remove.
 */
export interface UpgradeStep {
  /** 1, 2, 3, ...: the database version after this step. */
  version: number;
  /** The release that introduced the step, e.g. `2.0.0`. */
  release: string;
  name: string;
  run: (context: UpgradeStepContext) => Promise<void>;
}

/** A step already applied, as recorded in the database. */
export interface AppliedUpgradeStep {
  version: number;
  release: string;
  name: string;
  appliedAt: Date;
}

export interface DatabaseVersionState {
  /** 0 when the database has no version recorded yet. */
  version: number;
  applied: AppliedUpgradeStep[];
}

export interface UpgradePlan {
  current: number;
  latest: number;
  pending: UpgradeStep[];
}

export interface UpgradeResult extends UpgradePlan {
  applied: UpgradeStep[];
  dryRun: boolean;
}
