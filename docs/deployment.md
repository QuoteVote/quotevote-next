# Deploying Quote.Vote 2.0

Part of #175. This covers how the new backend (`quotevote-backend`) and the frontend (`quotevote-frontend`) are built, configured, deployed and rolled back. It links to the guides that already cover single steps instead of repeating them.

Three parts run together:

- **MongoDB**, as a replica set. Prisma needs transactions, and MongoDB only allows them on a replica set. A single-node replica set works.
- **The backend**, a container built from `quotevote-backend/Dockerfile`. Run **one copy** of it; see [One backend copy](#one-backend-copy).
- **The frontend**, a Next.js build that talks to the backend over HTTP and WebSocket.

## Backend

### Build

From `quotevote-backend`:

```bash
docker build -t quotevote-backend .
```

The image installs with the same pnpm major as CI, generates the Prisma client, compiles TypeScript to `dist/`, and keeps only production dependencies. It runs `node dist/app/start.js` as the `node` user, on port 4000 by default.

Without Docker, the same steps are `pnpm install --frozen-lockfile`, `pnpm build` and `pnpm start`.

### Environment

The backend requires `DATABASE_URL`, `MONGO_URI`, and `JWT_SECRET`. Transactional email has additional requirements noted below.

| Variable | What it does |
|---|---|
| `DATABASE_URL` | The database, for Prisma. Must point at a replica set (`?replicaSet=...`). |
| `MONGO_URI` | The same database, for the older Mongoose models. Use the same value as `DATABASE_URL`. |
| `JWT_SECRET` | Signs sign-in tokens. The frontend needs the same value (see below). Without it, sign-in is insecure and the server logs an error. |
| `NODE_ENV` | `production` in the image. The server only builds indexes when it starts with `development` or `test`; with any other value, or none, it never does (#730, #747). Elsewhere they're built on purpose with the steps below. |
| `PORT` | Port to listen on. The server defaults to `4000`; set `PORT` explicitly when enabling transactional email because the mail helper requires it. |
| `CLIENT_URL` | The frontend's address, such as `https://example.org`. CORS allows it, and links in emails (invite approval, password reset) point at it. |
| `CORS_EXTRA_ORIGINS` | Optional. More site addresses CORS allows, separated by commas, such as `https://beta.example.org`. Use it while the site moves from one address to another; emails still link to `CLIENT_URL`. |
| `TRUST_PROXY` | Set when the backend runs behind the hosting platform's proxy, usually `1`, so rate limits see each visitor's address instead of the proxy's. |
| `SENDGRID_API_KEY`, `SENDGRID_SENDER_EMAIL` | Sending email: invites, invite approvals, password resets, newsletter confirmations and the contact form. See [newsletter.md](backend/newsletter.md). |
| `MONGODB_URI` | Set to the same value as `MONGO_URI` when enabling transactional email. The mail helper validates this alias before sending. |
| `TO_INVESTOR_EMAIL` | Where the investor contact form is sent. Optional. |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE` | Error tracking, off unless `SENTRY_DSN` is set. See [error-tracking.md](backend/error-tracking.md). |
| `LOG_LEVEL` | Defaults to `info`. |

`SENDGRID_MOCK_BASE_URL` is for local tests only, and the backend ignores it when `NODE_ENV` is `production`.

### Run and check

- **Health:** `GET /health` answers `{"status":"ok"}` once the server is listening. The image's Docker health check calls it, and the hosting platform's health check can too.
- **Shutdown:** the server stops cleanly on `SIGTERM`, so a redeploy doesn't cut requests off midway.
- **GraphQL:** served at `/graphql`, with subscriptions over WebSocket on the same path.

### One backend copy

Run the backend as a single copy (one replica or instance). Don't scale it out or turn on autoscaling.

Live updates (new and deleted chat messages, typing, presence and notifications) are passed between connections inside the backend process (`app/data/utils/pubsub.ts`). With two copies, a member connected to one copy never gets the updates caused by a request that went to the other: their chat stops updating until they reload, with no error anywhere. The rest of the backend keeps its shared state in the database, so live updates are what ties it to one copy.

To run more than one copy, live updates first need a shared channel between the copies, such as Redis pub/sub. That's tracked in #798. A redeploy that starts the new copy before stopping the old one is fine: live updates can be split only for the few seconds both run, and open connections move to the new copy when the old one stops.

## Frontend

### Build

From `quotevote-frontend`, with the settings below in the build environment:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

`NEXT_PUBLIC_` values are written into the build, so rebuild whenever one of them changes.

### Environment

| Variable | When | What it does |
|---|---|---|
| `NEXT_PUBLIC_SERVER_URL` | build | The backend's address, such as `https://api.example.org`. GraphQL is at `/graphql` on it. |
| `NEXT_PUBLIC_GRAPHQL_ENDPOINT` | build | The full GraphQL address, if it isn't `/graphql` on the server address. |
| `NEXT_PUBLIC_SITE_URL` | build | The site's own address, for page metadata and links. |
| `JWT_SECRET` | runtime | The same value as the backend's. The frontend uses it to check sign-in tokens before showing pages that need a member. |
| `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | build | Error tracking, off unless set. See [error-tracking.md](backend/error-tracking.md). |

One of `NEXT_PUBLIC_SERVER_URL` or `NEXT_PUBLIC_GRAPHQL_ENDPOINT` is required, and there is deliberately no default (#688). A build without one stops with an error instead of talking to another deployment's API. Every request the app makes uses this one address: GraphQL over HTTP and WebSocket, sign-in, and page metadata.

## A new instance

A new deployment with its own empty database is set up once, inside the deployed backend, with `node dist/app/setup.js`:

1. **Indexes:** `node dist/app/setup.js indexes --apply`
2. **Database version:** `node dist/app/setup.js upgrade --apply`
3. **First administrator:** `node dist/app/setup.js admin`
4. **Starting content, if any:** `node dist/app/setup.js demo <file.json>`

Each step is safe to run twice. See [instance-setup.md](backend/instance-setup.md).

## Switching from the current API

The new backend runs against the database the current (legacy) API has been writing to, with no copy or conversion. Take a backup first (see [Backups and restore](#backups-and-restore)). The checks below run on a staging copy first, then on the live database at a quiet time. They're listed with more detail in [rollback.md](backend/rollback.md#before-the-switch):

1. **Data check:** `pnpm data:check`, kept as the baseline. See [data-checks.md](backend/data-checks.md).
2. **Rooms with an empty member:** `pnpm rooms:audit`.
3. **Unique indexes:** `pnpm db:unique-indexes`, then `--apply`.
4. **Model indexes:** `pnpm db:model-indexes`, then `--apply`. See [model-indexes.md](backend/model-indexes.md).
5. **Buddies and blocks:** `pnpm roster:audit` for the expected counts, `pnpm roster:backfill` as a dry run, then `--apply`. Run `--apply` once more: it changes nothing and ends with `PASS`. See [rollback.md](backend/rollback.md#before-the-switch).

Then:

6. Deploy the backend with the live database settings, and wait for `/health`.
7. **Database version:** `node dist/app/setup.js upgrade`, then `--apply`. It records the 2.0 baseline and changes no data. See [database-upgrades.md](backend/database-upgrades.md).
8. Build the frontend against the new backend's address and deploy it.
9. Run the smoke test steps on the live site: sign in, the home feed, a post with its discussion, voting, a profile, messages and notifications. The automated version is in `quotevote-frontend/e2e/SMOKE.md`.
10. Watch error tracking and the backend logs.

Nothing in the switch runs `prisma db push`. It would change the indexes the current API relies on.

## Upgrading to a new release

1. Back up the database: `pnpm db:backup` (see [Backups and restore](#backups-and-restore)).
2. Deploy the new backend and wait for `/health`.
3. Run `node dist/app/setup.js upgrade` to see what the release changes, then `--apply`. If the release has no new steps, it says `Up to date. Nothing to run.`
4. Deploy the frontend.

See [database-upgrades.md](backend/database-upgrades.md).

## Backups and restore

`pnpm db:backup` and `pnpm db:restore` run from `quotevote-backend` on a machine with the [MongoDB Database Tools](https://www.mongodb.com/docs/database-tools/) (`mongodump` and `mongorestore`) installed. Neither prints the connection string or the passphrase.

### Back up

```bash
DATABASE_URL=<database> BACKUP_PASSPHRASE=<passphrase> pnpm db:backup --out-dir <folder> --keep-days <n>
```

It writes three files named `quotevote-<database>-<UTC time>`:

- `.archive.gz.enc`: the `mongodump` archive, encrypted with AES-256-GCM using `BACKUP_PASSPHRASE`. Without the passphrase it writes a plain `.archive.gz` instead. Keep the passphrase somewhere other than the backups.
- `.check.json`: every collection's count and indexes after the dump, from `pnpm data:check`.
- `.sha256`: the archive's checksum.

`--keep-days` removes this database's backups older than that many days from the same folder, after the new one is written. The files are readable only by the user that wrote them.

Run it at a quiet time. Writes made while it runs can leave a few documents' difference between the archive and its check report, which the restore check then lists.

### Restore

A restore only goes into a separate, empty database:

```bash
RESTORE_DATABASE_URL=<empty database> BACKUP_PASSPHRASE=<passphrase> pnpm db:restore --from <archive> [--drop-after]
```

- It refuses a target that is the live database (`DATABASE_URL`), has the same name as the backed-up database, or already has collections.
- It checks the archive against its checksum, and an encrypted archive against its passphrase, before restoring anything.
- After the restore it runs the data check on the copy and compares it with the backup's report. `Restore OK` means every collection, count and index matches; otherwise it lists the differences and exits with 1.
- `--drop-after` removes the copy once the check is done.

To recover data, restore into a separate database, check it, then copy back only the records that were lost. Never restore over the live database.

### Scheduled backups

`quotevote-backend/Dockerfile.backup` builds a small job image, separate from the API, with the backup scripts and the MongoDB Database Tools. Each run takes one backup and exits, so the platform's scheduler (cron) starts it, for example once a day at a quiet time.

```bash
docker build --platform linux/amd64 -f Dockerfile.backup -t quotevote-backup .
```

Settings:

| Setting | Meaning |
|---|---|
| `DATABASE_URL` | The database to back up. Required. |
| `BACKUP_PASSPHRASE` | Encrypts the archive. Required: the job refuses to run without it, so it never writes an unencrypted copy. |
| `BACKUP_DIR` | Where the files go. Default `/backups`. Mount storage here that outlives the container, such as a volume, or the files are lost when the run ends. |
| `BACKUP_KEEP_DAYS` | Backups older than this are removed after a good run. Default `14`. |
| `BACKUP_ALERT_EMAILS` | Maintainers to email when a run fails, separated by commas. Optional. Also needs `SENDGRID_API_KEY` and `SENDGRID_SENDER_EMAIL`. |

A failed run exits with 1, so the scheduler shows it as failed. With `BACKUP_ALERT_EMAILS` set, it also emails each maintainer separately with the time the run started, the database name and the reason. The email never includes the connection string, the passphrase or any backup contents, and a reason that quotes a database address or a password has it replaced. A missing `DATABASE_URL` or `BACKUP_PASSPHRASE` is alerted the same way. If the alert can't be sent, the job's log says so and the run still exits with 1. The same image runs a restore test against a separate, empty database:

```bash
docker run --rm -e RESTORE_DATABASE_URL=<empty database> -e BACKUP_PASSPHRASE=<passphrase> \
  -v <backup storage>:/backups quotevote-backup \
  node_modules/.bin/tsx scripts/db-restore.ts --from /backups/<archive> --drop-after
```

### Restore test

Run a restore with `--drop-after` into a temporary database after every change to how backups are taken, and on a regular schedule. A backup counts as good only once a restore of it has passed.

## Rolling back

Rolling back means going back to the current API. The steps are in [rollback.md](backend/rollback.md): promote the last frontend build that talks to the legacy API, stop the new backend, and copy buddies and blocks back to the rosters with `pnpm roster:rollback`. No database restore is needed.

## Before each deploy

- CI is green on the commit being deployed: lint, type-check, the frontend contract check, unit tests, the Prisma integration tests on a replica set, the container build with its health check, and the frontend build.
- A backend change that adds an index has its switch step (`pnpm db:model-indexes` or `pnpm db:unique-indexes`) run on the target database before or right after the deploy, since production doesn't build indexes when it starts.
