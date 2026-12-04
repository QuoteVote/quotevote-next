process.env.JWT_SECRET = 'test_secret';
process.env.NODE_ENV = 'test';

import { graphql } from 'graphql';
import { schema } from '~/data/schema';

jest.mock('~/data/utils/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

// The post's own fields come back as stored; the relations it loads aren't under test.
jest.mock('~/data/resolvers/utils/posts', () => ({
  ...jest.requireActual('~/data/resolvers/utils/posts'),
  attachPostDetail: jest.fn(async (_prisma: unknown, post: Record<string, unknown>) => ({
    ...post,
    _id: post.id,
  })),
}));

// #855: bookmarks are private. A member sees only whether they bookmarked the post
// themselves, so who saved a post can't be traced back to their profile.

const postId = '60d5ec49ad414d7a8d5464b2';
const saverA = '60d5ec49ad414d7a8d5464c1';
const saverB = '60d5ec49ad414d7a8d5464c2';
const bystander = '60d5ec49ad414d7a8d5464c3';

const QUERY = `{ post(postId: "${postId}") { _id bookmarkedBy } }`;

type Viewer = { _id: string; admin: boolean; isModerator?: boolean } | null;

async function bookmarksSeenBy(
  user: Viewer,
  bookmarkedBy: string[] | null | undefined = [saverA, saverB]
): Promise<string[]> {
  const prisma = {
    post: {
      findUnique: jest.fn().mockResolvedValue({
        id: postId,
        userId: '60d5ec49ad414d7a8d5464a1',
        deleted: false,
        bookmarkedBy,
      }),
    },
  };
  const result = await graphql({
    schema,
    source: QUERY,
    contextValue: { user, userId: user?._id ?? null, prisma },
  });
  expect(result.errors).toBeUndefined();
  return (result.data as { post: { bookmarkedBy: string[] } }).post.bookmarkedBy;
}

describe('Post bookmarks (#855)', () => {
  it('shows a visitor nobody', async () => {
    expect(await bookmarksSeenBy(null)).toEqual([]);
  });

  it('shows a member who did not bookmark the post nobody', async () => {
    expect(await bookmarksSeenBy({ _id: bystander, admin: false })).toEqual([]);
  });

  it('shows a member who bookmarked the post only themselves', async () => {
    expect(await bookmarksSeenBy({ _id: saverA, admin: false })).toEqual([saverA]);
  });

  it('shows moderators and admins only their own bookmark too', async () => {
    expect(await bookmarksSeenBy({ _id: bystander, admin: false, isModerator: true })).toEqual([]);
    expect(await bookmarksSeenBy({ _id: bystander, admin: true })).toEqual([]);
    expect(await bookmarksSeenBy({ _id: saverB, admin: true })).toEqual([saverB]);
  });

  it('returns an empty list for older posts without the field', async () => {
    expect(await bookmarksSeenBy({ _id: saverA, admin: false }, null)).toEqual([]);
  });
});
