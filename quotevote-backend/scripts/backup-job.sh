#!/bin/sh
# One scheduled backup run (#870), the command of Dockerfile.backup.
#
# Settings:
#   DATABASE_URL          database to back up (required)
#   BACKUP_PASSPHRASE     encrypts the archive (required: a scheduled job never writes an
#                         unencrypted copy)
#   BACKUP_DIR            where the files go; mount storage that outlives the container here
#                         (default /backups)
#   BACKUP_KEEP_DAYS      backups older than this are removed after a good run (default 14)
#   BACKUP_ALERT_EMAILS   comma-separated maintainers to email when a run fails (optional;
#                         also needs SENDGRID_API_KEY and SENDGRID_SENDER_EMAIL)
#
# The checks for the required settings happen in db-backup.ts, so a missing one is alerted
# like any other failure. Exits non-zero if anything fails, so the scheduler shows the run
# as failed.
set -eu

exec node_modules/.bin/tsx scripts/db-backup.ts \
  --out-dir "${BACKUP_DIR:-/backups}" \
  --keep-days "${BACKUP_KEEP_DAYS:-14}" \
  --require-passphrase
