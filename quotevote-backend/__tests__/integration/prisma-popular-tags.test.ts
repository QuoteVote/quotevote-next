/**
 * Popular topics for the landing page's Latest quotes (#933), on a real MongoDB.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { tagResolver } from '~/data/resolvers/tagResolver';
import type { GraphQLContext } from '~/types/graphql';
import type * as Common from '~/types/common';

const prisma = new PrismaClient();
const context = { prisma } as unknown as GraphQLContext;
const MARK = 'pt933';
const AUTHOR = { $oid: '6a0000000000000000000933' };
const HOUR = 60 * 60 * 1000;

const ids = {
  housing: '6a0000000000000000009301',
  beta: '6a0000000000000000009302',
  alpha: '6a0000000000000000009303',
  secret: '6a0000000000000000009304',
  old: '6a0000000000000000009305',
  removed: '6a0000000000000000009306',
  legacy: '6a0000000000000000009307',
  members: '6a0000000000000000009308',
};

const cleanup = async () => {
  await prisma.$runCommandRaw({
    delete: 'posts',
    deletes: [{ q: { title: { $regex: `^${MARK}` } }, limit: 0 }],
  });
  await prisma.$runCommandRaw({
    delete: 'groups',
    deletes: [{ q: { title: { $regex: `^${MARK}` } }, limit: 0 }],
  });
};

/** Only this test's topics, since other recent posts may share the database. */
const ours = async (args: Common.PopularTagsArgs): Promise<[string, number][]> => {
  const tags = await tagResolver.Query.popularTags(null, args, context);
  return tags.filter((t) => t.title.startsWith(MARK)).map((t) => [t.title, t.postCount]);
};

beforeAll(async () => {
  await cleanup();
  const now = Date.now();
  const tag = (id: string, title: string, privacy?: string) => ({
    _id: { $oid: id },
    creatorId: AUTHOR,
    adminIds: [AUTHOR],
    allowedUserIds: [],
    ...(privacy ? { privacy } : {}),
    title: `${MARK} ${title}`,
    url: `/${title}`,
    created: { $date: new Date(now).toISOString() },
    createdAt: { $date: new Date(now).toISOString() },
    updatedAt: { $date: new Date(now).toISOString() },
  });
  let n = 0;
  const post = (tagId: string, hoursAgo: number, deleted = false) => {
    const created = { $date: new Date(now - hoursAgo * HOUR).toISOString() };
    n += 1;
    return {
      title: `${MARK} post ${n}`,
      text: 'body',
      userId: AUTHOR,
      groupId: { $oid: tagId },
      created,
      pointTimestamp: created,
      deleted,
    };
  };

  await prisma.$runCommandRaw({
    insert: 'groups',
    documents: [
      tag(ids.housing, 'housing', 'public'),
      tag(ids.beta, 'beta', 'public'),
      tag(ids.alpha, 'alpha', 'public'),
      tag(ids.secret, 'secret', 'private'),
      tag(ids.old, 'old', 'public'),
      tag(ids.removed, 'removed', 'public'),
      // A topic from the first version, saved before topics had a privacy setting.
      tag(ids.legacy, 'legacy'),
      tag(ids.members, 'members', 'restricted'),
    ],
  });
  await prisma.$runCommandRaw({
    insert: 'posts',
    documents: [
      post(ids.housing, 1),
      post(ids.housing, 5),
      post(ids.housing, 23),
      post(ids.beta, 2),
      post(ids.beta, 3),
      post(ids.alpha, 4),
      post(ids.alpha, 6),
      ...[1, 2, 3, 4, 5].map((h) => post(ids.secret, h)),
      post(ids.old, 30),
      post(ids.removed, 1, true),
      post(ids.removed, 2, true),
      post(ids.legacy, 0.5),
      post(ids.members, 1),
      post(ids.members, 2),
    ],
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

it('ranks public topics by live posts in the last 24 hours, ties by title (#933)', async () => {
  await expect(ours({ limit: 20 })).resolves.toEqual([
    [`${MARK} housing`, 3],
    [`${MARK} alpha`, 2],
    [`${MARK} beta`, 2],
    [`${MARK} legacy`, 1],
  ]);
});

it('leaves out private and restricted topics, older posts and deleted posts', async () => {
  const titles = (await ours({ limit: 20 })).map(([title]) => title);
  expect(titles).not.toContain(`${MARK} secret`);
  expect(titles).not.toContain(`${MARK} members`);
  expect(titles).not.toContain(`${MARK} old`);
  expect(titles).not.toContain(`${MARK} removed`);
});

it('counts only the hours asked for', async () => {
  await expect(ours({ hours: 2, limit: 20 })).resolves.toEqual([
    [`${MARK} housing`, 1],
    [`${MARK} legacy`, 1],
  ]);
});

it('returns at most the limit, and at most 20', async () => {
  expect((await tagResolver.Query.popularTags(null, { limit: 1 }, context)).length).toBe(1);
  expect(
    (await tagResolver.Query.popularTags(null, { limit: 500 }, context)).length
  ).toBeLessThanOrEqual(20);
});
