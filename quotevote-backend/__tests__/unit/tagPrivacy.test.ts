/**
 * Tag member lists through the executable schema (#837). Resolvers on the types in
 * `app/data/types` are dropped when the schema is built (#842), so this checks that the
 * `Tag` field resolvers from `tagResolver` are the ones that run.
 */
import { graphql } from 'graphql';
import { schema } from '~/data/schema';

const tagId = '507f1f77bcf86cd799439041';
const adminId = '507f1f77bcf86cd799439042';
const memberId = '507f1f77bcf86cd799439043';

const source = `
  query {
    tags { _id privacy allowedUserIds adminIds }
    tag(tagId: "${tagId}") { _id allowedUserIds adminIds }
  }
`;

function contextFor(userId: string | null) {
  const record = {
    id: tagId,
    creatorId: adminId,
    adminIds: [adminId],
    allowedUserIds: [adminId, memberId],
    privacy: 'public',
    title: 'Technology',
    url: '/technology',
    description: 'Tech discussion',
    created: new Date('2026-01-01T00:00:00.000Z'),
  };
  return {
    user: userId ? { _id: userId } : null,
    userId,
    prisma: {
      tag: {
        findMany: jest.fn().mockResolvedValue([record]),
        findUnique: jest.fn().mockResolvedValue(record),
      },
    },
  };
}

describe('Tag member lists (executable schema)', () => {
  it.each([
    ['a guest', null],
    ['a member who is not a tag admin', memberId],
  ])('are empty for %s', async (_who, userId) => {
    const result = await graphql({ schema, source, contextValue: contextFor(userId) });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      tags: [{ _id: tagId, privacy: 'public', allowedUserIds: [], adminIds: [] }],
      tag: { _id: tagId, allowedUserIds: [], adminIds: [] },
    });
  });

  it("are returned to the tag's admin", async () => {
    const result = await graphql({ schema, source, contextValue: contextFor(adminId) });

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      tags: [
        {
          _id: tagId,
          privacy: 'public',
          allowedUserIds: [adminId, memberId],
          adminIds: [adminId],
        },
      ],
      tag: { _id: tagId, allowedUserIds: [adminId, memberId], adminIds: [adminId] },
    });
  });
});
