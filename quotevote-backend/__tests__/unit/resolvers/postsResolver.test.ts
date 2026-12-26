import { GraphQLError } from 'graphql';
import { POST_RECORD_SELECT } from '~/data/utils/postPrismaMapper';
import {
  HASHTAG_SCAN_BATCH,
  HASHTAG_SCAN_MAX,
  MAX_POSTS_LIMIT,
  postsResolver,
} from '~/data/resolvers/postsResolver';
import type { GraphQLContext } from '~/types/graphql';

const userId = '507f1f77bcf86cd799439011';
const tagId = '507f1f77bcf86cd799439012';
const postId = '507f1f77bcf86cd799439013';

function mockContext(user: GraphQLContext['user'] = null): GraphQLContext {
  return {
    prisma: {
      user: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      tag: {
        findUnique: jest.fn(),
      },
      vote: { findMany: jest.fn().mockResolvedValue([]) },
      comment: { findMany: jest.fn().mockResolvedValue([]) },
      quote: { findMany: jest.fn().mockResolvedValue([]) },
      activity: {
        create: jest.fn().mockResolvedValue({ id: 'activity-1' }),
      },
      messageRoom: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'room-1' }),
        updateMany: jest.fn(),
        update: jest.fn(),
      },
      post: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        findUniqueOrThrow: jest.fn(),
      },
      $runCommandRaw: jest.fn(),
    } as unknown as GraphQLContext['prisma'],
    user,
    userId: user?._id?.toString() ?? null,
    requestId: 'test-request-id',
  } as GraphQLContext;
}

