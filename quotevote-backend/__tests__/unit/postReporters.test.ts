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

// #748 finding 3: who reported a post is for moderators and admins. Anyone else sees
// how many reported it, and whether they did themselves.

const postId = '60d5ec49ad414d7a8d5464b2';
const reporterA = '60d5ec49ad414d7a8d5464c1';
const reporterB = '60d5ec49ad414d7a8d5464c2';
const bystander = '60d5ec49ad414d7a8d5464c3';

const QUERY = `{ post(postId: "${postId}") { _id reportedBy reportCount } }`;

type Viewer = { _id: string; admin: boolean; isModerator?: boolean } | null;

async function viewAs(
  user: Viewer,
  stored: { reported?: number | null; reportedBy?: string[] | null } = {
    reported: 2,
    reportedBy: [reporterA, reporterB],
  }
) {
  const prisma = {
    post: {
      findUnique: jest.fn().mockResolvedValue({
        id: postId,
        userId: '60d5ec49ad414d7a8d5464a1',
        deleted: false,
        ...stored,
      }),
    },
  };
  const result = await graphql({
    schema,
    source: QUERY,
    contextValue: { user, userId: user?._id ?? null, prisma },
  });
  expect(result.errors).toBeUndefined();
  return (result.data as { post: { reportedBy: string[]; reportCount: number } }).post;
}

describe('Post reporters (#748)', () => {
  it('shows a visitor the count but not who reported', async () => {
    const post = await viewAs(null);
    expect(post.reportedBy).toEqual([]);
    expect(post.reportCount).toBe(2);
  });

  it('shows a member who did not report the count but not who reported', async () => {
    const post = await viewAs({ _id: bystander, admin: false });
    expect(post.reportedBy).toEqual([]);
    expect(post.reportCount).toBe(2);
  });

  it('shows a member who reported only themselves', async () => {
    const post = await viewAs({ _id: reporterA, admin: false });
    expect(post.reportedBy).toEqual([reporterA]);
    expect(post.reportCount).toBe(2);
  });

  it('shows moderators and admins every reporter', async () => {
    expect((await viewAs({ _id: bystander, admin: false, isModerator: true })).reportedBy).toEqual([
      reporterA,
      reporterB,
    ]);
    expect((await viewAs({ _id: bystander, admin: true })).reportedBy).toEqual([
      reporterA,
      reporterB,
    ]);
  });

  it('counts older posts that only have one of the two fields', async () => {
    expect((await viewAs(null, { reported: 3, reportedBy: null })).reportCount).toBe(3);
    expect((await viewAs(null, { reported: null, reportedBy: [reporterA] })).reportCount).toBe(1);
    expect((await viewAs(null, { reported: null, reportedBy: null })).reportCount).toBe(0);
  });
});
