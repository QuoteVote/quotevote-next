process.env.JWT_SECRET = 'test_secret';
process.env.NODE_ENV = 'test';

import { Request, Response } from 'express';
import * as jwt from 'jsonwebtoken';
import * as bcrypt from 'bcryptjs';
import * as auth from '~/data/utils/authentication';
import { prisma } from '~/lib/prisma';
import { CURRENT_TERMS_VERSION } from '~/data/utils/termsPolicy';

// Mock dependencies
jest.mock('jsonwebtoken');
jest.mock('bcryptjs');
jest.mock('~/data/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

// Mock Prisma client
jest.mock('~/lib/prisma', () => ({
  prisma: {
    user: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
    },
  },
}));

describe('Authentication Utils', () => {
  let req: Partial<Request>;
  let res: Partial<Response>;
  let json: jest.Mock;
  let status: jest.Mock;
  let send: jest.Mock;

  beforeEach(() => {
    jest.resetAllMocks();
    json = jest.fn().mockReturnThis();
    send = jest.fn().mockReturnThis();
    status = jest.fn().mockReturnThis();
    req = { body: {} };
    res = { status, json, send };

    // Mock ASYNC bcrypt methods
    (bcrypt.genSalt as jest.Mock).mockResolvedValue('salt');
    (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    (jwt.sign as jest.Mock).mockReturnValue('token');
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  describe('register', () => {
    const validRegistration = {
      name: 'Test',
      email: 'test@example.com',
      username: 'testuser',
      password: 'password123',
    };

    it.each([
      ['with the current Terms version', { acceptedTermsVersion: CURRENT_TERMS_VERSION }],
      ['without a Terms version', {}],
      ['with a stale Terms version', { acceptedTermsVersion: 'stale' }],
      ['when asking for an active account', { status: 'active' }],
    ])('refuses direct registration %s and creates nothing', (_label, extra) => {
      req.body = { ...validRegistration, ...extra };

      auth.register(req as Request, res as Response);

      expect(status).toHaveBeenCalledWith(403);
      expect(json).toHaveBeenCalledWith({
        error_message: expect.stringMatching(/invitation-only/),
      });
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('invite signup tokens', () => {
    it('generates and verifies invite signup tokens', () => {
      const realJwt = jest.requireActual('jsonwebtoken') as typeof jwt;
      (jwt.sign as jest.Mock).mockImplementation((payload, secret, opts) =>
        realJwt.sign(payload, secret as string, opts as jwt.SignOptions)
      );
      (jwt.verify as jest.Mock).mockImplementation((token, secret) =>
        realJwt.verify(token as string, secret as string)
      );

      const token = auth.generateInviteSignupToken(
        '507f1f77bcf86cd799439011',
        auth.ADMIN_INVITE_TTL_SECONDS,
        { inviteId: '507f1f77bcf86cd799439022', email: 'invitee@example.com' }
      );
      const payload = auth.verifyInviteSignupToken(token);
      expect(payload.userId).toBe('507f1f77bcf86cd799439011');
      expect(payload.type).toBe('invite_signup');
      expect(payload.inviteId).toBe('507f1f77bcf86cd799439022');
    });

    it('rejects invite tokens in verifyToken (general session)', async () => {
      const realJwt = jest.requireActual('jsonwebtoken') as typeof jwt;
      (jwt.sign as jest.Mock).mockImplementation((payload, secret, opts) =>
        realJwt.sign(payload, secret as string, opts as jwt.SignOptions)
      );
      (jwt.verify as jest.Mock).mockImplementation((token, secret) =>
        realJwt.verify(token as string, secret as string)
      );

      const inviteToken = auth.generateInviteSignupToken(
        '507f1f77bcf86cd799439011',
        auth.ADMIN_INVITE_TTL_SECONDS,
        { inviteId: '507f1f77bcf86cd799439022', email: 'invitee@example.com' }
      );
      await expect(auth.verifyToken(inviteToken)).rejects.toThrow(
        /cannot be used in this endpoint/
      );
    });

    describe('member invite tokens (#672)', () => {
      const realJwt = jest.requireActual('jsonwebtoken') as typeof jwt;
      const userId = '507f1f77bcf86cd799439011';
      const invite = { inviteId: '507f1f77bcf86cd799439022', email: 'friend@example.com' };

      beforeEach(() => {
        (jwt.sign as jest.Mock).mockImplementation((payload, secret, opts) =>
          realJwt.sign(payload, secret as string, opts as jwt.SignOptions)
        );
        (jwt.verify as jest.Mock).mockImplementation((token, secret) =>
          realJwt.verify(token as string, secret as string)
        );
      });

      it('carries the invite and its recipient, and lasts 7 days', () => {
        const token = auth.generateInviteSignupToken(
          userId,
          auth.MEMBER_INVITE_TTL_SECONDS,
          invite
        );
        const payload = auth.verifyInviteSignupToken(token);

        expect(payload).toMatchObject({
          userId,
          ...invite,
          type: 'invite_signup',
          purpose: 'completeSignup',
        });
        expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(7 * 24 * 60 * 60);
      });

      it('is refused as a session', async () => {
        const token = auth.generateInviteSignupToken(
          userId,
          auth.MEMBER_INVITE_TTL_SECONDS,
          invite
        );
        await expect(auth.verifyToken(token)).rejects.toThrow(/cannot be used in this endpoint/);
      });

      it('refuses a token with only one of the invite claims', () => {
        const base = { userId, type: 'invite_signup', purpose: 'completeSignup' };
        const noEmail = realJwt.sign({ ...base, inviteId: invite.inviteId }, 'test_secret');
        const noInvite = realJwt.sign({ ...base, email: invite.email }, 'test_secret');

        expect(() => auth.verifyInviteSignupToken(noEmail)).toThrow('Invalid invite signup token');
        expect(() => auth.verifyInviteSignupToken(noInvite)).toThrow('Invalid invite signup token');
      });

      it('refuses a token with neither invite claim, as approvals were sent before #704', () => {
        const base = { userId, type: 'invite_signup', purpose: 'completeSignup' };
        const legacy = realJwt.sign(base, 'test_secret');
        const bound = realJwt.sign({ ...base, ...invite }, 'test_secret');

        expect(() => auth.verifyInviteSignupToken(legacy)).toThrow('Invalid invite signup token');
        // The same token with the claims is accepted, so only the missing invite refuses it.
        expect(auth.verifyInviteSignupToken(bound)).toMatchObject(invite);
      });
    });
  });

  describe('generateHashPassword', () => {
    it('should call bcrypt hash async', async () => {
      const result = await auth.generateHashPassword('password');
      expect(bcrypt.genSalt).toHaveBeenCalled();
      expect(bcrypt.hash).toHaveBeenCalled();
      expect(result).toBe('hashed');
    });
  });

  describe('login', () => {
    it('should return 400 if username missing', async () => {
      await auth.login(req as Request, res as Response);
      expect(status).toHaveBeenCalledWith(400);
    });

    it('should return 400 if password missing', async () => {
      const req = { body: { username: 'testuser' } } as Request;
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response;
      await auth.login(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'Password is required.' });
    });

    it('should login successfully with valid credentials', async () => {
      const mockUser = {
        id: 'mockId',
        username: 'testuser',
        name: 'Test User',
        email: 'test@example.com',
        password: 'hashed',
        isAdmin: false,
        accountStatus: 'active',
        avatar: { topType: 'ShortHairShortFlat', hairColor: 'Brown' },
        bio: 'Hello',
      };
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(mockUser);
      req.body = { username: 'testuser', password: 'password123' };

      await auth.login(req as Request, res as Response);

      expect(bcrypt.compare).toHaveBeenCalledWith('password123', 'hashed');
      expect(jwt.sign).toHaveBeenCalled();
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          accessToken: 'token',
          refreshToken: 'token',
          user: expect.objectContaining({
            username: 'testuser',
            avatar: { topType: 'ShortHairShortFlat', hairColor: 'Brown' },
            bio: 'Hello',
          }),
        })
      );
    });
  });

  describe('login staff roles (#616)', () => {
    it('sends the role flags with the user, but keeps them out of the token', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: 'mockId',
        username: 'mod',
        name: 'Mod',
        email: 'mod@example.com',
        password: 'hashed',
        isAdmin: false,
        isModerator: true,
        isInviteApprover: false,
        accountStatus: 'active',
      });
      req.body = { username: 'mod', password: 'password123' };

      await auth.login(req as Request, res as Response);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          user: expect.objectContaining({
            admin: false,
            isModerator: true,
            isInviteApprover: false,
          }),
        })
      );
      const payload = (jwt.sign as jest.Mock).mock.calls[0][0];
      expect(payload).not.toHaveProperty('isModerator');
      expect(payload).not.toHaveProperty('isInviteApprover');
    });
  });

  describe('authenticate', () => {
    it('should return 400 if username missing', async () => {
      const req = { body: { password: 'pwd' } } as Request;
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response;
      await auth.authenticate(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ message: 'Username is required.' });
    });

    it('leaves what was typed in the login field out of the log (#854)', async () => {
      const { logger } = jest.requireMock('~/data/utils/logger') as {
        logger: Record<string, jest.Mock>;
      };
      req.body = { username: 'member.private@example.com', password: 'pwd' };
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      await auth.authenticate(req as Request, res as Response);
      const logged = JSON.stringify(Object.values(logger).flatMap((fn) => fn.mock.calls));
      expect(logged).not.toContain('member.private@example.com');
    });

    it('should return 400 if fields missing', async () => {
      req.body = { username: 'test' };
      await auth.authenticate(req as Request, res as Response);
      expect(status).toHaveBeenCalledWith(400);
    });

    it('should authenticate successfully', async () => {
      const mockUser = {
        id: 'mockId',
        username: 'testu',
        email: 'test@t.com',
        password: 'hashed',
        isAdmin: false,
      };
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(mockUser);
      req.body = { username: 'testu', password: 'password' };
      await auth.authenticate(req as Request, res as Response);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          accessToken: 'token',
          refreshToken: 'token',
        })
      );
    });
  });

  describe('sign-in lookup matches legacy (capitals and spaces)', () => {
    const account = {
      id: 'mockId',
      username: 'louis',
      email: 'louis@example.com',
      password: 'hashed',
      isAdmin: false,
      accountStatus: 'active',
    };
    const findFirst = () => prisma.user.findFirst as jest.Mock;
    const lookedUp = () => findFirst().mock.calls.map((call) => call[0].where);

    beforeEach(() => {
      findFirst().mockReset();
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
    });

    it('signs in with a capitalised username and a trailing space, as legacy does', async () => {
      findFirst().mockResolvedValueOnce(null).mockResolvedValueOnce(account);
      req.body = { username: 'Louis ', password: 'password123' };

      await auth.login(req as Request, res as Response);

      expect(lookedUp()).toEqual([{ username: 'Louis' }, { username: 'louis' }]);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'token' }));
    });

    it('signs in with an email typed with capitals', async () => {
      findFirst().mockResolvedValueOnce(null).mockResolvedValueOnce(account);
      req.body = { username: ' Louis@Example.com', password: 'password123' };

      await auth.login(req as Request, res as Response);

      expect(lookedUp()).toEqual([{ email: 'Louis@Example.com' }, { email: 'louis@example.com' }]);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'token' }));
    });

    it('keeps an exact match first, so a username saved with capitals still signs in', async () => {
      findFirst().mockResolvedValueOnce({ ...account, username: 'Louis' });
      req.body = { username: 'Louis', password: 'password123' };

      await auth.login(req as Request, res as Response);

      expect(lookedUp()).toEqual([{ username: 'Louis' }]);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'token' }));
    });

    it('looks up once when the input is already lowercase', async () => {
      findFirst().mockResolvedValueOnce(null);
      req.body = { username: 'nobody', password: 'password123' };

      await auth.login(req as Request, res as Response);

      expect(lookedUp()).toEqual([{ username: 'nobody' }]);
      expect(status).toHaveBeenCalledWith(401);
    });

    it('refuses a username that is not text, or only spaces, without a lookup', async () => {
      for (const username of [{ $ne: null }, '   ']) {
        req.body = { username, password: 'password123' };
        await auth.login(req as Request, res as Response);
      }

      expect(findFirst()).not.toHaveBeenCalled();
      expect(status).toHaveBeenCalledWith(401);
    });
  });

  describe('addCreatorToUser extra behavior', () => {
    it('should return 401 if user not found', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      await auth.login(
        { body: { username: 'missing', password: 'p' } } as Request,
        res as Response
      );
      expect(status).toHaveBeenCalledWith(401);
    });

    it('should return 403 with the closed message if account is disabled', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        accountStatus: 'disabled',
        password: 'hash',
      });
      await auth.login({ body: { username: 'bot', password: 'p' } } as Request, res as Response);
      expect(status).toHaveBeenCalledWith(403);
      expect(json).toHaveBeenCalledWith({
        message: 'This account is closed. If you think this is a mistake, email admin@quote.vote.',
        accountDisabled: true,
      });
    });

    it('should not say a disabled account is closed when the password is wrong', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        accountStatus: 'disabled',
        password: 'hash',
      });
      await auth.login({ body: { username: 'bot', password: 'p' } } as Request, res as Response);
      expect(status).toHaveBeenCalledWith(401);
      expect(json).not.toHaveBeenCalledWith(expect.objectContaining({ accountDisabled: true }));
    });

    it('should return 403 if account is pending deletion and the password matches', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: '123',
        accountStatus: 'deletion_in_progress',
        password: 'hash',
      });
      await auth.login({ body: { username: 'bot', password: 'p' } } as Request, res as Response);
      expect(status).toHaveBeenCalledWith(403);
      expect(json).toHaveBeenCalledWith({
        message: 'This account is not available for sign-in.',
        accountDisabled: true,
      });
    });

    it('should return 403 if account is suspended and the password matches', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: '123',
        accountStatus: 'suspended',
        password: 'hash',
      });
      await auth.login({ body: { username: 'bot', password: 'p' } } as Request, res as Response);
      expect(status).toHaveBeenCalledWith(403);
      expect(json).toHaveBeenCalledWith({
        message: 'This account is not available for sign-in.',
        accountDisabled: true,
      });
    });

    it.each(['disabled', 'suspended', 'pending', 'deletion_in_progress'])(
      'should return 401, and nothing about the account, when the password is wrong for %s',
      async (accountStatus) => {
        (bcrypt.compare as jest.Mock).mockResolvedValue(false);
        (prisma.user.findFirst as jest.Mock).mockResolvedValue({
          id: '123',
          accountStatus,
          password: 'hash',
        });
        await auth.login(
          { body: { username: 'bot', password: 'wrong' } } as Request,
          res as Response
        );
        expect(status).toHaveBeenCalledWith(401);
        expect(json).toHaveBeenCalledWith({ message: 'Invalid username or password.' });
        expect(json).not.toHaveBeenCalledWith(expect.objectContaining({ accountDisabled: true }));
      }
    );

    it('should let a legacy account with no accountStatus sign in', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: '123',
        username: 'legacy',
        email: 'legacy@example.com',
        password: 'hash',
      });
      await auth.login({ body: { username: 'legacy', password: 'p' } } as Request, res as Response);
      expect(status).not.toHaveBeenCalledWith(403);
      expect(json).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'token' }));
    });

    it('should return 401 for password mismatch', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: '123',
        accountStatus: 'active',
        password: 'hashed',
      });
      await auth.login(
        { body: { username: 'user', password: 'wrong' } } as Request,
        res as Response
      );
      expect(status).toHaveBeenCalledWith(401);
    });

    it('should return token only if tokenOnly is true', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: '123',
        username: 'u',
        email: 'e',
        isAdmin: false,
        password: 'hashed',
      });
      // Using type assertion to access exported but not normally used params if needed
      const result = await (
        auth as unknown as {
          addCreatorToUser: (
            params: { username: string; password?: string; requirePassword?: boolean },
            res: Response,
            auth: boolean,
            exp: number,
            only: boolean
          ) => Promise<string>;
        }
      ).addCreatorToUser(
        { username: 'u', password: 'p', requirePassword: true },
        res as Response,
        false,
        900,
        true
      );
      expect(result).toBe('token');
    });
  });

  describe('generateRefreshToken', () => {
    it('should generate a refresh token', () => {
      const payload = { userId: '123', username: 'test', email: 'test@test.com' };
      const token = auth.generateRefreshToken(payload, 'stored-hash');
      expect(jwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: '123',
          type: 'refresh',
          pwd: auth.passwordFingerprint('stored-hash'),
        }),
        expect.any(String),
        expect.objectContaining({ expiresIn: '7d' })
      );
      expect(token).toBe('token');
    });
  });

  describe('refresh', () => {
    it('should return 400 if refreshToken missing', async () => {
      await auth.refresh(req as Request, res as Response);
      expect(status).toHaveBeenCalledWith(400);
    });
  });

  describe('JWT_SECRET validation', () => {
    // Module top-level env checks are not reliably re-evaluated under Jest's
    // module cache + path aliases; covered by production deploy config instead.
    it.skip('should throw error if JWT_SECRET missing in production', () => {
      /* intentionally skipped — see comment above */
    });

    it.skip('should log warning if JWT_SECRET missing in development', () => {
      /* intentionally skipped — see comment above */
    });
  });

  describe('refresh (continued)', () => {
    it('should refresh token successfully', async () => {
      req.body = { refreshToken: 'valid_refresh' };
      (jwt.verify as jest.Mock).mockReturnValue({
        userId: '123',
        type: 'refresh',
        pwd: auth.passwordFingerprint('stored-hash'),
      });

      const mockUser = {
        id: '123',
        username: 'test',
        email: 'test@test.com',
        isAdmin: false,
        accountStatus: 'active',
        password: 'stored-hash',
      };
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);

      await auth.refresh(req as Request, res as Response);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          accessToken: 'token',
          refreshToken: 'valid_refresh',
        })
      );
    });

    it('refuses a refresh token issued before the password changed (#748)', async () => {
      req.body = { refreshToken: 'old_refresh' };
      (jwt.verify as jest.Mock).mockReturnValue({
        userId: '123',
        type: 'refresh',
        pwd: auth.passwordFingerprint('old-hash'),
      });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: '123',
        username: 'test',
        email: 'test@test.com',
        isAdmin: false,
        accountStatus: 'active',
        password: 'new-hash',
      });

      await auth.refresh(req as Request, res as Response);

      expect(status).toHaveBeenCalledWith(401);
      expect(res.json).not.toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'token' }));
    });

    it('refuses a refresh token without a password fingerprint (#748)', async () => {
      req.body = { refreshToken: 'older_refresh' };
      (jwt.verify as jest.Mock).mockReturnValue({ userId: '123', type: 'refresh' });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: '123',
        username: 'test',
        email: 'test@test.com',
        isAdmin: false,
        accountStatus: 'active',
        password: 'stored-hash',
      });

      await auth.refresh(req as Request, res as Response);

      expect(status).toHaveBeenCalledWith(401);
    });

    it('refuses a refresh token for an account pending deletion (#818)', async () => {
      req.body = { refreshToken: 'valid_refresh' };
      (jwt.verify as jest.Mock).mockReturnValue({
        userId: '123',
        type: 'refresh',
        pwd: auth.passwordFingerprint('stored-hash'),
      });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: '123',
        username: 'test',
        email: 'test@test.com',
        isAdmin: false,
        accountStatus: 'deletion_in_progress',
        password: 'stored-hash',
      });

      await auth.refresh(req as Request, res as Response);

      expect(status).toHaveBeenCalledWith(401);
      expect(res.json).not.toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'token' }));
    });

    it('should return 401 for invalid token type', async () => {
      req.body = { refreshToken: 'invalid_type' };
      (jwt.verify as jest.Mock).mockReturnValue({ userId: '123', type: 'access' });

      await auth.refresh(req as Request, res as Response);
      expect(status).toHaveBeenCalledWith(401);
    });

    it('should return 401 if user is not found or disabled', async () => {
      req.body = { refreshToken: 'valid' };
      (jwt.verify as jest.Mock).mockReturnValue({ userId: '123', type: 'refresh' });
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      await auth.refresh(req as Request, res as Response);
      expect(status).toHaveBeenCalledWith(401);

      (prisma.user.findUnique as jest.Mock).mockResolvedValue({ accountStatus: 'disabled' });
      await auth.refresh(req as Request, res as Response);
      expect(status).toHaveBeenCalledWith(401);
    });

    it('should return 401 on verification error', async () => {
      req.body = { refreshToken: 'invalid' };
      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw new Error('Refresh expired');
      });
      await auth.refresh(req as Request, res as Response);
      expect(status).toHaveBeenCalledWith(401);
    });
  });

  describe('verifyToken', () => {
    it('should verify a valid token', async () => {
      const payload = { userId: '123' };
      (jwt.verify as jest.Mock).mockReturnValue(payload);
      const result = await auth.verifyToken('Bearer valid_token');
      expect(result).toEqual(payload);
    });

    it('should throw error for expired token', async () => {
      const err = new Error('token expired');
      err.name = 'TokenExpiredError';
      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw err;
      });
      await expect(auth.verifyToken('token')).rejects.toThrow(/expired/);
    });

    it('should throw error for invalid signature', async () => {
      const err = new Error('invalid signature');
      err.name = 'JsonWebTokenError';
      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw err;
      });
      await expect(auth.verifyToken('token')).rejects.toThrow(/Invalid access token/);
    });

    it('should throw GraphQLError for unknown errors', async () => {
      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw new Error('Random error');
      });
      await expect(auth.verifyToken('token')).rejects.toThrow('Authentication failed');
    });

    it('should handle invalid issuer error', async () => {
      const err = new Error('invalid issuer');
      (jwt.verify as jest.Mock).mockImplementation(() => {
        throw err;
      });
      await expect(auth.verifyToken('token')).rejects.toThrow(/cannot be used in this endpoint/);
    });
  });

  describe('Additional Coverage', () => {
    it('should handle email username in addCreatorToUser', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: '123',
        email: 'test@example.com',
        username: 'test',
        accountStatus: 'active',
        isAdmin: false,
        password: 'hashed',
      });
      await auth.addCreatorToUser(
        { username: 'test@example.com', password: 'p', requirePassword: true },
        res as Response,
        false
      );
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { email: 'test@example.com' },
        select: {
          id: true,
          password: true,
          email: true,
          username: true,
          isAdmin: true,
          isModerator: true,
          isInviteApprover: true,
          accountStatus: true,
          name: true,
          avatar: true,
          bio: true,
        },
      });
    });

    it('should handle missing password when required in addCreatorToUser', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: '123', password: 'hashed' });
      await auth.addCreatorToUser({ username: 'u', requirePassword: true }, res as Response, false);
      expect(status).toHaveBeenCalledWith(401);
    });

    it('should handle addCreatorToUser without password requirement', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue({
        id: '123',
        email: 'e',
        username: 'u',
        accountStatus: 'active',
        isAdmin: false,
        password: 'hashed',
      });
      await auth.addCreatorToUser(
        { username: 'u', requirePassword: false },
        res as Response,
        false
      );
      expect(prisma.user.findFirst).toHaveBeenCalledWith({
        where: { username: 'u' },
        select: {
          id: true,
          password: true,
          email: true,
          username: true,
          isAdmin: true,
          isModerator: true,
          isInviteApprover: true,
          accountStatus: true,
          name: true,
          avatar: true,
          bio: true,
        },
      });
      expect(json).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'token' }));
    });
  });
});
