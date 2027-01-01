# Setting up a new instance

A new instance (its own backend, database and frontend) starts with an empty database. Four steps get it ready: the indexes, the database version, the first administrator, and optionally some starting tags and posts. Each step is safe to run twice.

The setup ships with the backend, so it runs inside the deployed container as well as from a checkout:

```bash
node dist/app/setup.js <step>      # in the container, from /app
pnpm setup:instance <step>         # from quotevote-backend, with DATABASE_URL set
```

It needs `DATABASE_URL` (and `MONGO_URI` for the index step if it differs), the same ones the backend uses. It prints names and counts only, never passwords or record contents.

## 1. Indexes

```bash
node dist/app/setup.js indexes           # report only, changes nothing
node dist/app/setup.js indexes --apply   # build what's missing
```

The same checks as the switch steps: the model indexes (`pnpm db:model-indexes`, including the collections only Prisma uses) and the unique indexes (`pnpm db:unique-indexes`). Any conflict, or records that would break a unique index, stops it before anything is changed. Nothing is ever dropped. See [model-indexes.md](model-indexes.md).

## 2. Database version

```bash
node dist/app/setup.js upgrade --apply
```

Records that the database follows the Quote.Vote 2.0 layout, so later releases can upgrade it the same way as every other instance. On a new database it changes nothing else. See [database-upgrades.md](database-upgrades.md).

## 3. First administrator

```bash
node dist/app/setup.js admin
```

Asks for the email, username, display name and password (hidden, 12 characters or more, asked twice). The account is created active, as an administrator with a finished signup.

- Run again with an admin's username or email, it leaves that admin as is.
- Any other account with that username or email (a member, an unfinished request) stops it: nothing is overwritten or promoted.

To make an account that already signed up through the app an administrator too:

```bash
node dist/app/setup.js grant-admin <username>
```

The account must have finished signup and be active. Capitals in the username don't matter, an account that is already an admin is left as is, and the access applies from that person's next sign-in. The other staff roles (moderator, invite approver) are given by an admin through the `setUserRoles` mutation.

## 4. Starting tags and posts (optional)

```bash
node dist/app/setup.js demo content.json
```

`content.json` lists the tags and the posts, each post naming one of the tags:

```json
{
  "tags": [
    {
      "title": "Public Policy",
      "description": "Policy questions the group is deliberating."
    }
  ],
  "posts": [
    {
      "tag": "Public Policy",
      "title": "A first topic",
      "text": "The text people vote on and discuss."
    }
  ]
}
```

`instance-setup.example.json` is a full example. Everything is created by the first administrator through the same code the app uses, so posts get their link, discussion room and activity like any other. Tags and posts whose title already exists are kept as they are.
