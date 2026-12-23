/** A file in the backup folder, as `expiredBackups` sees it. */
export interface BackupFile {
  name: string;
  modified: Date;
}

/** What `checkRestoreTarget` needs to decide whether a restore may go ahead. */
export interface RestoreTarget {
  /** The database the backup was taken from, as recorded in its check report. */
  sourceDatabase: string;
  /** Where the restore would write. */
  targetUrl: string;
  /** The live database (`DATABASE_URL`), if set. */
  liveUrl?: string;
  /** Collections already in the target database. */
  targetCollections: string[];
}

/** What a failed backup run's alert says (#870). Never the connection string or a secret. */
export interface BackupFailure {
  /** The database the run was backing up, or `unknown` if it couldn't be read. */
  database: string;
  /** When the run started. */
  startedAt: Date;
  /** Why it failed, with anything that could hold a secret removed. */
  reason: string;
}

/** The alert email itself. */
export interface BackupAlertEmail {
  subject: string;
  text: string;
}

/** How sending the alert went. Sending never throws: a failed backup must still exit 1. */
export type BackupAlertResult = 'sent' | 'not-configured' | 'failed';
