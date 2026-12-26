/**
 * Search text is matched as plain text on MongoDB (#880).
 *
 * Prisma's `contains` on MongoDB is an unescaped `$regex`. Without escaping, `(` or `[` failed the
 * query with error 51111 and `.` matched anything. This runs post, member and activity search
 * against a real MongoDB.
 *
 * Requires a MongoDB replica set in DATABASE_URL. Use a throwaway database: the test drops
 * the documents it creates and nothing else.
 *
 * Run: pnpm test:prisma
 */
import { PrismaClient } from '@prisma/client';
import { postsResolver } from '~/data/resolvers/postsResolver';
import { userResolver } from '~/data/resolvers/userResolver';
import { activityResolver } from '~/data/resolvers/activityResolver';
import type { GraphQLContext } from '~/types/graphql';

const prisma = new PrismaClient();
const context = { prisma } as unknown as GraphQLContext;
const MARK = 'srch880';
const userOid = '6a0000000000000000000880';
const tagOid = '6a0000000000000000000881';
// Activity search only shows entries whose post is still there, so the activities point at this post.
const postOid = '6a0000000000000000000882';

const cleanup = async (): Promise<void> => {
  await prisma.$runCommandRaw({
    delete: 'posts',
    deletes: [{ q: { title: { $regex: `^${MARK}` } }, limit: 0 }],
  });
  await prisma.$runCommandRaw({
    delete: 'users',
    deletes: [{ q: { username: { $regex: `^${MARK}` } }, limit: 0 }],
  });
  await prisma.$runCommandRaw({
    delete: 'activities',
    deletes: [{ q: { content: { $regex: `^${MARK}` } }, limit: 0 }],
  });
};

const postTitles = async (searchKey: string): Promise<string[]> => {
  const result = await postsResolver.Query.posts(null, { searchKey, limit: 50 }, context);
  return (result.entities ?? [])
    .map((p) => p?.title ?? '')
    .filter((t) => t.startsWith(MARK))
    .sort();
};

beforeAll(async () => {
  await cleanup();
  const now = { $date: new Date().toISOString() };
  await prisma.$runCommandRaw({
    insert: 'posts',
    documents: [`${MARK} (a+ bracket`, `${MARK} dot.here`, `${MARK} plain`].map((title) => ({
      ...(title === `${MARK} plain` ? { _id: { $oid: postOid } } : {}),
      title,
      text: 'body',
      userId: { $oid: userOid },
      groupId: { $oid: tagOid },
      created: now,
      pointTimestamp: now,
      deleted: false,
    })),
  });
  await prisma.$runCommandRaw({
    insert: 'users',
    documents: [`${MARK}[x`, `${MARK}plain`].map((username) => ({
      username,
      name: username,
      email: `${username.replace('[', '')}@search-880.test`,
      hash_password: 'x',
      _followingId: [],
      _followersId: [],
    })),
  });
  await prisma.$runCommandRaw({
    insert: 'activities',
    documents: [`${MARK} (quoted`, `${MARK} plain`].map((content) => ({
      content,
      userId: { $oid: userOid },
      postId: { $oid: postOid },
      activityType: 'POSTED',
      created: now,
    })),
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe('search text is plain text on MongoDB (#880)', () => {
  it('post search finds `(a+` literally instead of failing', async () => {
    await expect(postTitles('(a+')).resolves.toEqual([`${MARK} (a+ bracket`]);
  });

  it('post search for `.` matches only a literal dot', async () => {
    await expect(postTitles(`${MARK} dot.`)).resolves.toEqual([`${MARK} dot.here`]);
    await expect(postTitles(`${MARK} .`)).resolves.toEqual([]);
  });

  it('member search finds `[x` literally instead of failing', async () => {
    const found = await userResolver.Query.searchUser(null, { queryName: `${MARK}[x` }, context);
    expect(found.map((u) => u.username)).toEqual([`${MARK}[x`]);
  });

  it('activity search finds `(quoted` literally instead of failing', async () => {
    const result = await activityResolver.Query.activities(
      null,
      { user_id: userOid, searchKey: '(quoted', limit: 10, offset: 0 },
      context
    );
    expect(result.pagination?.total_count).toBe(1);
  });
});
