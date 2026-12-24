process.env.JWT_SECRET = 'test_secret';
process.env.NODE_ENV = 'test';

import { GraphQLError } from 'graphql';
import { createRateLimitStore } from '../../helpers/rateLimitStore';
import { Prisma } from '@prisma/client';
import { userInviteResolver } from '~/data/resolvers/userInviteResolver';
import * as auth from '~/data/utils/authentication';
import sendGridEmail from '~/data/utils/send-grid-mail';
import { CURRENT_TERMS_VERSION } from '~/data/utils/termsPolicy';
import type { GraphQLContext } from '~/types/graphql';

jest.mock('~/data/utils/send-grid-mail', () => ({
  __esModule: true,
  default: jest.fn().mockResolvedValue({ success: true }),
  SENDGRID_TEMPLATE_IDS: {
    INVITE_REQUEST_RECEIVED_CONFIRMATION: 'tpl-confirm',
    INVITATION_APPROVE: 'tpl-approve',
    INVITATION_DECLINE: 'tpl-decline',
  },
}));

jest.mock('~/data/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

const userId = '507f1f77bcf86cd799439011';
const linkInviteId = '507f1f77bcf86cd799439044';

/** A signup link bound to its invite, as every link is since #704. */
const signupLink = (email = 'invitee@example.com', expiresIn = auth.ADMIN_INVITE_TTL_SECONDS) =>
  auth.generateInviteSignupToken(userId, expiresIn, { inviteId: linkInviteId, email });

/** The link's invite, pending and open, so it can be used and claimed. */
function openInvite(ctx: GraphQLContext, email = 'invitee@example.com'): void {
  (ctx.prisma.userInvite.findUnique as jest.Mock).mockResolvedValue({
    email,
    status: 'pending',
    expiresAt: new Date(Date.now() + 60 * 60_000),
  });
  (ctx.prisma.userInvite.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
}

/** A link signed the way approvals were before #704: no invite id or address. */
const legacyLink = () =>
  (jest.requireActual('jsonwebtoken') as typeof import('jsonwebtoken')).sign(
    { userId, type: 'invite_signup', purpose: 'completeSignup' },
    'test_secret',
    { expiresIn: 3600 }
  );

function mockContext(overrides: Partial<GraphQLContext> = {}): GraphQLContext {
  return {
    prisma: {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      userInvite: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: '507f1f77bcf86cd799439033' }),
        updateMany: jest.fn(),
      },
      staffAction: { create: jest.fn().mockResolvedValue({ id: 'log' }) },
      $runCommandRaw: createRateLimitStore().$runCommandRaw,
    },
    user: { _id: userId, admin: true },
    ...overrides,
  } as unknown as GraphQLContext;
}

