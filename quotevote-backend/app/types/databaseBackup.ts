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
