# What still uses Mongoose

The list for removing Mongoose from the 2.0 backend (#169, #500, #750). Every resolver reads and writes through Prisma, and the server reads no data through Mongoose. What's left is the unused Solid code, the connection and index tooling, a few scripts, and the model files themselves.

Each entry says whether it's still **running** (reached by a request or a command), **dead** (nothing reaches it), or **tooling** (only an operator command or a test uses it), and what replaces it.

## Index tooling: done

`pnpm db:model-indexes` and `setup indexes` no longer load any Mongoose model or connect through Mongoose (#169 step 3). The plan is `MODEL_INDEXES` (`messages`, `posts`, `users`, `rosters`, `votes`, `messagerooms`, `presences` and `typings`) plus `PRISMA_ONLY_INDEXES`, both in `app/data/utils/prismaOnlyIndexes.ts`, and the commands go through Prisma's `$runCommandRaw`. A test fails if `MODEL_INDEXES` differs from what the eight models declare; it goes with the model files.

## Data read through Mongoose: none

The last three, the `MessageRoom.messages`, `Notification.userBy` and `Notification.post` fallbacks in `app/data/types`, never ran. The schema drops resolvers written in the type files (#842), and `chatResolver` and `notificationResolver` already serve those fields through Prisma. They're removed in #169 step 1.

## Running: connection and health

| File                                   | What it does                                          | Replace with                                                                        |
| -------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `app/server.ts:38`                     | `mongoose.connect` at startup                         | nothing; Prisma connects on first query                                             |
| `app/server.ts:72`                     | health check reads `mongoose.connection.readyState`   | a Prisma ping (`$runCommandRaw({ ping: 1 })`)                                       |
| `app/server.ts:137`                    | `mongoose.disconnect` on shutdown                     | `disconnectPrisma()` alone                                                          |
| `app/data/utils/databaseConnection.ts` | Mongoose connect options and the startup index switch | remove with the connection                                                          |
| `app/data/types/scalars.ts`            | `ObjectId` scalar uses `mongoose.Types.ObjectId`      | a 24-character hex check that returns the string, since Prisma takes ids as strings |
| `app/types/express.ts`                 | `userDoc?: Mongoose.UserDocument` on the request      | the Prisma user type                                                                |

## Solid: removed

The Solid runtime code (`app/solid/`) and the `SolidConnection` model are removed (#169 step 2). Their operations were already out of the API (#748), and nothing else imported them. The 2.1 work keeps its history and its own pull request (#511).

Existing `solidconnections` records stay in the database. Nothing deletes them, and the index commands never built indexes for that collection.

## Tooling

| File                                | What it does                                      | Replace with                                    |
| ----------------------------------- | ------------------------------------------------- | ----------------------------------------------- |
| `scripts/repair-bot-reports.ts`     | raw driver calls through `mongoose.connection.db` | the `mongodb` driver                            |
| `scripts/seed-data.ts`              | seeds through the `User` and `Post` models        | Prisma                                          |
| `scripts/prisma-mongoose-parity.ts` | compares Mongoose and Prisma reads                | remove; it has no purpose once Mongoose is gone |

## Indexes

Before a model file goes, its indexes must still be built some other way, or a new instance won't get them:

- **Unique indexes** come from the Prisma schema through `db:unique-indexes`, so they're safe.
- **Other indexes** come from `MODEL_INDEXES` and `PRISMA_ONLY_INDEXES`. `MODEL_INDEXES` differs from the `@@index` entries in `prisma/schema` for the same collections; lining them up is a separate follow-up.
- **Nothing drops indexes.** The index commands only create missing ones, so an existing database keeps everything it has.

#900 dropped the non-unique `rosters` indexes (`userId`, `buddyId`, `status`) from the plan, because nothing loaded `Roster` any more. `MODEL_INDEXES` keeps them until the roster migration has run (#183).

## Model files and their tests

23 model files in `app/data/models/`, `app/types/mongoose.ts`, and one schema test per model in `__tests__/unit/models/schema/`. They go last, after the sections above, together with the `mongoose` dependency in `package.json`.

`Roster` has an extra condition in #169: it goes only after the blocked-roster migration to `UserBlock` (#508) is verified.

## Order

1. The three field fallbacks: removed, since they never ran, and the index tooling loads its own models.
2. Remove the Solid runtime code and its model.
3. Index list: done. It's a static list, and the index commands run through Prisma.
4. Connection, health check, `ObjectId` scalar and request types.
5. Scripts.
6. Model files, `app/types/mongoose.ts`, their tests and the `mongoose` dependency.

Each step can merge on its own, and lint, type-check, the build and the full test suite pass after each.
