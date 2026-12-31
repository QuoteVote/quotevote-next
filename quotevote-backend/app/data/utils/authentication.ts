import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import * as bcrypt from 'bcryptjs';
import { GraphQLError } from 'graphql';
import type { Request, Response } from 'express';
import { logger } from './logger';
import { prisma } from '~/lib/prisma';
import type { JWTPayload, PasswordResetTokenPayload } from '../../types/express';

/**
 * Environment Variables correctly typed via process.env augmentation
 * as per app/types/environment.ts
 */
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    logger.error('CRITICAL: process.env.JWT_SECRET is not defined. Authentication is insecure.');
    throw new Error('process.env.JWT_SECRET must be defined in production.');
  } else {
    logger.warn(
      'NOTICE: process.env.JWT_SECRET is not defined. Using development fallback secret.'
    );
  }
}

const safeSecret = JWT_SECRET || 'dev_jwt_secret_fallback_do_not_use_in_prod';

/** Limited-purpose JWT for invite-based signup completion only (#573). */
export const INVITE_SIGNUP_TOKEN_TYPE = 'invite_signup' as const;
export const INVITE_SIGNUP_TOKEN_PURPOSE = 'completeSignup' as const;

/** How long an admin-approved signup link stays valid. */
export const ADMIN_INVITE_TTL_SECONDS = 60 * 60 * 24;

/** How long a member's invite link stays valid (#672). */
export const MEMBER_INVITE_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface InviteSignupTokenPayload {
  userId: string;
  type: typeof INVITE_SIGNUP_TOKEN_TYPE;
  purpose: typeof INVITE_SIGNUP_TOKEN_PURPOSE;
  /** The UserInvite row that decides if the link still works (member invites, approvals). */
  inviteId: string;
  /** The address the invite was sent to. */
  email: string;
  iat?: number;
  exp?: number;
}

/**
 * Issues an invite-signup token. Valid only for `completeSignup`, never as a
 * general GraphQL session. Every link is bound to its `UserInvite` and recipient
 * (#704), so the invite row decides whether it still works and it works once.
 */
export const generateInviteSignupToken = (
  userId: string,
  expiresInSeconds: number,
  invite: { inviteId: string; email: string }
): string => {
  const payload: InviteSignupTokenPayload = {
    userId,
    type: INVITE_SIGNUP_TOKEN_TYPE,
    purpose: INVITE_SIGNUP_TOKEN_PURPOSE,
    inviteId: invite.inviteId,
    email: invite.email,
  };
  return jwt.sign(payload, safeSecret, { expiresIn: expiresInSeconds });
};

/**
 * Verifies an invite-signup token and returns its payload.
 * @throws GraphQLError when the token is missing, expired, or wrong type.
 */
