# Database upgrades

Each Quote.Vote database records which version of the data layout it follows. When a release needs to change existing data, it ships an upgrade step, and every instance runs the same command to bring its database up to date. The same path works for the flagship site and for independently hosted instances.

## Running it

The command ships with the backend, so it runs inside the deployed container as well as from a checkout. It uses the same `DATABASE_URL` as the backend.

```bash
node dist/app/setup.js upgrade           # report only: current version and what would run
node dist/app/setup.js upgrade --apply   # run the steps this database still needs
pnpm db:upgrade [--apply]                # the same, from quotevote-backend
```

The report looks like this:

```
Database version: 0 (none recorded yet)
This release: version 1
Would run:
  1. Quote.Vote 2.0 baseline (2.0.0)
Report only. Run with --apply to upgrade.
```

Once a database is up to date, the command says `Up to date. Nothing to run.` Running it again is always safe.

## When to run it

- **A new instance:** once, after `setup indexes --apply`. See [instance-setup.md](instance-setup.md).
- **An existing database moving to 2.0:** once, after the switch checks in [deployment.md](../deployment.md#switching-from-the-current-api).
- **Every later release:** right after deploying the backend. The release notes say when a release adds a step. Take a backup first, and run the report before `--apply` to see what will change.

## How it works

- The version is kept in a single document in the `databaseversion` collection: the version number and, for each step applied, its version, release, name and when it ran.
- Steps run in version order, one at a time. Each step is recorded as soon as it finishes, so if one fails, the steps before it stay applied, and the next run starts again at the failed step.
- Only one run at a time can apply steps. A second run started meanwhile stops with "Another upgrade is running on this database. Nothing was changed." A run that died part way holds that lock for at most 30 minutes.
- An older release run against a newer database refuses to do anything, and says to deploy the matching release.
- The first version of Quote.Vote never reads `databaseversion`, so the record doesn't affect a rollback to it.

## Version 1: the 2.0 baseline

Version 1 marks a database as following the Quote.Vote 2.0 layout. It changes no data. A database written by the first version of Quote.Vote already works with 2.0 as it is, and indexes are built by `setup indexes` and the switch checks, not by upgrade steps. Existing and new instances both record version 1, and every later step starts from there.

## Adding a step

Steps live in `quotevote-backend/app/data/upgrades/steps.ts`. To add one:

1. Append `{ version: <last + 1>, release: '<x.y.z>', name, run }`. Never edit, reorder or remove a step that has shipped, since instances may already have run it.
2. Write `run` so it's safe to run again if it stopped part way: check what's already there before changing it, and only add fields or records rather than removing them.
3. Keep user ids as they are. They're the permanent link to an account; email and username can change. For example, linking a Solid WebID to an account adds the WebID to the existing user, keyed by its id.
4. Add an integration test (`__tests__/integration/prisma-*.test.ts`) that runs the step on legacy-shaped records, runs it twice, and checks that existing data is kept.
5. Mention the step in the release notes, so operators know to run `upgrade --apply`.

Upgrade steps change data only. Index changes stay with `pnpm db:model-indexes` and `pnpm db:unique-indexes`, which check for conflicts before building anything.
