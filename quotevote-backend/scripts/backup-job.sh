#!/bin/sh
# One scheduled backup run (#870), the command of Dockerfile.backup.
#
# Settings:
#   DATABASE_URL        database to back up (required)
#   BACKUP_PASSPHRASE   encrypts the archive (required: a scheduled job never writes an
#                       unencrypted copy)
#   BACKUP_DIR          where the files go; mount storage that outlives the container here
#                       (default /backups)
#   BACKUP_KEEP_DAYS    backups older than this are removed after a good run (default 14)
#
# Exits non-zero if anything fails, so the scheduler shows the run as failed.
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "backup job: DATABASE_URL is not set" >&2
  exit 1
fi
if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "backup job: BACKUP_PASSPHRASE is not set; refusing to write an unencrypted backup" >&2
  exit 1
fi

exec node_modules/.bin/tsx scripts/db-backup.ts \
  --out-dir "${BACKUP_DIR:-/backups}" \
  --keep-days "${BACKUP_KEEP_DAYS:-14}"