describe('userInviteResolver', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('completeSignup', () => {
    it('rejects missing or stale Terms version', async () => {
      const ctx = mockContext();
      const token = signupLink();

      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token,
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: 'stale',
          },
          ctx
        )
      ).rejects.toThrow(GraphQLError);
    });

    it('rejects when invite user already has a password', async () => {
      const ctx = mockContext();
      const token = signupLink('a@b.com');
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        password: 'already-set',
        status: 4,
        accountStatus: 'active',
        email: 'a@b.com',
      });

      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token,
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow(/already been completed/);
    });

    it('rejects when invite status is not approved (4)', async () => {
      const ctx = mockContext();
      const token = signupLink('a@b.com');
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        password: null,
        status: 1,
        accountStatus: 'active',
        email: 'a@b.com',
      });

      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token,
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow(/not approved/);
    });

    it('rejects signup completion for a non-active account', async () => {
      const ctx = mockContext();
      const token = signupLink('a@b.com');
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        password: null,
        status: 4,
        accountStatus: 'deletion_in_progress',
        email: 'a@b.com',
      });

      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token,
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow(/invalid or the account is unavailable/);
    });

    it('creates user password and TermsAcceptance atomically', async () => {
      const ctx = mockContext();
      const token = signupLink();
      openInvite(ctx);
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        password: null,
        status: 4,
        accountStatus: 'active',
        email: 'invitee@example.com',
      });
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
        id: userId,
        username: 'newuser',
        name: null,
        accountStatus: 'active',
      });

      const result = await userInviteResolver.Mutation.completeSignup(
        null,
        {
          token,
          username: 'newuser',
          password: 'Password1',
          acceptedTermsVersion: CURRENT_TERMS_VERSION,
        },
        ctx
      );

      expect(ctx.prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: userId },
          data: expect.objectContaining({
            username: 'newuser',
            emailVerified: true,
            termsAcceptances: {
              create: expect.objectContaining({
                termsVersion: CURRENT_TERMS_VERSION,
                source: 'invite_completion',
              }),
            },
          }),
        })
      );
      // Completing an already-active/legacy-unset invite must not race deletion by
      // writing the account back to active.
      expect((ctx.prisma.user.update as jest.Mock).mock.calls[0][0].data).not.toHaveProperty(
        'accountStatus'
      );
      expect(result).toMatchObject({ _id: userId, username: 'newuser' });
      // Every link claims its invite once (#704).
      expect(ctx.prisma.userInvite.updateMany).toHaveBeenCalledWith({
        where: { id: linkInviteId, status: 'pending', expiresAt: { gt: expect.any(Date) } },
        // The account that finished signup is recorded on the invite (#944).
        data: { status: 'accepted', acceptedById: userId },
      });
    });

    it('saves the username in lowercase, like legacy (#748)', async () => {
      const ctx = mockContext();
      const token = signupLink();
      openInvite(ctx);
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        password: null,
        status: 4,
        accountStatus: 'active',
        email: 'invitee@example.com',
      });
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
        id: userId,
        username: 'newuser',
        accountStatus: 'active',
      });

      await userInviteResolver.Mutation.completeSignup(
        null,
        {
          token,
          username: ' NewUser ',
          password: 'Password1',
          acceptedTermsVersion: CURRENT_TERMS_VERSION,
        },
        ctx
      );

      expect(ctx.prisma.user.findFirst).toHaveBeenCalledWith({
        where: {
          username: { equals: 'newuser', mode: 'insensitive' },
          NOT: { id: userId },
        },
        select: { id: true },
      });
      expect(ctx.prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ username: 'newuser' }) })
      );
    });

    it('refuses a username taken with different capitals (#748)', async () => {
      const ctx = mockContext();
      const token = signupLink();
      openInvite(ctx);
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        password: null,
        status: 4,
        accountStatus: 'active',
        email: 'invitee@example.com',
      });
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'someone-else' });

      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token,
            username: 'NewUser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow('Username already exists!');
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects when TermsAcceptance write fails (unique constraint)', async () => {
      const ctx = mockContext();
      const token = signupLink();
      openInvite(ctx);
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        password: null,
        status: 4,
        accountStatus: 'active',
        email: 'invitee@example.com',
      });
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.user.update as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['userId', 'termsVersion'] },
        })
      );

      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token,
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow(/Username already exists or terms already accepted/);
    });

    it('rejects a forged session-style token without invite type', async () => {
      const ctx = mockContext();
      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token: 'not-a-valid-token',
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow(/Invalid invite signup token/);
    });

    it('rejects a missing token', async () => {
      const ctx = mockContext();
      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token: '',
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow(/token, username, and password are required/);
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('rejects an expired invite token', async () => {
      const ctx = mockContext();
      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token: signupLink('invitee@example.com', -60),
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow(/Invite signup token has expired/);
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses a link without an invite id, as approvals were sent before #704', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        password: null,
        status: 4,
        accountStatus: 'active',
        email: 'invitee@example.com',
      });

      await expect(
        userInviteResolver.Mutation.completeSignup(
          null,
          {
            token: legacyLink(),
            username: 'newuser',
            password: 'Password1',
            acceptedTermsVersion: CURRENT_TERMS_VERSION,
          },
          ctx
        )
      ).rejects.toThrow(/Invalid invite signup token/);
      expect(ctx.prisma.userInvite.updateMany).not.toHaveBeenCalled();
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('verifyInviteSignupToken', () => {
    it('returns user info for a valid unused invite token', async () => {
      const ctx = mockContext();
      const token = signupLink();
      openInvite(ctx);
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'invitee@example.com',
        username: 'invitee@example.com',
        password: null,
        status: 4,
        accountStatus: 'active',
      });

      const result = await userInviteResolver.Query.verifyInviteSignupToken(null, { token }, ctx);

      expect(result).toEqual({
        _id: userId,
        email: 'invitee@example.com',
        username: 'invitee@example.com',
      });
    });

    it('returns null when signup was already completed', async () => {
      const ctx = mockContext();
      const token = signupLink();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'invitee@example.com',
        username: 'done',
        password: 'hashed',
        status: 4,
        accountStatus: 'active',
      });

      const result = await userInviteResolver.Query.verifyInviteSignupToken(null, { token }, ctx);

      expect(result).toBeNull();
    });

    it('returns null when invite was not approved', async () => {
      const ctx = mockContext();
      const token = signupLink();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'invitee@example.com',
        username: 'invitee@example.com',
        password: null,
        status: 1,
        accountStatus: 'active',
      });

      const result = await userInviteResolver.Query.verifyInviteSignupToken(null, { token }, ctx);

      expect(result).toBeNull();
    });

    it('refuses a link without an invite id (#704)', async () => {
      const ctx = mockContext();

      await expect(
        userInviteResolver.Query.verifyInviteSignupToken(null, { token: legacyLink() }, ctx)
      ).rejects.toThrow(/Invalid invite signup token/);
      expect(ctx.prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('requestUserAccess', () => {
    it('creates a requested invite (status 1) without password', async () => {
      const ctx = mockContext({ user: null });
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.user.create as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'new@example.com',
        username: 'new@example.com',
        status: 1,
        accountStatus: 'active',
        password: null,
      });

      const result = await userInviteResolver.Mutation.requestUserAccess(
        null,
        { requestUserAccessInput: { email: 'new@example.com' } },
        ctx
      );

      expect(ctx.prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'new@example.com',
            status: 1,
            password: null,
          }),
        })
      );
      expect(result._id).toBe(userId);
    });

    it('re-opens a declined invite to status 1', async () => {
      const ctx = mockContext({ user: null });
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'declined@example.com',
        username: 'declined@example.com',
        status: 2,
        accountStatus: 'active',
        password: null,
      });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'declined@example.com',
        username: 'declined@example.com',
        status: 1,
        accountStatus: 'active',
        password: null,
      });

      await userInviteResolver.Mutation.requestUserAccess(
        null,
        { requestUserAccessInput: { email: 'declined@example.com' } },
        ctx
      );

      expect(ctx.prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: userId },
          data: { status: 1 },
        })
      );
    });
  });

  describe('access request after an unused invite (#691)', () => {
    const invitee = 'invited@example.com';
    const lapsed = new Date(Date.now() - 60_000);
    const open = new Date(Date.now() + 60 * 60_000);

    function setUp(
      invites: Array<{ id: string; expiresAt: Date | null }>,
      account: Record<string, unknown> = {}
    ): GraphQLContext {
      const ctx = mockContext({ user: null });
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: userId,
        email: invitee,
        username: invitee,
        status: 4,
        accountStatus: 'active',
        password: null,
        ...account,
      });
      (ctx.prisma.userInvite.findMany as jest.Mock).mockResolvedValue(invites);
      (ctx.prisma.userInvite.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      return ctx;
    }

    const request = (ctx: GraphQLContext) =>
      userInviteResolver.Mutation.requestUserAccess(
        null,
        { requestUserAccessInput: { email: invitee } },
        ctx
      );

    it('points the person at an invite that is still open', async () => {
      const ctx = setUp([{ id: 'inv-open', expiresAt: open }]);

      await expect(request(ctx)).rejects.toThrow(
        'An invite was already sent to this email. Check your inbox for the signup link.'
      );
      expect(ctx.prisma.userInvite.updateMany).not.toHaveBeenCalled();
      expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(sendGridEmail).not.toHaveBeenCalled();
    });

    it('puts the account back in the admin queue once its invite has lapsed', async () => {
      const ctx = setUp([{ id: 'inv-1', expiresAt: lapsed }]);

      const result = await request(ctx);

      expect(ctx.prisma.userInvite.findMany).toHaveBeenCalledWith({
        where: { email: invitee, status: 'pending' },
        select: { id: true, expiresAt: true },
      });
      expect(ctx.prisma.userInvite.updateMany).toHaveBeenCalledWith({
        where: { id: 'inv-1', status: 'pending', expiresAt: lapsed },
        data: { status: 'expired' },
      });
      expect(ctx.prisma.user.updateMany).toHaveBeenCalledWith({
        where: {
          id: userId,
          status: 4,
          OR: [{ password: null }, { password: { isSet: false } }],
        },
        data: { status: 1 },
      });
      expect(sendGridEmail).toHaveBeenCalledWith(
        expect.objectContaining({ to: invitee, templateId: 'tpl-confirm' })
      );
      expect(result._id).toBe(userId);
    });

    it('closes every lapsed invite, member and admin alike', async () => {
      const ctx = setUp([
        { id: 'inv-member', expiresAt: lapsed },
        { id: 'inv-admin', expiresAt: new Date(Date.now() - 86_400_000) },
      ]);

      await request(ctx);

      expect(ctx.prisma.userInvite.updateMany).toHaveBeenCalledTimes(2);
      expect(ctx.prisma.user.updateMany).toHaveBeenCalledTimes(1);
    });

    it('re-queues an approval made before approvals were recorded', async () => {
      const ctx = setUp([]);

      await request(ctx);

      expect(ctx.prisma.userInvite.updateMany).not.toHaveBeenCalled();
      expect(ctx.prisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 1 } })
      );
    });

    it('stops when a member renews the invite at the same moment', async () => {
      const ctx = setUp([{ id: 'inv-1', expiresAt: lapsed }]);
      (ctx.prisma.userInvite.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      (ctx.prisma.userInvite.findUnique as jest.Mock).mockResolvedValue({ status: 'pending' });

      await expect(request(ctx)).rejects.toThrow('An invite was already sent to this email');
      expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(sendGridEmail).not.toHaveBeenCalled();
    });

    it('lets two requests at once both go through', async () => {
      // The other request closed the invite and moved the account first.
      const ctx = setUp([{ id: 'inv-1', expiresAt: lapsed }]);
      (ctx.prisma.userInvite.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      (ctx.prisma.userInvite.findUnique as jest.Mock).mockResolvedValue({ status: 'expired' });
      (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({ status: 1, password: null });

      const result = await request(ctx);

      expect(result._id).toBe(userId);
      expect(sendGridEmail).toHaveBeenCalledTimes(1);
    });

    it('stops when the person finishes signup at the same moment', async () => {
      const ctx = setUp([{ id: 'inv-1', expiresAt: lapsed }]);
      (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({ status: 4, password: 'hash' });

      await expect(request(ctx)).rejects.toThrow('Email already exists');
      expect(sendGridEmail).not.toHaveBeenCalled();
    });

    it('refuses a finished account whatever its moderation status', async () => {
      for (const accountStatus of ['active', 'suspended', 'disabled']) {
        const ctx = setUp([], { password: 'hash', accountStatus });

        await expect(request(ctx)).rejects.toThrow('Email already exists');
        expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
      }
      expect(sendGridEmail).not.toHaveBeenCalled();
    });

    it('leaves a pending request alone when it is sent again', async () => {
      const ctx = setUp([], { status: 1 });

      const result = await request(ctx);

      expect(ctx.prisma.user.create).not.toHaveBeenCalled();
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
      expect(ctx.prisma.userInvite.findMany).not.toHaveBeenCalled();
      expect(sendGridEmail).toHaveBeenCalledTimes(1);
      expect(result._id).toBe(userId);
    });
  });

  describe('sendUserInviteApproval', () => {
    it('sets status 4 on approve', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'invitee@example.com',
        username: 'invitee@example.com',
        password: null,
        status: 1,
      });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({});

      const result = await userInviteResolver.Mutation.sendUserInviteApproval(
        null,
        { userId, inviteStatus: '4' },
        ctx
      );

      // Selecting only id keeps Prisma from reading back legacy accounts with no createdAt.
      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: userId },
        data: { status: 4 },
        select: { id: true },
      });
      expect(result.code).toBe('SUCCESS');
      expect(result.inviteToken).toBeDefined();
      // Logged under the approving admin (#616).
      expect(ctx.prisma.staffAction.create).toHaveBeenCalledWith({
        data: { actorId: userId, action: 'invite_approved', targetId: userId, detail: null },
        select: { id: true },
      });
    });

    it('records the approval and binds its link to it (#691)', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'Invitee@Example.com',
        username: 'invitee',
        password: null,
        status: 1,
      });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({});
      const before = Date.now();

      const result = await userInviteResolver.Mutation.sendUserInviteApproval(
        null,
        { userId, inviteStatus: 'approved' },
        ctx
      );

      const { data } = (ctx.prisma.userInvite.create as jest.Mock).mock.calls[0][0];
      expect(data).toEqual({
        email: 'invitee@example.com',
        status: 'pending',
        expiresAt: expect.any(Date),
      });
      const lifetime = data.expiresAt.getTime() - before;
      expect(lifetime).toBeGreaterThanOrEqual(auth.ADMIN_INVITE_TTL_SECONDS * 1000 - 1000);
      expect(lifetime).toBeLessThanOrEqual(auth.ADMIN_INVITE_TTL_SECONDS * 1000 + 1000);

      // Same claim as a member link: the record decides whether it still works.
      const payload = auth.verifyInviteSignupToken(result.inviteToken as string);
      expect(payload).toEqual(
        expect.objectContaining({
          userId,
          inviteId: '507f1f77bcf86cd799439033',
          email: 'invitee@example.com',
        })
      );
    });

    it('sets status 2 on decline without disabling the account', async () => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        email: 'invitee@example.com',
        username: 'invitee@example.com',
        password: null,
        status: 1,
      });
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({});

      const result = await userInviteResolver.Mutation.sendUserInviteApproval(
        null,
        { userId, inviteStatus: '2' },
        ctx
      );

      // Selecting only id keeps Prisma from reading back legacy accounts with no createdAt.
      expect(ctx.prisma.user.update).toHaveBeenCalledWith({
        where: { id: userId },
        data: { status: 2 },
        select: { id: true },
      });
      expect(result.message).toMatch(/declined/);
    });

    describe('reset', () => {
      const approvedLink = {
        email: 'invitee@example.com',
        status: 'pending',
        OR: [{ invitedById: null }, { invitedById: { isSet: false } }],
      };

      function resetContext(status: number, password: string | null = null) {
        const ctx = mockContext();
        (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
          id: userId,
          email: 'Invitee@example.com',
          username: 'invitee',
          password,
          status,
        });
        return ctx;
      }

      it('puts a declined request back to pending', async () => {
        const ctx = resetContext(2);
        (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

        const result = await userInviteResolver.Mutation.sendUserInviteApproval(
          null,
          { userId, inviteStatus: '1' },
          ctx
        );

        expect(ctx.prisma.user.updateMany).toHaveBeenCalledWith({
          where: {
            id: userId,
            status: { in: [2, 4] },
            OR: [{ password: null }, { password: { isSet: false } }],
          },
          data: { status: 1 },
        });
        expect(result).toEqual({
          code: 'SUCCESS',
          message: 'User invite reset for Invitee@example.com.',
        });
        expect(sendGridEmail).not.toHaveBeenCalled();
        // Logged under the admin who reset it (#616).
        expect(ctx.prisma.staffAction.create).toHaveBeenCalledWith({
          data: { actorId: userId, action: 'invite_reset', targetId: userId, detail: null },
          select: { id: true },
        });
      });

      it('closes the signup link of an accepted request it resets', async () => {
        const ctx = resetContext(4);
        (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

        await userInviteResolver.Mutation.sendUserInviteApproval(
          null,
          { userId, inviteStatus: 'reset' },
          ctx
        );

        // Only the admin approval's link; invites members sent stay as they are.
        expect(ctx.prisma.userInvite.updateMany).toHaveBeenCalledWith({
          where: approvedLink,
          data: { status: 'expired' },
        });
      });

      it('leaves a pending request and its links alone', async () => {
        const ctx = resetContext(1);
        (ctx.prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

        const result = await userInviteResolver.Mutation.sendUserInviteApproval(
          null,
          { userId, inviteStatus: 'pending' },
          ctx
        );

        expect(result.code).toBe('SUCCESS');
        expect(ctx.prisma.userInvite.updateMany).not.toHaveBeenCalled();
        // Nothing changed, so nothing is logged.
        expect(ctx.prisma.staffAction.create).not.toHaveBeenCalled();
      });

      it('refuses an account that already finished signup', async () => {
        const ctx = resetContext(4, '$2a$hash');

        await expect(
          userInviteResolver.Mutation.sendUserInviteApproval(
            null,
            { userId, inviteStatus: '1' },
            ctx
          )
        ).rejects.toThrow('User has already completed signup');
        expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
      });

      it('rejects a status it does not know instead of reporting success', async () => {
        const ctx = resetContext(1);

        await expect(
          userInviteResolver.Mutation.sendUserInviteApproval(
            null,
            { userId, inviteStatus: '7' },
            ctx
          )
        ).rejects.toThrow('Invalid invite status');
        expect(ctx.prisma.user.updateMany).not.toHaveBeenCalled();
        expect(ctx.prisma.user.update).not.toHaveBeenCalled();
      });
    });
  });

  describe('getUserInvites', () => {
    const memberId = '507f1f77bcf86cd799439012';
    const created = new Date('2026-11-10T09:00:00.000Z');
    const expiresAt = new Date('2026-11-17T09:00:00.000Z');

    async function expectCode(promise: Promise<unknown>, code: string) {
      await expect(promise).rejects.toMatchObject({ extensions: { code } });
    }

    it('requires a signed-in member', async () => {
      const ctx = mockContext({ user: undefined });
      await expectCode(
        userInviteResolver.Query.getUserInvites(null, { userId: memberId }, ctx),
        'UNAUTHENTICATED'
      );
    });

    it('lets a member see only their own invites', async () => {
      const ctx = mockContext({ user: { _id: memberId, admin: false } as GraphQLContext['user'] });
      await expectCode(userInviteResolver.Query.getUserInvites(null, { userId }, ctx), 'FORBIDDEN');
      expect(ctx.prisma.userInvite.findMany).not.toHaveBeenCalled();
    });

    it('lists the member’s invites, newest first', async () => {
      const ctx = mockContext({ user: { _id: memberId, admin: false } as GraphQLContext['user'] });
      (ctx.prisma.userInvite.findMany as jest.Mock).mockResolvedValue([
        { id: 'inv-1', email: 'friend@example.org', status: 'pending', created, expiresAt },
        { id: 'inv-2', email: 'old@example.org', status: 'expired', created, expiresAt: null },
      ]);

      const result = await userInviteResolver.Query.getUserInvites(null, { userId: memberId }, ctx);

      expect(ctx.prisma.userInvite.findMany).toHaveBeenCalledWith({
        where: { invitedById: memberId },
        orderBy: { created: 'desc' },
        take: 200,
        select: { id: true, email: true, status: true, created: true, expiresAt: true },
      });
      expect(result).toEqual([
        {
          _id: 'inv-1',
          email: 'friend@example.org',
          status: 'pending',
          created,
          joined: created,
          expiresAt,
        },
        {
          _id: 'inv-2',
          email: 'old@example.org',
          status: 'expired',
          created,
          joined: created,
          expiresAt: undefined,
        },
      ]);
    });

    it('lets an admin look up anyone and filter by status', async () => {
      const ctx = mockContext();
      await userInviteResolver.Query.getUserInvites(
        null,
        { userId: memberId, status: 'Accepted' },
        ctx
      );
      expect(ctx.prisma.userInvite.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { invitedById: memberId, status: 'accepted' } })
      );
    });

    it('rejects a bad user id or status before querying', async () => {
      const ctx = mockContext();
      await expectCode(
        userInviteResolver.Query.getUserInvites(null, { userId: 'nope' }, ctx),
        'BAD_USER_INPUT'
      );
      await expectCode(
        userInviteResolver.Query.getUserInvites(null, { userId, status: 'whatever' }, ctx),
        'BAD_USER_INPUT'
      );
      expect(ctx.prisma.userInvite.findMany).not.toHaveBeenCalled();
    });
  });

  describe('member invite links (#672)', () => {
    const inviteId = '507f1f77bcf86cd799439022';
    const invitee = 'friend@example.com';
    const HOUR_MS = 60 * 60 * 1000;

    const memberToken = (email = invitee) =>
      auth.generateInviteSignupToken(userId, auth.MEMBER_INVITE_TTL_SECONDS, { inviteId, email });

    /**
     * An approved, unfinished account and its member invite, open for another hour.
     * `invite` overrides the invite's fields, or is null when the row is gone.
     */
    const setUp = (invite: Readonly<Record<string, unknown>> | null = {}) => {
      const ctx = mockContext();
      (ctx.prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: userId,
        email: invitee,
        username: invitee,
        password: null,
        status: 4,
        accountStatus: 'active',
      });
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      (ctx.prisma.user.update as jest.Mock).mockResolvedValue({
        id: userId,
        username: 'newmember',
        accountStatus: 'active',
      });
      (ctx.prisma.userInvite.findUnique as jest.Mock).mockResolvedValue(
        invite && {
          email: invitee,
          status: 'pending',
          expiresAt: new Date(Date.now() + HOUR_MS),
          ...invite,
        }
      );
      (ctx.prisma.userInvite.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      return ctx;
    };

    const complete = (ctx: GraphQLContext, token = memberToken()) =>
      userInviteResolver.Mutation.completeSignup(
        null,
        {
          token,
          username: 'newmember',
          password: 'Password1',
          acceptedTermsVersion: CURRENT_TERMS_VERSION,
        },
        ctx
      );

    const verify = (ctx: GraphQLContext, token = memberToken()) =>
      userInviteResolver.Query.verifyInviteSignupToken(null, { token }, ctx);

    const unusable = [
      ['used', { status: 'accepted' }],
      ['expired', { expiresAt: new Date(Date.now() - HOUR_MS) }],
      ['sent to another address', { email: 'someone.else@example.com' }],
      ['missing', null],
    ] as const;

    it('claims the invite once, then activates the account', async () => {
      const ctx = setUp();

      await expect(complete(ctx)).resolves.toMatchObject({ _id: userId });

      expect(ctx.prisma.userInvite.updateMany).toHaveBeenCalledWith({
        where: { id: inviteId, status: 'pending', expiresAt: { gt: expect.any(Date) } },
        // The account that finished signup is recorded on the invite (#944).
        data: { status: 'accepted', acceptedById: userId },
      });
      expect(ctx.prisma.user.update).toHaveBeenCalledTimes(1);
    });

    it('lets only one of two simultaneous requests through', async () => {
      const ctx = setUp();
      (ctx.prisma.userInvite.updateMany as jest.Mock)
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });

      const results = await Promise.allSettled([complete(ctx), complete(ctx)]);

      expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(results.find((r) => r.status === 'rejected')).toMatchObject({
        reason: expect.objectContaining({
          message: 'This invite link has expired or has already been used',
        }),
      });
      expect(ctx.prisma.user.update).toHaveBeenCalledTimes(1);
    });

    it.each(unusable)('refuses a link whose invite is %s', async (_label, invite) => {
      const ctx = setUp(invite);

      await expect(complete(ctx)).rejects.toThrow(
        'This invite link has expired or has already been used'
      );
      expect(ctx.prisma.userInvite.updateMany).not.toHaveBeenCalled();
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses a link whose token names another address', async () => {
      const ctx = setUp();

      await expect(complete(ctx, memberToken('someone.else@example.com'))).rejects.toThrow(
        'This invite link has expired or has already been used'
      );
      expect(ctx.prisma.user.update).not.toHaveBeenCalled();
    });

    it('checks the username before claiming the invite', async () => {
      const ctx = setUp();
      (ctx.prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'someone' });

      await expect(complete(ctx)).rejects.toThrow('Username already exists!');
      expect(ctx.prisma.userInvite.updateMany).not.toHaveBeenCalled();
    });

    it('puts the invite back to pending when the final update hits a duplicate', async () => {
      const ctx = setUp();
      (ctx.prisma.user.update as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('duplicate', {
          code: 'P2002',
          clientVersion: 'test',
        })
      );

      await expect(complete(ctx)).rejects.toThrow(/Username already exists/);
      expect(ctx.prisma.userInvite.updateMany).toHaveBeenLastCalledWith({
        where: { id: inviteId, status: 'accepted', acceptedById: userId },
        data: { status: 'pending', acceptedById: null },
      });
    });

    it('shows a usable link on the signup page', async () => {
      await expect(verify(setUp())).resolves.toEqual({
        _id: userId,
        email: invitee,
        username: invitee,
      });
    });

    it.each(unusable)(
      'shows a link whose invite is %s as invalid straight away',
      async (_label, invite) => {
        await expect(verify(setUp(invite))).resolves.toBeNull();
      }
    );

    it('shows a link whose token names another address as invalid', async () => {
      await expect(verify(setUp(), memberToken('someone.else@example.com'))).resolves.toBeNull();
    });
  });
});