function stubReturnedPost(ctx: GraphQLContext, overrides: Record<string, unknown> = {}): void {
  const record = {
    id: postId,
    userId,
    tagId,
    title: 'Hello World',
    text: 'Body',
    url: `/post/tag/hello-world/${postId}`,
    citationUrl: null,
    attribution: null,
    upvotes: 0,
    downvotes: 0,
    reported: 0,
    approved: null,
    votedBy: [],
    dayPoints: 0,
    pointTimestamp: new Date(),
    approvedBy: [],
    rejectedBy: [],
    reportedBy: [],
    bookmarkedBy: [],
    enableVoting: false,
    messageRoomId: null,
    urlId: null,
    featuredSlot: null,
    deleted: false,
    created: new Date(),
    ...overrides,
  };
  (ctx.prisma.post.findUniqueOrThrow as jest.Mock).mockResolvedValue(record);
  (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([
    { id: userId, username: 'alice', name: 'Alice' },
  ]);
}

describe('postsResolver', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Query.posts', () => {
    it('throws BAD_USER_INPUT GraphQLError when invalid userId is provided', async () => {
      const ctx = mockContext();

      await expect(postsResolver.Query.posts(null, { userId: 'invalid-id' }, ctx)).rejects.toThrow(
        new GraphQLError('Invalid userId format', {
          extensions: { code: 'BAD_USER_INPUT' },
        })
      );

      expect(ctx.prisma.post.findMany).not.toHaveBeenCalled();
    });

    it('throws BAD_USER_INPUT GraphQLError when invalid tagId is provided', async () => {
      const ctx = mockContext();

      await expect(postsResolver.Query.posts(null, { tagId: 'invalid-id' }, ctx)).rejects.toThrow(
        new GraphQLError('Invalid tagId format', {
          extensions: { code: 'BAD_USER_INPUT' },
        })
      );

      expect(ctx.prisma.post.findMany).not.toHaveBeenCalled();
    });

    describe('friendsOnly', () => {
      const followedId = '507f1f77bcf86cd799439099';

      it('restricts results to posts from followed users', async () => {
        const ctx = mockContext({
          _id: userId,
          _followingId: [followedId],
        } as unknown as GraphQLContext['user']);
        (ctx.prisma.post.count as jest.Mock).mockResolvedValue(0);
        (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue([]);

        await postsResolver.Query.posts(null, { friendsOnly: true }, ctx);

        const where = (ctx.prisma.post.findMany as jest.Mock).mock.calls[0][0].where;
        expect(where.AND).toContainEqual({ userId: { in: [followedId] } });
      });

      it('returns an empty page without querying when the viewer follows nobody', async () => {
        const ctx = mockContext({
          _id: userId,
          _followingId: [],
        } as unknown as GraphQLContext['user']);

        const result = await postsResolver.Query.posts(null, { friendsOnly: true }, ctx);

        expect(result.entities).toEqual([]);
        expect(result.pagination.total_count).toBe(0);
        expect(ctx.prisma.post.findMany).not.toHaveBeenCalled();
      });

      it('returns an empty page without querying for a signed-out caller', async () => {
        const ctx = mockContext();

        const result = await postsResolver.Query.posts(null, { friendsOnly: true }, ctx);

        expect(result.entities).toEqual([]);
        expect(ctx.prisma.post.findMany).not.toHaveBeenCalled();
      });
    });

    it('returns empty result early if a username search matches no users', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      const result = await postsResolver.Query.posts(null, { searchKey: '@nonexistent' }, ctx);

      expect(result.entities).toEqual([]);
      expect(result.pagination.total_count).toBe(0);
      expect(ctx.prisma.post.findMany).not.toHaveBeenCalled();
    });

    it('filters by matching user ID when a username is searched and found', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findMany as jest.Mock)
        .mockResolvedValueOnce([{ id: userId }])
        .mockResolvedValueOnce([{ id: userId, username: 'alice', name: 'Alice' }]);
      (ctx.prisma.post.count as jest.Mock).mockResolvedValue(1);
      (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue([
        {
          id: postId,
          userId,
          tagId,
          title: 'Title',
          text: 'Text',
          votedBy: [],
          created: new Date(),
        },
      ]);

      const result = await postsResolver.Query.posts(null, { searchKey: '@alice' }, ctx);

      expect(ctx.prisma.post.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId,
            deleted: { not: true },
          }),
        })
      );
      expect(result.entities[0].userId).toBe(userId);
      expect(result.entities[0]._id).toBe(postId);
      expect(result.entities[0].tagId).toBe(tagId);
    });

    it('filters by tagId and approved, and sorts by dayPoints when interactions is true', async () => {
      const ctx = mockContext();
      (ctx.prisma.post.count as jest.Mock).mockResolvedValue(0);
      (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue([]);

      await postsResolver.Query.posts(null, { tagId, approved: true, interactions: true }, ctx);

      expect(ctx.prisma.post.findMany).toHaveBeenCalledWith({
        where: {
          deleted: { not: true },
          tagId,
          approved: { gt: 0 },
        },
        orderBy: [{ dayPoints: 'desc' }, { created: 'desc' }],
        skip: 0,
        take: 15,
        select: POST_RECORD_SELECT,
      });
    });

    it('drops hashtag prefix matches that fail the word boundary', async () => {
      const ctx = mockContext();
      (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue([
        {
          id: postId,
          userId,
          tagId,
          title: 'A #climate note',
          text: 'Body',
          votedBy: [],
          created: new Date('2026-01-02T00:00:00.000Z'),
        },
        {
          id: '507f1f77bcf86cd799439014',
          userId,
          tagId,
          title: 'A #climatechange note',
          text: 'Body',
          votedBy: [],
          created: new Date('2026-01-01T00:00:00.000Z'),
        },
      ]);
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      const result = await postsResolver.Query.posts(
        null,
        { searchKey: '#climate', limit: 15 },
        ctx
      );

      expect(result.entities.map((post) => post._id)).toEqual([postId]);
      expect(result.pagination.total_count).toBe(1);
      expect(ctx.prisma.post.count).not.toHaveBeenCalled();
      expect(ctx.prisma.post.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ select: POST_RECORD_SELECT })
      );
    });

    it.each(['posts', 'topPosts'] as const)(
      'clamps a %s limit above the cap (#838)',
      async (query) => {
        const ctx = mockContext();
        (ctx.prisma.post.count as jest.Mock).mockResolvedValue(0);
        (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue([]);

        const result = await postsResolver.Query[query](null, { limit: 100000, offset: -5 }, ctx);

        expect(ctx.prisma.post.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ skip: 0, take: MAX_POSTS_LIMIT })
        );
        expect(result.pagination).toEqual({ total_count: 0, limit: MAX_POSTS_LIMIT, offset: 0 });
      }
    );

    describe('a hashtag search over many posts (#838)', () => {
      // Every third post has the tag; the rest only share the prefix.
      const stored = Array.from({ length: HASHTAG_SCAN_MAX + 500 }, (_, i) => ({
        id: `post-${i}`,
        userId,
        tagId,
        title: i % 3 === 0 ? `#climate ${i}` : `#climatechange ${i}`,
        text: 'Body',
        votedBy: [],
        created: new Date('2026-01-01T00:00:00.000Z'),
      }));

      function contextOverStoredPosts(): GraphQLContext {
        const ctx = mockContext();
        (ctx.prisma.post.findMany as jest.Mock).mockImplementation(
          ({ skip = 0, take }: { skip?: number; take?: number }) =>
            Promise.resolve(stored.slice(skip, take === undefined ? undefined : skip + take))
        );
        return ctx;
      }

      it('reads in batches and stops at the scan cap', async () => {
        const ctx = contextOverStoredPosts();

        const result = await postsResolver.Query.posts(
          null,
          { searchKey: '#climate', limit: 10, offset: 0 },
          ctx
        );

        const calls = (ctx.prisma.post.findMany as jest.Mock).mock.calls.map(
          ([args]: [{ skip: number; take: number }]) => args
        );
        expect(calls.every(({ take }) => take <= HASHTAG_SCAN_BATCH)).toBe(true);
        expect(calls.reduce((sum, { take }) => sum + take, 0)).toBe(HASHTAG_SCAN_MAX);
        expect(result.entities.map((post) => post._id)).toEqual(
          Array.from({ length: 10 }, (_, i) => `post-${i * 3}`)
        );
        expect(result.pagination.total_count).toBe(Math.ceil(HASHTAG_SCAN_MAX / 3));
      });

      it('returns the right page past the first batch', async () => {
        const ctx = contextOverStoredPosts();

        const result = await postsResolver.Query.posts(
          null,
          { searchKey: '#climate', limit: 5, offset: 100 },
          ctx
        );

        expect(result.entities.map((post) => post._id)).toEqual(
          Array.from({ length: 5 }, (_, i) => `post-${(100 + i) * 3}`)
        );
      });

      it('stops reading when the posts run out', async () => {
        const ctx = mockContext();
        (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue(stored.slice(0, 30));

        const result = await postsResolver.Query.posts(
          null,
          { searchKey: '#climate', limit: 15 },
          ctx
        );

        expect(ctx.prisma.post.findMany).toHaveBeenCalledTimes(1);
        expect(result.pagination.total_count).toBe(10);
      });
    });

    it('uses contains search for plain text and hashtags', async () => {
      const ctx = mockContext();
      (ctx.prisma.post.count as jest.Mock).mockResolvedValue(0);
      (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue([]);

      await postsResolver.Query.posts(null, { searchKey: '#climate debate' }, ctx);

      expect(ctx.prisma.post.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: [
              {
                OR: [
                  { title: { contains: '#climate', mode: 'insensitive' } },
                  { text: { contains: '#climate', mode: 'insensitive' } },
                ],
              },
              {
                OR: [
                  { title: { contains: 'debate', mode: 'insensitive' } },
                  { text: { contains: 'debate', mode: 'insensitive' } },
                ],
              },
            ],
          }),
        })
      );
    });

    it('escapes plain search text, since contains is a regex on MongoDB (#880)', async () => {
      const ctx = mockContext();
      (ctx.prisma.post.count as jest.Mock).mockResolvedValue(0);
      (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue([]);

      await postsResolver.Query.posts(null, { searchKey: '(a+ [x.*' }, ctx);

      expect(ctx.prisma.post.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: [
              {
                OR: [
                  { title: { contains: '\\(a\\+ \\[x\\.\\*', mode: 'insensitive' } },
                  { text: { contains: '\\(a\\+ \\[x\\.\\*', mode: 'insensitive' } },
                ],
              },
            ],
          }),
        })
      );
    });
  });

  describe('the date filter (#882)', () => {
    it('covers the whole end day for a date-only end', async () => {
      const ctx = mockContext();
      (ctx.prisma.post.count as jest.Mock).mockResolvedValue(0);
      (ctx.prisma.post.findMany as jest.Mock).mockResolvedValue([]);

      await postsResolver.Query.posts(
        null,
        { startDateRange: '2026-09-12', endDateRange: '2026-09-12' },
        ctx
      );

      expect(ctx.prisma.post.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            created: {
              gte: new Date('2026-09-12T00:00:00Z'),
              lt: new Date('2026-09-13T00:00:00Z'),
            },
          }),
        })
      );
    });

    it('rejects a date that is not a date', async () => {
      const ctx = mockContext();

      await expect(
        postsResolver.Query.posts(null, { endDateRange: 'nope' }, ctx)
      ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
      expect(ctx.prisma.post.findMany).not.toHaveBeenCalled();
    });
  });

  describe('Mutation.reportPost', () => {
    const validUserId = '60d5ec49ad414d7a8d5464a0';
    const otherUserId = '60d5ec49ad414d7a8d5464a1';
    const validPostId = '60d5ec49ad414d7a8d5464a2';

    const authContext = mockContext({
      _id: validUserId,
      admin: false,
    } as NonNullable<GraphQLContext['user']>);

    // The report is one raw MongoDB update. Prisma's list filters cannot match a post that has no
    // `reportedBy` field at all (posts made by `addPost` before it wrote `[]`, and legacy posts),
    // but MongoDB's `$ne` does match a missing field, and `$push`/`$inc` create absent fields.
    const reportCommand = (reportedPostId: string, reporterId: string) => ({
      update: 'posts',
      updates: [
        {
          q: { _id: { $oid: reportedPostId }, reportedBy: { $ne: reporterId } },
          u: {
            $push: { reportedBy: reporterId },
            $inc: { reported: 1 },
            $currentDate: { updatedAt: true },
          },
        },
      ],
    });

    it('throws UNAUTHENTICATED GraphQLError when user is not authenticated', async () => {
      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: validPostId, userId: validUserId },
          mockContext(null)
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Authentication required',
          extensions: expect.objectContaining({ code: 'UNAUTHENTICATED' }),
        })
      );
    });

    it('throws BAD_USER_INPUT GraphQLError when postId or userId is missing', async () => {
      await expect(
        postsResolver.Mutation.reportPost(null, { postId: '', userId: validUserId }, authContext)
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Post ID and User ID are required',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );

      await expect(
        postsResolver.Mutation.reportPost(null, { postId: validPostId, userId: '' }, authContext)
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Post ID and User ID are required',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );
    });

    it('throws BAD_USER_INPUT GraphQLError when postId is invalid ObjectId', async () => {
      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: 'invalid-post-id', userId: validUserId },
          authContext
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Invalid ID format',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );
    });

    it('throws BAD_USER_INPUT GraphQLError when userId is invalid ObjectId', async () => {
      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: validPostId, userId: 'invalid-user-id' },
          authContext
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Invalid ID format',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );
    });

    it('throws FORBIDDEN GraphQLError when reporting on behalf of another user', async () => {
      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: validPostId, userId: otherUserId },
          authContext
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Not authorized to report on behalf of another user',
          extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
        })
      );
    });

    it('throws NOT_FOUND GraphQLError when post does not exist', async () => {
      (authContext.prisma.post.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: validPostId, userId: validUserId },
          authContext
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Post not found',
          extensions: expect.objectContaining({ code: 'NOT_FOUND' }),
        })
      );

      expect(authContext.prisma.post.findUnique).toHaveBeenCalledWith({
        where: { id: validPostId },
        select: { userId: true, deleted: true },
      });
    });

    it('throws NOT_FOUND GraphQLError when post is deleted', async () => {
      (authContext.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        userId: otherUserId,
        deleted: true,
      });

      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: validPostId, userId: validUserId },
          authContext
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Post not found',
          extensions: expect.objectContaining({ code: 'NOT_FOUND' }),
        })
      );
    });

    it('throws BAD_USER_INPUT GraphQLError when author attempts to report own post', async () => {
      (authContext.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        userId: validUserId,
        deleted: false,
      });

      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: validPostId, userId: validUserId },
          authContext
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Cannot report your own post',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );
    });

    it('throws BAD_USER_INPUT GraphQLError on concurrency race if already reported', async () => {
      (authContext.prisma.post.findUnique as jest.Mock)
        .mockResolvedValueOnce({
          userId: otherUserId,
          deleted: false,
        })
        .mockResolvedValueOnce({
          reportedBy: [validUserId],
        });

      (authContext.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({
        ok: 1,
        n: 0,
        nModified: 0,
      });

      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: validPostId, userId: validUserId },
          authContext
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'You have already reported this post',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );

      expect(authContext.prisma.$runCommandRaw).toHaveBeenCalledWith(
        reportCommand(validPostId, validUserId)
      );
    });

    it('throws NOT_FOUND GraphQLError when update matches nothing and post was deleted or missing on re-read', async () => {
      (authContext.prisma.post.findUnique as jest.Mock)
        .mockResolvedValueOnce({
          userId: otherUserId,
          deleted: false,
        })
        .mockResolvedValueOnce(null);

      (authContext.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({
        ok: 1,
        n: 0,
        nModified: 0,
      });

      await expect(
        postsResolver.Mutation.reportPost(
          null,
          { postId: validPostId, userId: validUserId },
          authContext
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Post not found',
          extensions: expect.objectContaining({ code: 'NOT_FOUND' }),
        })
      );
    });

    it('successfully reports post and returns updated post object with tagId', async () => {
      (authContext.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        userId: otherUserId,
        deleted: false,
      });

      (authContext.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({
        ok: 1,
        n: 1,
        nModified: 1,
      });

      (authContext.prisma.post.findUniqueOrThrow as jest.Mock).mockResolvedValue({
        id: validPostId,
        userId: otherUserId,
        tagId,
        title: 'Reported Post',
        text: 'Post content',
        reportedBy: [validUserId],
        reported: 1,
        votedBy: [],
        created: new Date(),
      });

      (authContext.prisma.user.findMany as jest.Mock).mockResolvedValue([
        { id: otherUserId, username: 'bob', name: 'Bob' },
      ]);

      const result = await postsResolver.Mutation.reportPost(
        null,
        { postId: validPostId, userId: validUserId },
        authContext
      );

      expect(authContext.prisma.$runCommandRaw).toHaveBeenCalledWith(
        reportCommand(validPostId, validUserId)
      );

      expect(result).toMatchObject({
        _id: validPostId,
        userId: otherUserId,
        tagId,
        reportedBy: [validUserId],
        reported: 1,
      });
    });

    it('reports a post that has no reportedBy field (created before addPost wrote one)', async () => {
      // Regression for the "Post not found" bug: the old `NOT: { reportedBy: { has } }` filter
      // matched nothing on such a post, so a valid report fell through to NOT_FOUND.
      (authContext.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        userId: otherUserId,
        deleted: false,
        // no `reportedBy` key at all, as MongoDB stores it
      });

      (authContext.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({
        ok: 1,
        n: 1,
        nModified: 1,
      });

      (authContext.prisma.post.findUniqueOrThrow as jest.Mock).mockResolvedValue({
        id: validPostId,
        userId: otherUserId,
        tagId,
        title: 'Legacy Post',
        text: 'Post content',
        reportedBy: [validUserId],
        reported: 1,
        votedBy: [],
        created: new Date(),
      });

      (authContext.prisma.user.findMany as jest.Mock).mockResolvedValue([
        { id: otherUserId, username: 'bob', name: 'Bob' },
      ]);

      const result = await postsResolver.Mutation.reportPost(
        null,
        { postId: validPostId, userId: validUserId },
        authContext
      );

      expect(result).toMatchObject({ _id: validPostId, reportedBy: [validUserId], reported: 1 });
      // Never reaches the "already reported / not found" re-read, and no Prisma list filter is used.
      expect(authContext.prisma.post.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('Mutation.deletePost', () => {
    it('soft-deletes when the owner requests it', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        id: postId,
        userId,
        deleted: false,
      });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });

      const result = await postsResolver.Mutation.deletePost(null, { postId }, ctx);

      expect(ctx.prisma.post.update).toHaveBeenCalledWith({
        where: { id: postId },
        data: { deleted: true },
        select: { id: true },
      });
      expect(result).toEqual({ _id: postId });
    });

    it('forbids deleting another users post', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        id: postId,
        userId: '60d5ec49ad414d7a8d546499',
        deleted: false,
      });

      await expect(postsResolver.Mutation.deletePost(null, { postId }, ctx)).rejects.toThrow(
        /Not authorized to delete/
      );
    });
  });

  describe('Mutation.toggleVoting', () => {
    it('flips enableVoting for the owner', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        userId,
        deleted: false,
        enableVoting: false,
      });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, { enableVoting: true });

      const result = await postsResolver.Mutation.toggleVoting(null, { postId }, ctx);

      expect(ctx.prisma.post.update).toHaveBeenCalledWith({
        where: { id: postId },
        data: { enableVoting: true },
        select: { id: true },
      });
      expect(result.enable_voting).toBe(true);
    });

    it('forbids non-owners from toggling voting', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        userId: '60d5ec49ad414d7a8d546499',
        deleted: false,
        enableVoting: false,
      });

      await expect(postsResolver.Mutation.toggleVoting(null, { postId }, ctx)).rejects.toThrow(
        /Not authorized to toggle voting/
      );
    });
  });

  describe('Mutation.updatePostBookmark', () => {
    it('adds a bookmark and updates trending', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock)
        .mockResolvedValueOnce({
          deleted: false,
          bookmarkedBy: [],
          dayPoints: 0,
        })
        .mockResolvedValueOnce({
          pointTimestamp: new Date(),
          dayPoints: 0,
        });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, { bookmarkedBy: [userId], dayPoints: 1 });

      const result = await postsResolver.Mutation.updatePostBookmark(null, { postId, userId }, ctx);

      expect(ctx.prisma.post.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { bookmarkedBy: [userId] },
        })
      );
      expect(result.bookmarkedBy).toEqual([userId]);
    });

    it('removes a bookmark and decrements dayPoints', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        deleted: false,
        bookmarkedBy: [userId],
        dayPoints: 2,
      });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, { bookmarkedBy: [], dayPoints: 1 });

      await postsResolver.Mutation.updatePostBookmark(null, { postId, userId }, ctx);

      expect(ctx.prisma.post.update).toHaveBeenCalledWith({
        where: { id: postId },
        data: { bookmarkedBy: [], dayPoints: 1 },
        select: { id: true },
      });
    });
  });

  describe('Mutation.approvePost / rejectPost', () => {
    it('approves and clears the user from rejectedBy', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        deleted: false,
        approvedBy: [],
        rejectedBy: [userId],
      });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, { approvedBy: [userId], rejectedBy: [] });

      const result = await postsResolver.Mutation.approvePost(
        null,
        { postId, userId, remove: false },
        ctx
      );

      expect(ctx.prisma.post.update).toHaveBeenCalledWith({
        where: { id: postId },
        data: { approvedBy: [userId], rejectedBy: [] },
        select: { id: true },
      });
      expect(result.approvedBy).toEqual([userId]);
    });

    it('rejects and clears the user from approvedBy', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({
        deleted: false,
        approvedBy: [userId],
        rejectedBy: [],
      });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, { approvedBy: [], rejectedBy: [userId] });

      await postsResolver.Mutation.rejectPost(null, { postId, userId, remove: false }, ctx);

      expect(ctx.prisma.post.update).toHaveBeenCalledWith({
        where: { id: postId },
        data: { rejectedBy: [userId], approvedBy: [] },
        select: { id: true },
      });
    });
  });

  describe('Mutation.updateFeaturedSlot', () => {
    it('requires admin', async () => {
      const ctx = mockContext({ _id: userId, admin: false } as NonNullable<GraphQLContext['user']>);

      await expect(
        postsResolver.Mutation.updateFeaturedSlot(null, { postId, featuredSlot: 1 }, ctx)
      ).rejects.toThrow(/Admin access required/);
    });

    it('clears the slot on other posts then assigns it', async () => {
      const ctx = mockContext({ _id: userId, admin: true } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({ deleted: false });
      (ctx.prisma.post.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, { featuredSlot: 3 });

      const result = await postsResolver.Mutation.updateFeaturedSlot(
        null,
        { postId, featuredSlot: 3 },
        ctx
      );

      expect(ctx.prisma.post.updateMany).toHaveBeenCalledWith({
        where: { featuredSlot: 3 },
        data: { featuredSlot: { unset: true } },
      });
      expect(ctx.prisma.post.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: postId }, data: { featuredSlot: 3 } })
      );
      expect(result.featuredSlot).toBe(3);
    });

    it('frees a slot by removing the field, never by writing null (#964)', async () => {
      const ctx = mockContext({ _id: userId, admin: true } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.post.findUnique as jest.Mock).mockResolvedValue({ deleted: false });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, {});

      for (const featuredSlot of [null, undefined]) {
        (ctx.prisma.post.update as jest.Mock).mockClear();
        await postsResolver.Mutation.updateFeaturedSlot(null, { postId, featuredSlot }, ctx);

        expect(ctx.prisma.post.updateMany).not.toHaveBeenCalled();
        expect(ctx.prisma.post.update).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: postId },
            data: { featuredSlot: { unset: true } },
          })
        );
      }
    });
  });

  describe('Mutation.addPost', () => {
    it('creates a post with URL, room, and activity', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.tag.findUnique as jest.Mock).mockResolvedValue({
        id: tagId,
        creatorId: userId,
        title: 'General',
        url: '/general',
        adminIds: [],
        allowedUserIds: [],
        privacy: 'public',
        created: new Date(),
      });
      (ctx.prisma.post.create as jest.Mock).mockResolvedValue({ id: postId });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, { url: `/post/general/hello-world/${postId}` });

      const result = await postsResolver.Mutation.addPost(
        null,
        {
          post: {
            userId,
            groupId: tagId,
            title: 'Hello World',
            text: 'Body text',
          },
        },
        ctx
      );

      expect(ctx.prisma.post.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId,
            tagId,
            title: 'Hello World',
            text: 'Body text',
            // MongoDB leaves an unset list field absent. Write it so reports and later
            // list reads see an array from the first moment.
            reportedBy: [],
          }),
        })
      );
      expect(ctx.prisma.messageRoom.create).toHaveBeenCalled();
      expect(ctx.prisma.activity.create).toHaveBeenCalled();
      expect(ctx.prisma.post.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            url: `/post/general/hello-world/${postId}`,
            messageRoomId: 'room-1',
          }),
        })
      );
      expect(result._id).toBe(postId);
      expect(result.url).toBe(`/post/general/hello-world/${postId}`);
    });

    it('keeps punctuation from the title out of the post URL', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);
      (ctx.prisma.tag.findUnique as jest.Mock).mockResolvedValue({
        id: tagId,
        creatorId: userId,
        title: 'General',
        url: '/general',
        adminIds: [],
        allowedUserIds: [],
        privacy: 'public',
        created: new Date(),
      });
      (ctx.prisma.post.create as jest.Mock).mockResolvedValue({ id: postId });
      (ctx.prisma.post.update as jest.Mock).mockResolvedValue({ id: postId });
      stubReturnedPost(ctx, { url: `/post/general/is-transit-free/${postId}` });

      await postsResolver.Mutation.addPost(
        null,
        { post: { userId, groupId: tagId, title: 'Is transit free?', text: 'Body text' } },
        ctx
      );

      expect(ctx.prisma.post.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ url: `/post/general/is-transit-free/${postId}` }),
        })
      );
    });

    it('refuses a title over 120 characters and content over 2,000, creating nothing', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);

      await expect(
        postsResolver.Mutation.addPost(
          null,
          { post: { userId, groupId: tagId, title: 'T'.repeat(121), text: 'Body text' } },
          ctx
        )
      ).rejects.toThrow('Title can be at most 120 characters');
      await expect(
        postsResolver.Mutation.addPost(
          null,
          { post: { userId, groupId: tagId, title: 'Hello', text: 'x'.repeat(2001) } },
          ctx
        )
      ).rejects.toThrow('Post content can be at most 2,000 characters');
      expect(ctx.prisma.post.create).not.toHaveBeenCalled();
    });

    it('rejects creating a post as another user', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);

      await expect(
        postsResolver.Mutation.addPost(
          null,
          {
            post: {
              userId: '60d5ec49ad414d7a8d546499',
              groupId: tagId,
              title: 'Hello',
              text: 'Body',
            },
          },
          ctx
        )
      ).rejects.toThrow(/Not authorized to create a post as another user/);
    });

    it('rejects javascript: and data: citations before looking up the tag', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);

      await expect(
        postsResolver.Mutation.addPost(
          null,
          {
            post: {
              userId,
              groupId: tagId,
              title: 'Hello',
              text: 'Body',
              citationUrl: 'javascript:alert(document.cookie)',
            },
          },
          ctx
        )
      ).rejects.toThrow(/Invalid citation URL/);

      await expect(
        postsResolver.Mutation.addPost(
          null,
          {
            post: {
              userId,
              groupId: tagId,
              title: 'Hello',
              text: 'Body',
              citationUrl: 'data:text/html,hi',
            },
          },
          ctx
        )
      ).rejects.toThrow(/Invalid citation URL/);

      expect(ctx.prisma.tag.findUnique).not.toHaveBeenCalled();
      expect(ctx.prisma.post.create).not.toHaveBeenCalled();
    });

    it('rejects emoji in the citation URL', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);

      await expect(
        postsResolver.Mutation.addPost(
          null,
          {
            post: {
              userId,
              groupId: tagId,
              title: 'Hello',
              text: 'Body',
              citationUrl: 'https://example.com/🔥',
            },
          },
          ctx
        )
      ).rejects.toThrow(/Invalid citation URL/);
      expect(ctx.prisma.post.create).not.toHaveBeenCalled();
    });

    it('rejects a link in the body', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);

      await expect(
        postsResolver.Mutation.addPost(
          null,
          {
            post: {
              userId,
              groupId: tagId,
              title: 'Hello',
              text: 'See https://evil.example',
            },
          },
          ctx
        )
      ).rejects.toThrow(/Post body cannot contain links/);
      expect(ctx.prisma.post.create).not.toHaveBeenCalled();
    });

    it('rejects attribution longer than 120 characters', async () => {
      const ctx = mockContext({ _id: userId } as NonNullable<GraphQLContext['user']>);

      await expect(
        postsResolver.Mutation.addPost(
          null,
          {
            post: {
              userId,
              groupId: tagId,
              title: 'Hello',
              text: 'Body',
              attribution: 'a'.repeat(121),
            },
          },
          ctx
        )
      ).rejects.toThrow(/Attribution should be less than 120 characters/);
      expect(ctx.prisma.post.create).not.toHaveBeenCalled();
    });
  });
});
