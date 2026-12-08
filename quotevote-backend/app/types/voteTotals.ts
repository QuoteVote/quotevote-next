import type { PrismaClient } from '@prisma/client';

export type VoteTotalsPrisma = Pick<PrismaClient, 'vote' | 'post' | '$runCommandRaw'>;

/** One post whose stored totals don't match its live votes. */
export interface VoteTotalsChange {
  postId: string;
  stored: { up: number; down: number };
  live: { up: number; down: number };
  /** Set by a write run: false when the post changed after it was read, so it was left alone. */
  written?: boolean;
}

export interface VoteTotalsReport {
  postsChecked: number;
  changes: VoteTotalsChange[];
  written: boolean;
}