export const verifyInviteSignupToken = (rawToken: string): InviteSignupTokenPayload => {
  const token = rawToken.startsWith('Bearer ') ? rawToken.substring(7) : rawToken;
  try {
    const decoded = jwt.verify(token, safeSecret) as InviteSignupTokenPayload;
    if (
      decoded.type !== INVITE_SIGNUP_TOKEN_TYPE ||
      decoded.purpose !== INVITE_SIGNUP_TOKEN_PURPOSE ||
      !decoded.userId ||
      // Every link names its invite and recipient (#704).
      !decoded.inviteId ||
      !decoded.email
    ) {
      throw new GraphQLError('Invalid invite signup token', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }
    return decoded;
  } catch (err: unknown) {
    if (err instanceof GraphQLError) throw err;
    const error = err as Error;
    if (error.name === 'TokenExpiredError') {
      throw new GraphQLError('Invite signup token has expired', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }
    throw new GraphQLError('Invalid invite signup token', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
};

/** Limited-purpose JWT for password reset links only (#623). */
export const PASSWORD_RESET_TOKEN_TYPE = 'password_reset' as const;

/** Reset links expire after one hour. */
export const PASSWORD_RESET_TOKEN_TTL_SECONDS = 60 * 60;

/**
 * Keyed fingerprint of a stored password hash. Embedding it in the reset token makes
 * the link single-use: setting a new password changes the hash, so the old link fails.
 * The HMAC keeps the hash itself out of the token.
 */
export const passwordFingerprint = (passwordHash: string | null | undefined): string =>
  crypto
    .createHmac('sha256', safeSecret)
    .update(passwordHash ?? '')
    .digest('base64url')
    .slice(0, 22);

/**
 * Issues a one-hour password reset token for the account's current password hash.
 * Valid only for the reset flow, never as a GraphQL session.
 */
export const generatePasswordResetToken = (
  userId: string,
  passwordHash: string | null | undefined,
  expiresInSeconds = PASSWORD_RESET_TOKEN_TTL_SECONDS
): string => {
  const payload: PasswordResetTokenPayload = {
    userId,
    type: PASSWORD_RESET_TOKEN_TYPE,
    pwd: passwordFingerprint(passwordHash),
  };
  return jwt.sign(payload, safeSecret, { expiresIn: expiresInSeconds });
};

/**
 * Verifies a password reset token's signature, expiry and type. Callers must still
 * check `pwd` against the account's current hash with `isPasswordResetTokenCurrent`.
 * @throws GraphQLError when the token is missing, expired, or of another type.
 */
export const verifyPasswordResetToken = (rawToken: string): PasswordResetTokenPayload => {
  const token = rawToken.startsWith('Bearer ') ? rawToken.substring(7) : rawToken;
  try {
    const decoded = jwt.verify(token, safeSecret) as PasswordResetTokenPayload;
    if (decoded.type !== PASSWORD_RESET_TOKEN_TYPE || !decoded.userId || !decoded.pwd) {
      throw new GraphQLError('Invalid password reset link', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }
    return decoded;
  } catch (err: unknown) {
    if (err instanceof GraphQLError) throw err;
    const error = err as Error;
    if (error.name === 'TokenExpiredError') {
      throw new GraphQLError('Password reset link has expired', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }
    throw new GraphQLError('Invalid password reset link', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
};

/** True while the account's password is still the one the token was issued against. */
export const isPasswordResetTokenCurrent = (
  payload: PasswordResetTokenPayload,
  passwordHash: string | null | undefined
): boolean => {
  const expected = Buffer.from(passwordFingerprint(passwordHash));
  const actual = Buffer.from(payload.pwd);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

/**
 * Direct registration is closed: membership is invitation-only, so accounts are only
 * activated by the completeSignup mutation after an admin approves a request.
 */
export const register = (_req: Request, res: Response): void => {
  res.status(403).json({
    error_message: 'Quote.Vote is invitation-only. Request access to join.',
  });
};

/**
 * Generates a bcrypt hash for a given password.
 * @param password The plain-text password.
 * @returns A promise that resolves to the hashed password.
 */
export const generateHashPassword = async (password: string): Promise<string> => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
};

const invalidUserPassword = (res: Response) => {
  return res.status(401).json({ message: 'Invalid username or password.' });
};

interface AddCreatorToUserParams {
  username: string;
  password?: string;
  requirePassword?: boolean;
}

const SIGN_IN_SELECT = {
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
} as const;

const EMAIL_PATTERN = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

/**
 * Finds the account for a sign-in by username or email, the way legacy does.
 *
 * Legacy saves usernames and emails lowercased and trimmed, and Mongoose applies the
 * same to the search, so "Louis" or "louis@Example.com " signs in there. The exact
 * spelling is tried first, because accounts created here may keep capitals in the
 * username, then the lowercase form. Both are plain equality lookups.
 */
export const findSignInAccount = async (input: string) => {
  const typed = input.trim();
  if (!typed) return null;
  const field = EMAIL_PATTERN.test(typed) ? 'email' : 'username';

  const exact = await prisma.user.findFirst({
    where: { [field]: typed },
    select: SIGN_IN_SELECT,
  });
  const lower = typed.toLowerCase();
  if (exact || lower === typed) return exact;

  return prisma.user.findFirst({ where: { [field]: lower }, select: SIGN_IN_SELECT });
};

/**
 * Internal helper to generate a JWT token and handle user authentication response.
 * @param params Authentication parameters including username and password.
 * @param res Express response object.
 * @param authenticate Whether to return only the tokens or the full user object.
 * @param expiresIn Access token expiration time in seconds (default 15m).
 * @param tokenOnly If true, returns only the access token string.
 * @returns A promise that resolves to the response or token string.
 */
export const addCreatorToUser = async (
  { username, password, requirePassword }: AddCreatorToUserParams,
  res: Response,
  authenticate: boolean,
  expiresIn: number = 60 * 15, // Default 15 minutes for access token
  tokenOnly: boolean = false
): Promise<Response | string | void> => {
  if (typeof username !== 'string') return invalidUserPassword(res);
  const user = await findSignInAccount(username);

  if (!user) {
    return invalidUserPassword(res);
  }

  if (requirePassword) {
    if (!password) return invalidUserPassword(res);
    // Prisma doesn't have instance methods, use bcrypt.compare directly
    const isMatch = await bcrypt.compare(password, user.password || '');
    if (!isMatch) return invalidUserPassword(res);
  }

  // Checked after the password, so only the account's owner learns it is closed. Accounts are
  // closed for moderation and on deletion requests, so the message doesn't name a reason.
  if (user.accountStatus === 'disabled') {
    return res.status(403).json({
      message: 'This account is closed. If you think this is a mistake, email admin@quote.vote.',
      accountDisabled: true,
    });
  }

  // Legacy accounts may have no accountStatus; treat that as active. Any other non-active,
  // present status (including deletion_in_progress) is refused here too, after the password
  // match, so a wrong password never reveals that the account exists and is unavailable.
  if (user.accountStatus && user.accountStatus !== 'active') {
    return res.status(403).json({
      message: 'This account is not available for sign-in.',
      accountDisabled: true,
    });
  }

  const payload: JWTPayload = {
    email: user.email,
    username: user.username,
    userId: user.id,
    admin: user.isAdmin,
  };

  const accessToken = jwt.sign(payload, safeSecret, { expiresIn });
  const refreshToken = generateRefreshToken(payload, user.password);

  if (tokenOnly) {
    return accessToken;
  }

  if (authenticate) {
    return res.json({
      accessToken,
      refreshToken,
    });
  }

  return res.json({
    accessToken,
    refreshToken,
    user: {
      _id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      admin: user.isAdmin,
      isModerator: user.isModerator,
      isInviteApprover: user.isInviteApprover,
      accountStatus: user.accountStatus,
      avatar: user.avatar ?? null,
      bio: user.bio ?? '',
    },
  });
};

/**
 * Handles user login and returns a JWT token.
 * @param req Express request object.
 * @param res Express response object.
 * @returns A promise that resolves to the response.
 */
export const login = async (req: Request, res: Response): Promise<Response | void> => {
  const { username, password } = req.body ?? {};

  if (!username) {
    return res.status(400).json({ message: 'Username is required.' });
  }
  if (!password) {
    return res.status(400).json({ message: 'Password is required.' });
  }

  return addCreatorToUser(
    { username, password, requirePassword: true },
    res,
    false
  ) as Promise<Response | void>;
};

/**
 * Authenticates a user and returns a JWT token (strict mode).
 * @param req Express request object.
 * @param res Express response object.
 * @returns A promise that resolves to the response.
 */
export const authenticate = async (req: Request, res: Response): Promise<Response | void> => {
  // No username in the log: members can sign in with their email address (#854).
  logger.info('Performing strict authentication');
  const { username, password } = req.body ?? {};

  if (!username) {
    return res.status(400).json({ message: 'Username is required.' });
  }
  if (!password) {
    return res.status(400).json({ message: 'Password is required.' });
  }

  return addCreatorToUser(
    { username, password, requirePassword: true },
    res,
    true
  ) as Promise<Response | void>;
};

/** Refresh tokens last 7 days. */
export const REFRESH_TOKEN_TYPE = 'refresh' as const;

interface RefreshTokenPayload {
  userId: string;
  type: typeof REFRESH_TOKEN_TYPE;
  /** Fingerprint of the password hash it was issued against (#748). */
  pwd?: string;
}

/**
 * Generates a long-lived refresh token, tied to the account's current password: a new
 * password changes the hash, so refresh tokens issued before it stop working (#748).
 * @param payload The JWT payload.
 * @param passwordHash The account's stored password hash.
 * @returns The signed refresh token.
 */
export const generateRefreshToken = (
  payload: JWTPayload,
  passwordHash: string | null | undefined
): string => {
  const refreshPayload: RefreshTokenPayload = {
    userId: payload.userId,
    type: REFRESH_TOKEN_TYPE,
    pwd: passwordFingerprint(passwordHash),
  };
  return jwt.sign(refreshPayload, safeSecret, { expiresIn: '7d' });
};

/** True while the account's password is still the one the refresh token was issued for. */
export const isRefreshTokenCurrent = (
  payload: Pick<RefreshTokenPayload, 'pwd'>,
  passwordHash: string | null | undefined
): boolean => {
  if (typeof payload.pwd !== 'string') return false;
  const expected = Buffer.from(passwordFingerprint(passwordHash));
  const actual = Buffer.from(payload.pwd);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

/**
 * Endpoint handler to issue a new access token using a refresh token.
 * @param req Express request object.
 * @param res Express response object.
 * @returns A promise that resolves to the response.
 */
export const refresh = async (req: Request, res: Response): Promise<Response | void> => {
  const { refreshToken } = req.body ?? {};

  if (!refreshToken) {
    return res.status(400).json({ message: 'Refresh token is required.' });
  }

  try {
    const decoded = jwt.verify(refreshToken, safeSecret) as RefreshTokenPayload;

    if (decoded.type !== REFRESH_TOKEN_TYPE) {
      return res.status(401).json({ message: 'Invalid refresh token type.' });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        username: true,
        isAdmin: true,
        accountStatus: true,
        password: true,
      },
    });
    if (!user || (user.accountStatus && user.accountStatus !== 'active')) {
      return res.status(401).json({ message: 'User not found or account not active.' });
    }
    // A new password ends sign-ins made before it, including ones issued before
    // refresh tokens carried the password fingerprint (#748).
    if (!isRefreshTokenCurrent(decoded, user.password)) {
      return res.status(401).json({ message: 'Invalid or expired refresh token.' });
    }

    const payload: JWTPayload = {
      email: user.email,
      username: user.username,
      userId: user.id,
      admin: user.isAdmin,
    };

    const accessToken = jwt.sign(payload, safeSecret, { expiresIn: '15m' });

    return res.json({
      accessToken,
      refreshToken, // Sending same or could rotate
    });
  } catch {
    // Log error if needed, or just suppress
    return res.status(401).json({ message: 'Invalid or expired refresh token.' });
  }
};

/**
 * Verifies a JWT token and returns the decoded payload.
 * Throws GraphQLError if verification fails, suitable for GraphQL context usage.
 * @param authToken Raw authorization header or token string.
 * @returns Decoded JWT payload.
 * @throws GraphQLError if token is invalid or expired.
 */
export const verifyToken = async (authToken: string): Promise<JWTPayload> => {
  // Remove 'Bearer ' prefix if present
  const token = authToken.startsWith('Bearer ') ? authToken.substring(7) : authToken;

  try {
    const decoded = jwt.verify(token, safeSecret) as JWTPayload & {
      type?: string;
      purpose?: string;
    };
    // Invite-signup, password reset and refresh tokens must not authorize general GraphQL sessions.
    if (
      decoded.type === INVITE_SIGNUP_TOKEN_TYPE ||
      decoded.type === PASSWORD_RESET_TOKEN_TYPE ||
      decoded.type === REFRESH_TOKEN_TYPE ||
      decoded.purpose === INVITE_SIGNUP_TOKEN_PURPOSE
    ) {
      throw new GraphQLError('Token issued cannot be used in this endpoint.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }
    return decoded;
  } catch (err: unknown) {
    if (err instanceof GraphQLError) {
      throw err;
    }

    const error = err as Error;
    logger.error('Token verification failed', { error: error.message });

    if (error.message === 'invalid issuer') {
      throw new GraphQLError('Token issued cannot be used in this endpoint.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    if (error.name === 'JsonWebTokenError' || error.message === 'invalid signature') {
      throw new GraphQLError(`Invalid access token: ${error.message}`, {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    } else if (error.name === 'TokenExpiredError') {
      throw new GraphQLError('Access token has expired', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }

    throw new GraphQLError('Authentication failed', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
};
