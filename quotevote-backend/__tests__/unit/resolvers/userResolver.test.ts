import { GraphQLError } from 'graphql';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { userResolver } from '~/data/resolvers/userResolver';
import type { GraphQLContext } from '~/types/graphql';
import { FINISHED_SIGNUP_WHERE, PUBLIC_USER_SELECT } from '~/data/utils/userPrismaMapper';
import { loadUserReputation } from '~/data/resolvers/utils/reputation';

jest.mock('bcryptjs', () => ({
  genSalt: jest.fn().mockResolvedValue('salt'),
  hash: jest.fn().mockResolvedValue('hashed-password'),
  compare: jest.fn(),
}));

jest.mock('~/data/utils/pubsub', () => ({
  pubsub: {
    publish: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('~/data/resolvers/utils/reputation', () => ({
  calculateUserReputation: jest.fn().mockResolvedValue({}),
  loadUserReputation: jest.fn(),
}));

const actorId = '507f1f77bcf86cd799439011';
const otherId = '507f1f77bcf86cd799439012';

function mockContext(overrides: Partial<GraphQLContext['user']> = {}): GraphQLContext {
  return {
    prisma: {
      user: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      botReport: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      userReport: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      userBlock: { findFirst: jest.fn().mockResolvedValue(null) },
      notification: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 'notif-1',
          userId: otherId,
          userIdBy: actorId,
          label: 'followed',
          status: 'new',
          notificationType: 'FOLLOW',
          postId: null,
          created: new Date(),
        }),
      },
      $runCommandRaw: jest.fn().mockResolvedValue({ value: { count: 1 } }),
    } as unknown as GraphQLContext['prisma'],
    user: {
      _id: actorId,
      admin: false,
      ...overrides,
    },
  } as GraphQLContext;
}

describe('userResolver', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Query.user', () => {
    it('returns null when user not found', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      const result = await userResolver.Query.user(null, { username: 'alice' }, ctx);

      expect(result).toBeNull();
      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: { username: 'alice', ...FINISHED_SIGNUP_WHERE },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
      });
    });

    it('returns null for a disabled account', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: actorId,
        username: 'alice',
        accountStatus: 'disabled',
      });

      await expect(userResolver.Query.user(null, { username: 'alice' }, ctx)).resolves.toBeNull();
    });

    it('returns public user profile when found', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: actorId,
        username: 'alice',
        name: 'Alice',
        accountStatus: 'active',
      });

      const result = await userResolver.Query.user(null, { username: 'alice' }, ctx);

      expect(result).toMatchObject({
        _id: actorId,
        username: 'alice',
        name: 'Alice',
      });
    });

    it('looks up a user by user_id', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: otherId,
        username: 'bob',
        accountStatus: 'active',
      });

      const result = await userResolver.Query.user(null, { user_id: otherId }, ctx);

      expect(result?._id).toBe(otherId);
      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: otherId, ...FINISHED_SIGNUP_WHERE },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
      });
    });

    it('looks up a user by creatorId', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: otherId,
        username: 'bob',
        accountStatus: 'active',
      });

      const result = await userResolver.Query.user(null, { creatorId: otherId }, ctx);

      expect(result?._id).toBe(otherId);
      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: otherId, ...FINISHED_SIGNUP_WHERE },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
      });
    });

    it('rejects a query without a user argument', async () => {
      const ctx = mockContext();

      await expect(userResolver.Query.user(null, {}, ctx)).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
      expect(ctx.prisma.user.findFirst).not.toHaveBeenCalled();
      expect(ctx.prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it.each([
      ['user_id', { user_id: 'not-an-object-id' }],
      ['creatorId', { creatorId: 'not-an-object-id' }],
    ])('rejects an invalid %s without querying Prisma', async (_argument, args) => {
      const ctx = mockContext();

      await expect(userResolver.Query.user(null, args, ctx)).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      });
      expect(ctx.prisma.user.findFirst).not.toHaveBeenCalled();
      expect(ctx.prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('returns null for a valid but nonexistent ID instead of another user', async () => {
      const ctx = mockContext();
      const missingId = '507f1f77bcf86cd799439013';
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(userResolver.Query.user(null, { user_id: missingId }, ctx)).resolves.toBeNull();
      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: missingId, ...FINISHED_SIGNUP_WHERE },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
      });
    });

    it('returns null for a valid but nonexistent creatorId instead of another user', async () => {
      const ctx = mockContext();
      const missingId = '507f1f77bcf86cd799439013';
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        userResolver.Query.user(null, { creatorId: missingId }, ctx)
      ).resolves.toBeNull();
      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: missingId, ...FINISHED_SIGNUP_WHERE },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
      });
    });

    it('uses user_id before other arguments', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: otherId,
        username: 'bob',
        accountStatus: 'active',
      });

      const result = await userResolver.Query.user(
        null,
        { user_id: otherId, creatorId: actorId, username: 'alice' },
        ctx
      );

      expect(result?._id).toBe(otherId);
      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: otherId, ...FINISHED_SIGNUP_WHERE },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
      });
    });

    it('uses creatorId before username', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: otherId,
        username: 'bob',
        accountStatus: 'active',
      });

      const result = await userResolver.Query.user(
        null,
        { creatorId: otherId, username: 'alice' },
        ctx
      );

      expect(result?._id).toBe(otherId);
      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: { id: otherId, ...FINISHED_SIGNUP_WHERE },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
      });
    });
  });

  describe('Query.searchUser', () => {
    it('returns empty array when queryName is empty', async () => {
      const ctx = mockContext();
      const result = await userResolver.Query.searchUser(null, { queryName: '' }, ctx);

      expect(result).toEqual([]);
      expect(ctx.prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('escapes the search text, since contains is a regex on MongoDB (#880)', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([
        { id: actorId, username: 'alice', accountStatus: 'active' },
      ]);

      const result = await userResolver.Query.searchUser(null, { queryName: '(@.*[' }, ctx);

      expect(ctx.prisma.user.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { name: { contains: '\\(@\\.\\*\\[', mode: 'insensitive' } },
            { username: { contains: '\\(@\\.\\*\\[', mode: 'insensitive' } },
          ],
          ...FINISHED_SIGNUP_WHERE,
        },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
        take: 20,
      });
      expect(result).toHaveLength(1);
    });

    it('leaves out disabled accounts in code and returns at most 10', async () => {
      const ctx = mockContext();
      const rows = Array.from({ length: 14 }, (_, i) => ({
        id: `507f1f77bcf86cd7994390${String(i).padStart(2, '0')}`,
        username: `user${i}`,
        accountStatus: i < 3 ? 'disabled' : 'active',
      }));
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue(rows);

      const result = await userResolver.Query.searchUser(null, { queryName: 'user' }, ctx);

      expect(result).toHaveLength(10);
      expect(result.map((u) => u.username)).not.toContain('user0');
      expect(result[0].username).toBe('user3');
    });
  });

  describe('Mutation.updateUser', () => {
    it('requires authentication', async () => {
      await expect(
        userResolver.Mutation.updateUser(
          null,
          { user: { _id: actorId, bio: 'Hello' } },
          { ...mockContext(), user: null }
        )
      ).rejects.toThrow(GraphQLError);
    });

    it('updates own bio as plain text', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
        id: actorId,
        username: 'alice',
        bio: 'Thoughtful dialogue',
      });

      const result = await userResolver.Mutation.updateUser(
        null,
        { user: { _id: actorId, bio: '  Thoughtful dialogue  ' } },
        ctx
      );

      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: actorId },
        data: { bio: 'Thoughtful dialogue' },
        select: {
          id: true,
          name: true,
          username: true,
          avatar: true,
          bio: true,
          contributorBadge: true,
          upvotes: true,
          downvotes: true,
          followingIds: true,
          followerIds: true,
          reputation: true,
        },
      });
      expect(result.bio).toBe('Thoughtful dialogue');
    });

    it('saves a new username in lowercase and checks it ignoring capitals (#748)', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({ id: actorId, username: 'alice_r' });

      await userResolver.Mutation.updateUser(
        null,
        { user: { _id: actorId, username: ' Alice_R ' } },
        ctx
      );

      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          username: { equals: 'alice_r', mode: 'insensitive' },
          NOT: { id: actorId },
        },
        select: { id: true },
      });
      expect((ctx.prisma.user.update as jest.Mock).mock.calls[0][0].data).toEqual({
        username: 'alice_r',
      });
    });

    describe('username rule (#849)', () => {
      it.each(['alice@example.com', 'al', 'a'.repeat(21), 'alice.r', 'alice r'])(
        'refuses %p, which signup would refuse too',
        async (username) => {
          const ctx = mockContext();
          (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
            id: actorId,
            password: 'hash',
            status: null,
            username: 'alice',
          });

          await expect(
            userResolver.Mutation.updateUser(null, { user: { _id: actorId, username } }, ctx)
          ).rejects.toThrow('Username must be 3 to 20 letters, digits or underscores');
          expect(ctx.prisma.user.update).not.toHaveBeenCalled();
        }
      );

      it('lets a member with an older username save their other details', async () => {
        const ctx = mockContext();
        (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
          id: actorId,
          password: 'hash',
          status: null,
          username: 'old.name',
        });
        (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
          id: actorId,
          username: 'old.name',
        });

        await userResolver.Mutation.updateUser(
          null,
          { user: { _id: actorId, username: 'Old.Name', name: 'Old Name' } },
          ctx
        );

        expect((ctx.prisma.user.update as jest.Mock).mock.calls[0][0].data).toEqual({
          name: 'Old Name',
        });
        expect(ctx.prisma.user.findFirst).not.toHaveBeenCalled();
      });

      it('makes a member change a username that holds an @, even unchanged (#942)', async () => {
        const ctx = mockContext();
        (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
          id: actorId,
          password: 'hash',
          status: null,
          username: 'old.name@example.test',
        });

        await expect(
          userResolver.Mutation.updateUser(
            null,
            { user: { _id: actorId, username: 'Old.Name@example.test', name: 'Old Name' } },
            ctx
          )
        ).rejects.toThrow('Username must be 3 to 20 letters, digits or underscores');
        expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      });

      it('still saves an unchanged username with capitals in lowercase (#826)', async () => {
        const ctx = mockContext();
        (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
          id: actorId,
          password: 'hash',
          status: null,
          username: 'Alice',
        });
        (ctx.prisma.user.update as jest.Mock).mockResolvedValue({ id: actorId, username: 'alice' });

        await userResolver.Mutation.updateUser(
          null,
          { user: { _id: actorId, username: 'Alice' } },
          ctx
        );

        expect((ctx.prisma.user.update as jest.Mock).mock.calls[0][0].data).toEqual({
          username: 'alice',
        });
      });
    });

    it('refuses a username another account has with different capitals (#748)', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'someone-else' });

      await expect(
        userResolver.Mutation.updateUser(null, { user: { _id: actorId, username: 'Bobby' } }, ctx)
      ).rejects.toThrow('Username already exists!');
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects HTML in bio', async () => {
      const ctx = mockContext();
      await expect(
        userResolver.Mutation.updateUser(null, { user: { _id: actorId, bio: '<b>nope</b>' } }, ctx)
      ).rejects.toThrow(/plain text/);
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('forbids non-admin from updating another user', async () => {
      await expect(
        userResolver.Mutation.updateUser(
          null,
          { user: { _id: otherId, bio: 'Nope' } },
          mockContext({ admin: false })
        )
      ).rejects.toThrow(/Not authorized/);
    });

    it('allows admin to update contributorBadge on another user', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
        id: otherId,
        username: 'bob',
        contributorBadge: true,
      });

      const result = await userResolver.Mutation.updateUser(
        null,
        { user: { _id: otherId, contributorBadge: true } },
        ctx
      );

      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: otherId },
        data: { contributorBadge: true },
        select: {
          id: true,
          name: true,
          username: true,
          avatar: true,
          bio: true,
          contributorBadge: true,
          upvotes: true,
          downvotes: true,
          followingIds: true,
          followerIds: true,
          reputation: true,
        },
      });
      expect(result.contributorBadge).toBe(true);
    });

    it('throws NOT_FOUND when Prisma P2025 error occurs', async () => {
      const ctx = mockContext();
      const prismaError = new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: '6.0.0',
      });
      (ctx.prisma.user.update as jest.Mock).mockRejectedValue(prismaError);

      await expect(
        userResolver.Mutation.updateUser(null, { user: { _id: actorId, bio: 'Test' } }, ctx)
      ).rejects.toThrow(/User not found/);
    });

    it('hashes password changes for completed accounts', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: actorId,
        password: 'already-set',
        status: null,
      });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
        id: actorId,
        username: 'alice',
      });

      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await userResolver.Mutation.updateUser(
        null,
        { user: { _id: actorId, password: 'NewPassword1', currentPassword: 'OldPassword1' } },
        ctx
      );

      expect(bcrypt.compare).toHaveBeenCalledWith('OldPassword1', 'already-set');
      expect(bcrypt.genSalt).toHaveBeenCalledWith(10);
      expect(bcrypt.hash).toHaveBeenCalledWith('NewPassword1', 'salt');
      expect(ctx.prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: actorId },
          data: { password: 'hashed-password' },
        })
      );
    });

    describe('email stays fixed; password changes need the current password (#748)', () => {
      const completedAccount = {
        id: actorId,
        email: 'alice@example.com',
        password: 'stored-hash',
        status: null,
      };

      function accountContext(): GraphQLContext {
        const ctx = mockContext();
        (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue(completedAccount);
        (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
        (ctx.prisma.user.update as jest.Mock).mockResolvedValue({ id: actorId, username: 'alice' });
        return ctx;
      }

      it('refuses a new password without the current one', async () => {
        const ctx = accountContext();

        await expect(
          userResolver.Mutation.updateUser(
            null,
            { user: { _id: actorId, password: 'NewPassword1' } },
            ctx
          )
        ).rejects.toMatchObject({
          message: 'Enter your current password to change your password',
          extensions: { code: 'BAD_USER_INPUT' },
        });
        expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      });

      it('refuses a wrong current password', async () => {
        const ctx = accountContext();
        (bcrypt.compare as jest.Mock).mockResolvedValue(false);

        await expect(
          userResolver.Mutation.updateUser(
            null,
            { user: { _id: actorId, password: 'NewPassword1', currentPassword: 'Guess1234' } },
            ctx
          )
        ).rejects.toMatchObject({
          message: 'Current password is incorrect',
          extensions: { code: 'BAD_USER_INPUT' },
        });
        expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      });

      it('refuses a weak new password before checking the current one', async () => {
        const ctx = accountContext();

        for (const weak of ['short1A', 'alllowercase1', 'NoDigitsHere', 'A1'.padEnd(129, 'a')]) {
          await expect(
            userResolver.Mutation.updateUser(
              null,
              { user: { _id: actorId, password: weak, currentPassword: 'OldPassword1' } },
              ctx
            )
          ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
        }
        expect(bcrypt.compare).not.toHaveBeenCalled();
        expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      });

      it('refuses a new email, even with the right current password', async () => {
        const ctx = accountContext();
        (bcrypt.compare as jest.Mock).mockResolvedValue(true);

        for (const email of ['new@example.com', 'not-an-email', '']) {
          await expect(
            userResolver.Mutation.updateUser(
              null,
              { user: { _id: actorId, email, currentPassword: 'OldPassword1' } },
              ctx
            )
          ).rejects.toMatchObject({
            message: "Email addresses can't be changed right now",
            extensions: { code: 'FORBIDDEN' },
          });
        }
        expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      });

      it('saves the unchanged email without asking for the password', async () => {
        const ctx = accountContext();

        await userResolver.Mutation.updateUser(
          null,
          { user: { _id: actorId, email: ' Alice@example.com ', bio: 'Hi' } },
          ctx
        );

        expect(bcrypt.compare).not.toHaveBeenCalled();
        // The email is left as it is; only the About text is saved.
        expect((ctx.prisma.user.update as jest.Mock).mock.calls[0][0].data).toEqual({ bio: 'Hi' });
      });

      it('pauses changes after too many current password checks', async () => {
        const ctx = accountContext();
        (ctx.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({ value: { count: 11 } });

        await expect(
          userResolver.Mutation.updateUser(
            null,
            { user: { _id: actorId, password: 'NewPassword1', currentPassword: 'Guess1234' } },
            ctx
          )
        ).rejects.toMatchObject({ extensions: { code: 'TOO_MANY_REQUESTS' } });
        expect(bcrypt.compare).not.toHaveBeenCalled();
      });
    });

    it('ignores avatar, which only changes through updateUserAvatar', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({ id: actorId, username: 'alice' });

      await userResolver.Mutation.updateUser(
        null,
        { user: { _id: actorId, bio: 'Hi', avatar: 'https://example.com/x.png' } },
        ctx
      );

      const call = (ctx.prisma.user.update as jest.Mock).mock.calls[0][0];
      expect(call.data).toEqual({ bio: 'Hi' });
    });

    it('returns the public profile when only avatar was sent', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: actorId,
        username: 'alice',
      });

      const result = await userResolver.Mutation.updateUser(
        null,
        { user: { _id: actorId, avatar: 'https://example.com/x.png' } },
        ctx
      );

      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      expect(ctx.prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: actorId },
        select: PUBLIC_USER_SELECT,
      });
      expect(result.username).toBe('alice');
    });

    it('rejects unfinished invite accounts from updateUser', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: actorId,
        password: null,
        status: 4,
      });

      await expect(
        userResolver.Mutation.updateUser(
          null,
          { user: { _id: actorId, password: 'NewPassword1' } },
          ctx
        )
      ).rejects.toThrow(/complete signup via completeSignup/);
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('Mutation.updateUserAvatar', () => {
    const avatarQualities = {
      topType: 'LongHairDreads',
      accessoriesType: 'Round',
      hatColor: 'Blue02',
      hairColor: 'Black',
      facialHairType: 'Blank',
      facialHairColor: 'BrownDark',
      clotheType: 'Hoodie',
      clotheColor: 'PastelGreen',
      graphicType: 'Bear',
      eyeType: 'Happy',
      eyebrowType: 'DefaultNatural',
      mouthType: 'Smile',
      skinColor: 'Brown',
    };

    const save = (
      qualities: unknown,
      ctx: GraphQLContext = mockContext(),
      userId: string = actorId
    ): Promise<unknown> =>
      userResolver.Mutation.updateUserAvatar(
        null,
        { user_id: userId, avatarQualities: qualities as Record<string, unknown> },
        ctx
      );

    it('requires authentication', async () => {
      await expect(save(avatarQualities, { ...mockContext(), user: null })).rejects.toThrow(
        GraphQLError
      );
    });

    it('saves exactly the 13 qualities for the member', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
        id: actorId,
        username: 'alice',
        avatar: avatarQualities,
      });

      const result = (await save(avatarQualities, ctx)) as { avatar: unknown };

      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: actorId },
        data: { avatar: avatarQualities },
        select: {
          id: true,
          name: true,
          username: true,
          avatar: true,
          bio: true,
          contributorBadge: true,
          upvotes: true,
          downvotes: true,
          followingIds: true,
          followerIds: true,
          reputation: true,
        },
      });
      expect(result.avatar).toEqual(avatarQualities);
    });

    it('forbids changing another member avatar, also for admins', async () => {
      await expect(save(avatarQualities, mockContext({ admin: false }), otherId)).rejects.toThrow(
        /Not authorized/
      );
      const adminCtx = mockContext({ admin: true });
      await expect(save(avatarQualities, adminCtx, otherId)).rejects.toThrow(/Not authorized/);
      expect(adminCtx.prisma.user.update).not.toHaveBeenCalled();
    });

    it.each([
      ['null', null, /must be an object/],
      ['an array', [avatarQualities], /must be an object/],
      ['a string', 'https://example.com/me.png', /must be an object/],
      ['a missing key', { ...avatarQualities, skinColor: undefined }, /skinColor is required/],
      ['an unknown key', { ...avatarQualities, url: 'https://example.com/x.png' }, /Unknown/],
      ['an unknown value', { ...avatarQualities, eyeType: 'Lasers' }, /eyeType has an unsupported/],
      ['a nested value', { ...avatarQualities, topType: { $ne: null } }, /topType is required/],
    ])('rejects %s as BAD_USER_INPUT without saving', async (_label, qualities, message) => {
      const ctx = mockContext();
      const error = await save(qualities, ctx).catch((err: unknown) => err);
      expect(error).toBeInstanceOf(GraphQLError);
      expect((error as GraphQLError).message).toMatch(message);
      expect((error as GraphQLError).extensions.code).toBe('BAD_USER_INPUT');
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      expect(ctx.prisma.$runCommandRaw).not.toHaveBeenCalled();
    });

    it('rate limits avatar saves', async () => {
      const ctx = mockContext();
      (ctx.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({
        value: { count: 31, resetAt: { $date: new Date(Date.now() + 60_000).toISOString() } },
      });
      const error = await save(avatarQualities, ctx).catch((err: unknown) => err);
      expect((error as GraphQLError).extensions.code).toBe('TOO_MANY_REQUESTS');
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('Mutation.reportBot', () => {
    const validUserId = otherId;
    const validReporterId = actorId;

    it('throws UNAUTHENTICATED GraphQLError when user is not authenticated', async () => {
      await expect(
        userResolver.Mutation.reportBot(
          null,
          { userId: validUserId, reporterId: validReporterId },
          { ...mockContext(), user: null }
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Authentication required',
          extensions: expect.objectContaining({ code: 'UNAUTHENTICATED' }),
        })
      );
    });

    it('throws BAD_USER_INPUT GraphQLError when userId or reporterId is missing', async () => {
      const ctx = mockContext();

      await expect(
        userResolver.Mutation.reportBot(null, { userId: '', reporterId: validReporterId }, ctx)
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'User ID and Reporter ID are required',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );

      await expect(
        userResolver.Mutation.reportBot(null, { userId: validUserId, reporterId: '' }, ctx)
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'User ID and Reporter ID are required',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );
    });

    it('throws BAD_USER_INPUT GraphQLError when userId or reporterId has invalid ObjectId format', async () => {
      const ctx = mockContext();

      await expect(
        userResolver.Mutation.reportBot(
          null,
          { userId: 'invalid-id', reporterId: validReporterId },
          ctx
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Invalid ID format',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );

      await expect(
        userResolver.Mutation.reportBot(
          null,
          { userId: validUserId, reporterId: 'invalid-id' },
          ctx
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Invalid ID format',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );
    });

    it('throws FORBIDDEN GraphQLError when reporting on behalf of another user', async () => {
      const ctx = mockContext();

      await expect(
        userResolver.Mutation.reportBot(null, { userId: validUserId, reporterId: otherId }, ctx)
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Not authorized to report on behalf of another user',
          extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
        })
      );
    });

    it('throws BAD_USER_INPUT GraphQLError when user attempts to report themself', async () => {
      const ctx = mockContext();

      await expect(
        userResolver.Mutation.reportBot(null, { userId: actorId, reporterId: actorId }, ctx)
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'Cannot report yourself as a bot',
          extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }),
        })
      );
    });

    it('throws NOT_FOUND GraphQLError when target user does not exist', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        userResolver.Mutation.reportBot(
          null,
          { userId: validUserId, reporterId: validReporterId },
          ctx
        )
      ).rejects.toThrow(
        expect.objectContaining({
          message: 'User not found',
          extensions: expect.objectContaining({ code: 'NOT_FOUND' }),
        })
      );

      expect(ctx.prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: validUserId },
        select: { id: true },
      });
    });

    it('returns ALREADY_REPORTED instead of throwing when the user already reported this target', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: validUserId });
      (ctx.prisma.botReport.findFirst as jest.Mock).mockResolvedValue({ id: 'report-id-123' });

      const result = await userResolver.Mutation.reportBot(
        null,
        { userId: validUserId, reporterId: validReporterId },
        ctx
      );

      expect(result).toEqual({
        code: 'ALREADY_REPORTED',
        message: 'You have already reported this user as a bot',
      });
      // A repeat report is not a failure, and it must not count twice.
      expect(ctx.prisma.botReport.create).not.toHaveBeenCalled();
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('returns ALREADY_REPORTED instead of throwing when a duplicate report race occurs (P2002)', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: validUserId });
      (ctx.prisma.botReport.findFirst as jest.Mock).mockResolvedValue(null);

      const p2002Error = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.0.0',
      });
      (ctx.prisma.botReport.create as jest.Mock).mockRejectedValue(p2002Error);

      const result = await userResolver.Mutation.reportBot(
        null,
        { userId: validUserId, reporterId: validReporterId },
        ctx
      );

      expect(result).toEqual({
        code: 'ALREADY_REPORTED',
        message: 'You have already reported this user as a bot',
      });
      // The racing request lost: it must not bump the target's botReports counter.
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('re-throws unexpected database errors', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: validUserId });
      (ctx.prisma.botReport.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.botReport.create as jest.Mock).mockRejectedValue(new Error('DB failure'));

      await expect(
        userResolver.Mutation.reportBot(
          null,
          { userId: validUserId, reporterId: validReporterId },
          ctx
        )
      ).rejects.toThrow('DB failure');
    });

    it('successfully reports bot, updates target user, and returns { code, message }', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: validUserId });
      (ctx.prisma.botReport.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.botReport.create as jest.Mock).mockResolvedValue({
        id: 'new-report-id',
        reporterId: validReporterId,
        userId: validUserId,
      });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({ id: validUserId });

      const result = await userResolver.Mutation.reportBot(
        null,
        { userId: validUserId, reporterId: validReporterId },
        ctx
      );

      expect(ctx.prisma.botReport.create).toHaveBeenCalledWith({
        data: {
          reporterId: validReporterId,
          userId: validUserId,
        },
      });

      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: validUserId },
        data: {
          botReports: { increment: 1 },
          lastBotReportDate: expect.any(Date),
        },
        select: { id: true },
      });

      expect(result).toEqual({
        code: 'SUCCESS',
        message: 'Bot report submitted successfully',
      });
    });
  });

  describe('Query.getUserReports', () => {
    const targetId = '507f1f77bcf86cd799439013';
    const created = new Date('2026-01-01T00:00:00.000Z');
    const record = {
      id: 'report-1',
      reporterId: otherId,
      reportedUserId: targetId,
      reason: 'spam',
      description: 'Spam',
      status: 'pending',
      severity: 'medium',
      adminNotes: 'checked',
      created,
      createdAt: created,
      updatedAt: created,
    };
    const reporter = { id: otherId, username: 'bob', name: 'Bob' };
    const reportedUser = { id: targetId, username: 'carol', name: 'Carol' };

    it('requires authentication', async () => {
      await expect(
        userResolver.Query.getUserReports(
          null,
          { userId: targetId },
          { ...mockContext(), user: null }
        )
      ).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    });

    it('rejects a non-admin and never queries reports', async () => {
      const ctx = mockContext({ admin: false });

      await expect(
        userResolver.Query.getUserReports(null, { userId: targetId }, ctx)
      ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
      expect(ctx.prisma.userReport.findMany).not.toHaveBeenCalled();
    });

    it('rejects a malformed userId', async () => {
      const ctx = mockContext({ admin: true });

      await expect(
        userResolver.Query.getUserReports(null, { userId: 'nope' }, ctx)
      ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
      expect(ctx.prisma.userReport.findMany).not.toHaveBeenCalled();
    });

    it('rejects an unknown status', async () => {
      const ctx = mockContext({ admin: true });

      await expect(
        userResolver.Query.getUserReports(null, { userId: targetId, status: 'bogus' }, ctx)
      ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
      expect(ctx.prisma.userReport.findMany).not.toHaveBeenCalled();
    });

    it('queries with a status filter and a cap', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.userReport.findMany as jest.Mock).mockResolvedValue([]);

      await userResolver.Query.getUserReports(null, { userId: targetId, status: 'pending' }, ctx);

      expect(ctx.prisma.userReport.findMany).toHaveBeenCalledWith({
        where: { reportedUserId: targetId, status: 'pending' },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    });

    it('maps Prisma fields to the GraphQL shape', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.userReport.findMany as jest.Mock).mockResolvedValue([record]);
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([reporter, reportedUser]);

      const [report] = await userResolver.Query.getUserReports(null, { userId: targetId }, ctx);

      expect(ctx.prisma.user.findMany).toHaveBeenCalledWith({
        where: { id: { in: [otherId, targetId] } },
        select: PUBLIC_USER_SELECT,
      });

      expect(report).toMatchObject({
        _id: 'report-1',
        _reporterId: otherId,
        _reportedUserId: targetId,
        reason: 'spam',
        adminNotes: 'checked',
        createdAt: created.toISOString(),
        updatedAt: created.toISOString(),
      });
      expect(report.reporter).toMatchObject({ _id: otherId, username: 'bob' });
      expect(report.reportedUser).toMatchObject({ _id: targetId, username: 'carol' });
    });

    it('returns null for a reporter whose account no longer exists', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.userReport.findMany as jest.Mock).mockResolvedValue([record]);
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([reportedUser]);

      const [report] = await userResolver.Query.getUserReports(null, { userId: targetId }, ctx);

      expect(report.reporter).toBeNull();
      expect(report.reportedUser).toMatchObject({ username: 'carol' });
    });

    it('never returns null timestamps for legacy records', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.userReport.findMany as jest.Mock).mockResolvedValue([
        { ...record, createdAt: null, updatedAt: null },
      ]);
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      const [report] = await userResolver.Query.getUserReports(null, { userId: targetId }, ctx);

      expect(report.createdAt).toBe(created.toISOString());
      expect(report.updatedAt).toBe(created.toISOString());
    });
  });
  describe('Query.getBotReportedUsers', () => {
    const joined = new Date('2025-01-01T00:00:00.000Z');
    const lastReport = new Date('2026-02-01T00:00:00.000Z');

    it.each([
      { label: 'a signed-out caller', user: null, code: 'UNAUTHENTICATED' },
      { label: 'a non-admin member', user: { _id: actorId, admin: false }, code: 'FORBIDDEN' },
    ])('rejects $label and never queries users', async ({ user, code }) => {
      const ctx = { ...mockContext(), user } as GraphQLContext;

      await expect(userResolver.Query.getBotReportedUsers(null, {}, ctx)).rejects.toMatchObject({
        extensions: { code },
      });
      expect(ctx.prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('rejects an unknown sortBy', async () => {
      const ctx = mockContext({ admin: true });

      await expect(
        userResolver.Query.getBotReportedUsers(null, { sortBy: 'joined' }, ctx)
      ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
      expect(ctx.prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('rejects a non-positive limit', async () => {
      const ctx = mockContext({ admin: true });

      await expect(
        userResolver.Query.getBotReportedUsers(null, { limit: 0 }, ctx)
      ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
      expect(ctx.prisma.user.findMany).not.toHaveBeenCalled();
    });

    it('defaults to botReports ordering, limit 100, and users with reports only', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      await userResolver.Query.getBotReportedUsers(null, {}, ctx);

      expect(ctx.prisma.user.findMany).toHaveBeenCalledWith({
        where: { botReports: { gt: 0 } },
        orderBy: [{ botReports: 'desc' }, { lastBotReportDate: 'desc' }],
        take: 100,
        select: expect.objectContaining({ email: true, botReports: true, joined: true }),
      });
    });

    it('orders by last report date first for sortBy lastReportDate', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      await userResolver.Query.getBotReportedUsers(null, { sortBy: 'lastReportDate' }, ctx);

      expect(ctx.prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ lastBotReportDate: 'desc' }, { botReports: 'desc' }],
        })
      );
    });

    it('caps limit at 500', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([]);

      await userResolver.Query.getBotReportedUsers(null, { limit: 10000 }, ctx);

      expect(ctx.prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 500 }));
    });

    it('maps the fields the admin bot list shows', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findMany as jest.Mock).mockResolvedValue([
        {
          id: otherId,
          username: 'bot1',
          name: 'Bot One',
          email: 'bot1@example.com',
          botReports: 3,
          accountStatus: 'active',
          lastBotReportDate: lastReport,
          joined,
          contributorBadge: true,
        },
      ]);

      const [user] = await userResolver.Query.getBotReportedUsers(null, {}, ctx);

      expect(user).toMatchObject({
        _id: otherId,
        username: 'bot1',
        email: 'bot1@example.com',
        botReports: 3,
        accountStatus: 'active',
        contributorBadge: true,
      });
    });
  });

  describe('Mutation.followUser', () => {
    it('requires authentication', async () => {
      await expect(
        userResolver.Mutation.followUser(
          null,
          { user_id: otherId, action: 'follow' },
          { ...mockContext(), user: null }
        )
      ).rejects.toThrow(/Authentication required/);
    });

    it('rejects self-follow', async () => {
      await expect(
        userResolver.Mutation.followUser(
          null,
          { user_id: actorId, action: 'follow' },
          mockContext()
        )
      ).rejects.toThrow(/Can't follow the same user/);
    });

    it('follows a user, updates both arrays, and notifies once', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock)
        .mockResolvedValueOnce({
          id: actorId,
          name: 'Alice',
          username: 'alice',
          followingIds: [],
          accountStatus: 'active',
        })
        .mockResolvedValueOnce({
          id: otherId,
          followerIds: [],
          accountStatus: 'active',
        });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({ id: actorId });
      (ctx.prisma.user.findUniqueOrThrow as jest.Mock).mockResolvedValue({
        id: actorId,
        username: 'alice',
        name: 'Alice',
        followingIds: [otherId],
        followerIds: [],
      });

      const result = await userResolver.Mutation.followUser(
        null,
        { user_id: otherId, action: 'follow' },
        ctx
      );

      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: actorId },
        data: { followingIds: [otherId] },
        select: { id: true },
      });
      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: otherId },
        data: { followerIds: [actorId] },
        select: { id: true },
      });
      expect(ctx.prisma.notification.create).toHaveBeenCalled();
      expect(result._id).toBe(actorId);
      expect(result._followingId).toEqual([otherId]);
    });

    it('unfollows without creating a notification', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock)
        .mockResolvedValueOnce({
          id: actorId,
          name: 'Alice',
          username: 'alice',
          followingIds: [otherId],
          accountStatus: 'active',
        })
        .mockResolvedValueOnce({
          id: otherId,
          followerIds: [actorId],
          accountStatus: 'active',
        });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({ id: actorId });
      (ctx.prisma.user.findUniqueOrThrow as jest.Mock).mockResolvedValue({
        id: actorId,
        username: 'alice',
        followingIds: [],
        followerIds: [],
      });

      await userResolver.Mutation.followUser(null, { user_id: otherId, action: 'un-follow' }, ctx);

      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: actorId },
        data: { followingIds: [] },
        select: { id: true },
      });
      expect(ctx.prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe('Mutation.reportUser', () => {
    it('creates a report and returns SUCCESS', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: otherId });
      (ctx.prisma.userReport.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.userReport.create as jest.Mock).mockResolvedValue({ id: 'report-1' });

      const result = await userResolver.Mutation.reportUser(
        null,
        {
          reportUserInput: {
            _reportedUserId: otherId,
            reason: 'spam',
            description: 'lots of spam',
            severity: 'high',
          },
        },
        ctx
      );

      expect(ctx.prisma.userReport.create).toHaveBeenCalledWith({
        data: {
          reporterId: actorId,
          reportedUserId: otherId,
          reason: 'spam',
          description: 'lots of spam',
          severity: 'high',
          status: 'pending',
        },
        select: { id: true },
      });
      expect(result).toEqual({
        code: 'SUCCESS',
        message: 'User report submitted successfully',
      });
    });

    it('rejects self-reports and duplicates', async () => {
      const ctx = mockContext();

      await expect(
        userResolver.Mutation.reportUser(
          null,
          { reportUserInput: { _reportedUserId: actorId, reason: 'spam' } },
          ctx
        )
      ).rejects.toThrow(/Cannot report yourself/);

      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: otherId });
      (ctx.prisma.userReport.findFirst as jest.Mock).mockResolvedValue({ id: 'existing' });

      await expect(
        userResolver.Mutation.reportUser(
          null,
          { reportUserInput: { _reportedUserId: otherId, reason: 'spam' } },
          ctx
        )
      ).rejects.toThrow(/already reported/);
    });
  });

  describe('Mutation.disableUser / enableUser', () => {
    it('requires a moderator (or admin) for disable and enable (#616)', async () => {
      const ctx = mockContext({ admin: false });

      await expect(
        userResolver.Mutation.disableUser(null, { userId: otherId }, ctx)
      ).rejects.toThrow(/Moderator access required/);
      await expect(
        userResolver.Mutation.enableUser(null, { userId: otherId }, ctx)
      ).rejects.toThrow(/Moderator access required/);
    });

    it('disables and enables a user, logging both (#616)', async () => {
      const ctx = mockContext({ admin: true });
      const logStaffAction = jest.fn().mockResolvedValue({ id: 'log' });
      Object.assign(ctx.prisma, { staffAction: { create: logStaffAction } });
      (ctx.prisma.user.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: otherId, isAdmin: false, accountStatus: 'disabled' })
        .mockResolvedValueOnce({ id: otherId, username: 'bob', accountStatus: 'disabled' })
        .mockResolvedValueOnce({ id: otherId, isAdmin: false, accountStatus: 'disabled' })
        .mockResolvedValueOnce({ id: otherId, username: 'bob', accountStatus: 'active' });
      (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (ctx.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({ n: 1 });

      const disabled = await userResolver.Mutation.disableUser(null, { userId: otherId }, ctx);
      expect(disabled.accountStatus).toBe('disabled');

      const enabled = await userResolver.Mutation.enableUser(null, { userId: otherId }, ctx);
      expect(enabled.accountStatus).toBe('active');
      expect(logStaffAction.mock.calls.map((c) => [c[0].data.action, c[0].data.targetId])).toEqual([
        ['user_disabled', otherId],
        ['user_enabled', otherId],
      ]);
    });

    it('refuses to disable an admin account', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: otherId,
        isAdmin: true,
      });

      await expect(
        userResolver.Mutation.disableUser(null, { userId: otherId }, ctx)
      ).rejects.toThrow(/Cannot disable admin accounts/);
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      expect(ctx.prisma.$runCommandRaw).not.toHaveBeenCalled();
    });

    it('refuses to disable an account pending deletion (pre-check)', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: otherId,
        isAdmin: false,
        accountStatus: 'deletion_in_progress',
      });

      await expect(
        userResolver.Mutation.disableUser(null, { userId: otherId }, ctx)
      ).rejects.toThrow(/Cannot disable an account pending deletion/);
      expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(ctx.prisma.$runCommandRaw).not.toHaveBeenCalled();
    });

    it('refuses to disable when the conditional write claims no row (race)', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: otherId,
        isAdmin: false,
        accountStatus: 'active',
      });
      (ctx.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({ n: 0 });

      await expect(
        userResolver.Mutation.disableUser(null, { userId: otherId }, ctx)
      ).rejects.toThrow(/Cannot disable an account pending deletion/);
    });

    it('writes the disable predicate as part of the update (no read-then-write)', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: otherId, isAdmin: false, accountStatus: 'active' })
        .mockResolvedValueOnce({ id: otherId, username: 'bob', accountStatus: 'disabled' });
      (ctx.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({ n: 1 });

      await userResolver.Mutation.disableUser(null, { userId: otherId }, ctx);

      // The guard is Mongo's $ne, which matches records with no accountStatus field at all.
      expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(ctx.prisma.$runCommandRaw).toHaveBeenCalledWith({
        update: 'users',
        updates: [
          {
            q: { _id: { $oid: otherId }, accountStatus: { $ne: 'deletion_in_progress' } },
            u: {
              $set: {
                accountStatus: 'disabled',
                updatedAt: { $date: expect.any(String) },
              },
            },
          },
        ],
      });
    });

    it('disables a legacy account that has no accountStatus field (#818)', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: otherId, isAdmin: false })
        .mockResolvedValueOnce({ id: otherId, username: 'bob', accountStatus: 'disabled' });
      (ctx.prisma.$runCommandRaw as jest.Mock).mockResolvedValue({ n: 1 });

      const disabled = await userResolver.Mutation.disableUser(null, { userId: otherId }, ctx);

      expect(disabled.accountStatus).toBe('disabled');
      expect(ctx.prisma.$runCommandRaw).toHaveBeenCalledWith(
        expect.objectContaining({
          updates: [
            expect.objectContaining({
              q: expect.objectContaining({ accountStatus: { $ne: 'deletion_in_progress' } }),
            }),
          ],
        })
      );
    });

    it('refuses to enable an account that is not disabled', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: otherId,
        isAdmin: false,
        accountStatus: 'active',
      });
      (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      await expect(
        userResolver.Mutation.enableUser(null, { userId: otherId }, ctx)
      ).rejects.toThrow(/Only disabled accounts can be re-enabled/);
    });

    it('refuses to enable an account pending deletion', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: otherId,
        isAdmin: false,
        accountStatus: 'deletion_in_progress',
      });
      (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      await expect(
        userResolver.Mutation.enableUser(null, { userId: otherId }, ctx)
      ).rejects.toThrow(/Only disabled accounts can be re-enabled/);
    });

    it('writes the enable predicate as part of the update (disabled -> active only)', async () => {
      const ctx = mockContext({ admin: true });
      (ctx.prisma.user.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: otherId, isAdmin: false, accountStatus: 'disabled' })
        .mockResolvedValueOnce({ id: otherId, username: 'bob', accountStatus: 'active' });
      (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      await userResolver.Mutation.enableUser(null, { userId: otherId }, ctx);

      expect(ctx.prisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: otherId,
            accountStatus: 'disabled',
          }),
          data: { accountStatus: 'active' },
        })
      );
    });
  });
});

describe('User.reputation', () => {
  const reputation = {
    _id: 'r1',
    overallScore: 100,
    inviteNetworkScore: 0,
    conductScore: 250,
    activityScore: 1,
    metrics: {} as never,
    lastCalculated: '2026-10-16T15:08:48.328Z',
  };

  beforeEach(() => {
    (loadUserReputation as jest.Mock).mockReset();
  });

  it('returns an embedded reputation without a query', async () => {
    const ctx = mockContext();

    const result = await userResolver.User.reputation(
      { _id: otherId, reputation } as never,
      {},
      ctx
    );

    expect(result).toBe(reputation);
    expect(loadUserReputation).not.toHaveBeenCalled();
  });

  it('loads the stored or calculated reputation for a legacy user', async () => {
    const ctx = mockContext();
    (loadUserReputation as jest.Mock).mockResolvedValue(reputation);

    const result = await userResolver.User.reputation({ _id: otherId } as never, {}, ctx);

    expect(loadUserReputation).toHaveBeenCalledWith(ctx.prisma, otherId);
    expect(result).toBe(reputation);
  });
});
