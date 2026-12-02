/**
 * Accounts that haven't finished signup stay hidden from other members (#849).
 *
 * An access request or an invite creates the account with the email address as its
 * username and no password. Legacy left the password field out; the 2.0 backend saves
 * null. This checks both against a real MongoDB, through `user` and `searchUser`, and that
 * `pnpm data:check` counts finished accounts whose username looks like an email address.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { userResolver } from '~/data/resolvers/userResolver';
import { runDataCheck } from '~/data/utils/dataCheck';
import type { GraphQLContext } from '~/types/graphql';

const prisma = new PrismaClient();
const EMAIL_SUFFIX = '@signup-849.test';
const context = { prisma } as unknown as GraphQLContext;

const removeTestUsers = () =>
  prisma.$runCommandRaw({
    delete: 'users',
    deletes: [{ q: { email: { $regex: `${EMAIL_SUFFIX.replace('.', '\\.')}$` } }, limit: 0 }],
  });

const emailUsernames = async (): Promise<number> =>
  (
    await runDataCheck({
      run: (command) => prisma.$runCommandRaw(command as never),
      database: 'test',
      models: [],
      enums: [],
    })
  ).records.emailUsernames;

const user = (fields: Record<string, unknown>) => ({
  _followingId: [],
  _followersId: [],
  ...fields,
});

const idOf = async (username: string): Promise<string> =>
  (
    (await prisma.user.findRaw({
      filter: { username } as never,
      options: { projection: { _id: 1 } },
    })) as unknown as { _id: { $oid: string } }[]
  )[0]._id.$oid;

let emailUsernamesBefore: number;

beforeAll(async () => {
  await removeTestUsers();
  emailUsernamesBefore = await emailUsernames();
  await prisma.$runCommandRaw({
    insert: 'users',
    documents: [
      // A legacy access request: no password field at all.
      user({ username: `legacy${EMAIL_SUFFIX}`, email: `legacy${EMAIL_SUFFIX}`, status: 1 }),
      // A 2.0 invite: the password is null until signup.
      user({
        username: `invited${EMAIL_SUFFIX}`,
        email: `invited${EMAIL_SUFFIX}`,
        status: 4,
        hash_password: null,
      }),
      // A member who finished signup, and an older member whose username is an address.
      user({ username: 'signup849member', email: `member${EMAIL_SUFFIX}`, hash_password: 'x' }),
      user({ username: `older${EMAIL_SUFFIX}`, email: `older${EMAIL_SUFFIX}`, hash_password: 'x' }),
    ],
  });
});

afterAll(async () => {
  await removeTestUsers();
  await prisma.$disconnect();
});

describe('unfinished accounts on MongoDB (#849)', () => {
  it.each(['legacy', 'invited'])(
    'the %s account is not found by `user`, by id or by username',
    async (name) => {
      const username = `${name}${EMAIL_SUFFIX}`;
      const id = await idOf(username);

      await expect(userResolver.Query.user(null, { username }, context)).resolves.toBeNull();
      await expect(userResolver.Query.user(null, { user_id: id }, context)).resolves.toBeNull();
      await expect(userResolver.Query.user(null, { creatorId: id }, context)).resolves.toBeNull();
    }
  );

  it('a member who finished signup is still found', async () => {
    const found = await userResolver.Query.user(null, { username: 'signup849member' }, context);
    expect(found?.username).toBe('signup849member');
  });

  it('search leaves unfinished accounts out', async () => {
    const results = await userResolver.Query.searchUser(
      null,
      { queryName: EMAIL_SUFFIX.slice(1) },
      context
    );
    expect(results.map((u) => u.username)).toEqual([`older${EMAIL_SUFFIX}`]);
  });

  it('data:check counts the finished account with an email address as its username', async () => {
    await expect(emailUsernames()).resolves.toBe(emailUsernamesBefore + 1);
  });
});
