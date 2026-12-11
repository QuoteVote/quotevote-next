# What still uses Mongoose

The list for removing Mongoose from the 2.0 backend (#169, #500, #750). Once #900 removes `getRoster`, every resolver reads and writes through Prisma. What's left is three field fallbacks, the unused Solid code, the connection and index tooling, a few scripts, and the model files themselves.

Each entry says whether it's still **running** (reached by a request or a command), **dead** (nothing reaches it), or **tooling** (only an operator command or a test uses it), and what replaces it.

## Models the server loads

The server loads a Mongoose model only when something imports it. Today `~/data/schema` loads four:

| Model     | Loaded by                                                          | After #900     |
| --------- | ------------------------------------------------------------------ | -------------- |
| `Message` | `app/data/types/MessageRoom.ts`                                    | loaded         |
| `Post`    | `app/data/types/Notification.ts`                                   | loaded         |
| `User`    | `app/data/types/Notification.ts` (and `rosterResolver` until #900) | loaded         |
| `Roster`  | `rosterResolver`                                                   | **not loaded** |

The other 20 model files are imported only by `app/data/models/index.ts` and their own tests. Nothing in a request path loads them.

This matters for `pnpm db:model-indexes` and `setup indexes`. Both build the indexes of the models `~/data/schema` loads, plus `PRISMA_ONLY_INDEXES`. So that list has to grow as models drop out (see "Indexes" below).

## Running: data read through Mongoose

| File                                | What it does                                                                   | Replace with                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `app/data/types/MessageRoom.ts:74`  | `messages` field falls back to `Message.find` when the parent didn't load them | `context.prisma.message.findMany`, with the same deleted and legacy-field handling as `chatResolver` |
| `app/data/types/Notification.ts:28` | `userBy` falls back to `User.findById`                                         | `context.prisma.user.findUnique` with the public user select                                         |
| `app/data/types/Notification.ts:32` | `post` falls back to `Post.findById`                                           | `context.prisma.post.findUnique`                                                                     |

These three are the last runtime data access. Once they're on Prisma, the server reads nothing through Mongoose.

## Running: connection and health

| File                                   | What it does                                          | Replace with                                                                        |
| -------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `app/server.ts:38`                     | `mongoose.connect` at startup                         | nothing; Prisma connects on first query                                             |
| `app/server.ts:72`                     | health check reads `mongoose.connection.readyState`   | a Prisma ping (`$runCommandRaw({ ping: 1 })`)                                       |
| `app/server.ts:137`                    | `mongoose.disconnect` on shutdown                     | `disconnectPrisma()` alone                                                          |
| `app/data/utils/databaseConnection.ts` | Mongoose connect options and the startup index switch | remove with the connection                                                          |
| `app/data/types/scalars.ts`            | `ObjectId` scalar uses `mongoose.Types.ObjectId`      | a 24-character hex check that returns the string, since Prisma takes ids as strings |
| `app/types/express.ts`                 | `userDoc?: Mongoose.UserDocument` on the request      | the Prisma user type                                                                |

## Dead: Solid

| File                                 | Uses                                          |
| ------------------------------------ | --------------------------------------------- |
| `app/solid/client/solidClient.ts`    | `SolidConnection.findOne`                     |
| `app/solid/sync/syncService.ts`      | `SolidConnection.findOne`, `findOneAndUpdate` |
| `app/data/models/SolidConnection.ts` | the model                                     |

The Solid operations are out of the API (#748), and nothing outside `app/solid/` imports this code. #169 asks to remove it from 2.0 and keep the history for 2.1. Existing `solidconnections` records stay in the database; nothing here deletes them.

## Tooling

| File                                           | What it does                                             | Replace with                                                               |
| ---------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------- |
| `app/data/utils/modelIndexRun.ts`              | reads `mongoose.modelNames()` for the index plan         | a static index list, like `PRISMA_ONLY_INDEXES`, covering every collection |
| `scripts/model-indexes.ts`, `app/setup/cli.ts` | connect through Mongoose to run the index plan and setup | the `mongodb` driver, or Prisma's `$runCommandRaw`                         |
| `scripts/repair-bot-reports.ts`                | raw driver calls through `mongoose.connection.db`        | the `mongodb` driver                                                       |
| `scripts/seed-data.ts`                         | seeds through the `User` and `Post` models               | Prisma                                                                     |
| `scripts/prisma-mongoose-parity.ts`            | compares Mongoose and Prisma reads                       | remove; it has no purpose once Mongoose is gone                            |

## Indexes

Before a model file goes, its indexes must still be built some other way, or a new instance won't get them:

- **Unique indexes** come from the Prisma schema through `db:unique-indexes`, so they're safe.
- **Other indexes** come from the loaded Mongoose models. A collection that loses its loaded model needs an entry in `PRISMA_ONLY_INDEXES` (and its `@@index` in `prisma/schema`) first.
- **Nothing drops indexes.** The index commands only create missing ones, so an existing database keeps everything it has.

`rosters` is the first case. After #900 its non-unique indexes (`userId`, `buddyId`, `status`) are no longer built by `db:model-indexes`, though its unique `userId` + `buddyId` index still is. `rosters` is only read by the roster migration audit (#508), so this has no effect on requests.

## Model files and their tests

24 model files in `app/data/models/`, `app/types/mongoose.ts`, and one schema test per model in `__tests__/unit/models/schema/`. They go last, after the sections above, together with the `mongoose` dependency in `package.json`.

`Roster` has an extra condition in #169: it goes only after the blocked-roster migration to `UserBlock` (#508) is verified.

## Order

1. The three field fallbacks to Prisma.
2. Remove the Solid runtime code and its model.
3. Index list: move every collection's indexes into a static list, then switch `modelIndexRun` off `mongoose.modelNames()`.
4. Connection, health check, `ObjectId` scalar and request types.
5. Scripts.
6. Model files, `app/types/mongoose.ts`, their tests and the `mongoose` dependency.

Each step can merge on its own, and lint, type-check, the build and the full test suite pass after each.
