import * as bcrypt from 'bcryptjs';
import { GraphQLError } from 'graphql';
import { Prisma, ReportReason, ReportSeverity, ReportStatus } from '@prisma/client';
import { normalizeBio } from '../utils/bioValidation';
import { toIsoDateString } from '~/data/utils/serializeDate';
import {
  generateHashPassword,
  generatePasswordResetToken,
  isPasswordResetTokenCurrent,
  verifyInviteSignupToken,
  verifyPasswordResetToken,
} from '~/data/utils/authentication';
import { checkRateLimit } from '~/data/utils/rateLimiter';
import { visitorIp } from '~/data/utils/trustProxy';
import { validateAvatarQualities } from '~/data/utils/avatarQualities';
import { isMemberInviteUsable } from '~/data/utils/memberInvite';
import sendGridEmail, { SENDGRID_TEMPLATE_IDS } from '~/data/utils/send-grid-mail';
import { logger } from '~/data/utils/logger';
import {
  PUBLIC_USER_SELECT,
  toPublicUser,
  FINISHED_SIGNUP_WHERE,
  type PrismaUserRecord,
} from '~/data/utils/userPrismaMapper';
import { escapeRegExp, uniqueArrayObjects } from '~/data/resolvers/utils/common';
import { addNotification } from '~/data/resolvers/utils/notifications';
import { calculateUserReputation, loadUserReputation } from '~/data/resolvers/utils/reputation';
import { hasRole, requireRole } from '~/data/utils/requireRole';
import { recordStaffAction } from '~/data/utils/staffActions';
import type * as Common from '~/types/common';
import type { FollowInfoEntry, GraphQLContext } from '~/types/graphql';
import {
  findUsernameOwner,
  isValidUsername,
  normalizeUsername,
  USERNAME_RULE_MESSAGE,
} from '~/data/utils/usernames';
import { isUnsafeUsername } from '~/data/utils/emailUsernames';

/** Legacy invite codes: 1 = requested, 4 = approved (not yet signed up). */
const UNFINISHED_INVITE_STATUSES = new Set([1, 4]);

const OBJECT_ID_PATTERN = /^[a-fA-F0-9]{24}$/;

function isObjectId(id: string): boolean {
  return OBJECT_ID_PATTERN.test(id);
}

const USER_REPORTS_LIMIT = 100;
const SEARCH_USER_LIMIT = 10;

const FOLLOW_INFO_USER_SELECT = {
  id: true,
  username: true,
  name: true,
  avatar: true,
  followingIds: true,
  followerIds: true,
  accountStatus: true,
} as const satisfies Prisma.UserSelect;

/**
 * Accounts created before `accountStatus` existed don't have the field, and a Prisma
 * `accountStatus: 'active'` filter leaves them out. Prisma reads the missing field as
 * the default ('active'), so check it in code instead.
 */
function isUnavailableAccount(user: { accountStatus?: string | null }): boolean {
  // Legacy accounts may have no accountStatus; treat as active. Any present
  // non-active status (including deletion_in_progress) is unavailable.
  return !!user.accountStatus && user.accountStatus !== 'active';
}

function isReportStatus(value: string): value is ReportStatus {
  return (Object.values(ReportStatus) as string[]).includes(value);
}

function isReportReason(value: string): value is ReportReason {
  return (Object.values(ReportReason) as string[]).includes(value);
}

function isReportSeverity(value: string): value is ReportSeverity {
  return (Object.values(ReportSeverity) as string[]).includes(value);
}

const ADMIN_USER_STATUS_SELECT = {
  ...PUBLIC_USER_SELECT,
  accountStatus: true,
  isAdmin: true,
} as const satisfies Prisma.UserSelect;

/** The roles a disable or enable target holds (#616). */
const STAFF_TARGET_SELECT = {
  id: true,
  isAdmin: true,
  isModerator: true,
  isInviteApprover: true,
  accountStatus: true,
} as const satisfies Prisma.UserSelect;

/**
 * Moderators act on members only: disabling or enabling another staff account
 * is for admins (#616).
 */
function refuseStaffTargetForModerator(
  context: GraphQLContext,
  target: { isAdmin: boolean; isModerator: boolean; isInviteApprover: boolean }
): void {
  if (hasRole(context.user, 'admin')) return;
  if (target.isAdmin || target.isModerator || target.isInviteApprover) {
    throw new GraphQLError('Only admins can disable or enable staff accounts', {
      extensions: { code: 'FORBIDDEN' },
    });
  }
}

type UserReportResult = {
  _id: string;
  _reporterId: string;
  _reportedUserId: string;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  severity: ReportSeverity;
  adminNotes: string | null;
  reporter: Common.User | null;
  reportedUser: Common.User | null;
  createdAt: string;
  updatedAt: string;
};

const BOT_REPORTED_USERS_DEFAULT_LIMIT = 100;
const BOT_REPORTED_USERS_MAX_LIMIT = 500;

/** Admin user list paging, same caps as legacy `getUsers`. */
const USERS_DEFAULT_LIMIT = 50;
const USERS_MAX_LIMIT = 100;
/** Longest search text the admin user list accepts. */
const USERS_SEARCH_MAX_LENGTH = 100;

/**
 * What the admin user list returns: the public fields plus the email address and the
 * account status, so an admin can find the account a request came from and see whether
 * it is closed. Only admins can read the list.
 */
const ADMIN_USER_LIST_SELECT = {
  ...PUBLIC_USER_SELECT,
  email: true,
  accountStatus: true,
} as const satisfies Prisma.UserSelect;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Legacy invite code for an access request that hasn't been decided yet. */
const INVITE_STATUS_REQUESTED = 1;
/** Legacy invite code for an approved invite whose account isn't set up yet. */
const INVITE_STATUS_APPROVED = 4;

/** Reset email requests allowed per email address, and per visitor, in each window. */
const RESET_EMAIL_LIMIT_PER_EMAIL = 3;
const RESET_EMAIL_LIMIT_PER_IP = 10;
const RESET_EMAIL_WINDOW_MS = 60 * 60 * 1000;

/** Avatar saves allowed per member per hour (#705). The editor saves once per visit. */
const AVATAR_SAVES_PER_HOUR = 30;
const HOUR_IN_MS = 60 * 60 * 1000;

/** Same rule as the reset page: 8+ characters with upper, lower and a digit. */
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const PASSWORD_PATTERN = /(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/;

const INVALID_RESET_LINK = 'This password reset link is invalid or has already been used.';

/** Wrong current passwords allowed per member per hour before changes pause (#748). */
const CURRENT_PASSWORD_CHECKS_PER_HOUR = 10;

/**
 * Refuses the change unless `currentPassword` matches the stored hash. Attempts are
 * limited per member, so a stolen session can't guess the password here.
 */
async function confirmCurrentPassword(
  context: GraphQLContext,
  userId: string,
  storedHash: string | null | undefined,
  currentPassword: string | null | undefined
): Promise<void> {
  if (!currentPassword) {
    throw new GraphQLError('Enter your current password to change your password', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  await enforceRateLimit(
    context.prisma,
    `user:${userId}`,
    'confirmCurrentPassword',
    CURRENT_PASSWORD_CHECKS_PER_HOUR,
    HOUR_IN_MS
  );
  if (!storedHash || !(await bcrypt.compare(currentPassword, storedHash))) {
    throw new GraphQLError('Current password is incorrect', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

/** BAD_USER_INPUT unless the password meets the shared rule. */
function assertPasswordPolicy(password: string): void {
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH ||
    !PASSWORD_PATTERN.test(password)
  ) {
    throw new GraphQLError(
      'Password must be 8 to 128 characters and include an uppercase letter, a lowercase letter and a number.',
      { extensions: { code: 'BAD_USER_INPUT' } }
    );
  }
}

function invalidResetLink(): GraphQLError {
  return new GraphQLError(INVALID_RESET_LINK, { extensions: { code: 'UNAUTHENTICATED' } });
}

/** Applies a rate limit, turning the limiter's error into a GraphQL error. */
async function enforceRateLimit(
  prisma: GraphQLContext['prisma'],
  key: string,
  action: string,
  limit: number,
  windowMs: number
): Promise<void> {
  try {
    await checkRateLimit(prisma, key, action, limit, windowMs);
  } catch {
    throw new GraphQLError('Too many requests. Please try again later.', {
      extensions: { code: 'TOO_MANY_REQUESTS' },
    });
  }
}

// Same fields legacy's getBotReportedUsers selected, plus contributorBadge
// because the admin bot list asks for it.
const BOT_REPORTED_USER_SELECT = {
  id: true,
  username: true,
  name: true,
  email: true,
  botReports: true,
  accountStatus: true,
  lastBotReportDate: true,
  joined: true,
  avatar: true,
  contributorBadge: true,
} as const satisfies Prisma.UserSelect;

const BOT_REPORT_ORDER: Record<
  'botReports' | 'lastReportDate',
  Prisma.UserOrderByWithRelationInput[]
> = {
  botReports: [{ botReports: 'desc' }, { lastBotReportDate: 'desc' }],
  lastReportDate: [{ lastBotReportDate: 'desc' }, { botReports: 'desc' }],
};

type BotReportSortBy = keyof typeof BOT_REPORT_ORDER;

function isBotReportSortBy(value: string): value is BotReportSortBy {
  return Object.prototype.hasOwnProperty.call(BOT_REPORT_ORDER, value);
}

type UpdateUserInput = {
  _id: string;
  name?: string | null;
  username?: string | null;
  email?: string | null;
  password?: string | null;
  currentPassword?: string | null;
  avatar?: string | null;
  bio?: string | null;
  contributorBadge?: boolean | null;
};

export const userResolver = {
  Query: {
    user: async (
      _parent: unknown,
      args: { user_id?: string | null; username?: string | null; creatorId?: string | null },
      context: GraphQLContext
    ): Promise<Common.User | null> => {
      // `user` is a public (unauthenticated) query — select only public-profile
      // fields so this can't be used to harvest email addresses or other
      // sensitive data, and match searchUser's active-account filter.
      // Keep the legacy ID argument order deterministic: user_id takes precedence
      // over creatorId, and either ID takes precedence over username.
      // Accounts that haven't finished signup have their email address as their
      // username, so they aren't found here (#849).
      const select = { ...PUBLIC_USER_SELECT, accountStatus: true };
      let user;

      if (args.user_id != null) {
        if (!isObjectId(args.user_id)) {
          throw new GraphQLError('Invalid user_id', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        user = await context.prisma.user.findFirst({
          where: { id: args.user_id, ...FINISHED_SIGNUP_WHERE },
          select,
        });
      } else if (args.creatorId != null) {
        if (!isObjectId(args.creatorId)) {
          throw new GraphQLError('Invalid creatorId', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        // creatorId is a legacy alias for the User document's Mongo _id.
        user = await context.prisma.user.findFirst({
          where: { id: args.creatorId, ...FINISHED_SIGNUP_WHERE },
          select,
        });
      } else if (args.username != null) {
        user = await context.prisma.user.findFirst({
          where: { username: args.username.trim(), ...FINISHED_SIGNUP_WHERE },
          select,
        });
      } else {
        throw new GraphQLError('Provide user_id, creatorId, or username', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      if (!user || isUnavailableAccount(user)) return null;
      return toPublicUser(user as PrismaUserRecord);
    },

    searchUser: async (
      _parent: unknown,
      args: { queryName: string },
      context: GraphQLContext
    ): Promise<Common.User[]> => {
      const queryName = args.queryName?.trim();
      if (!queryName) {
        return [];
      }

      // Prisma's `contains` on MongoDB is an unescaped `$regex`, so the text is escaped first:
      // `(` or `[` would otherwise fail the query and `.` would match anything (#880).
      const users = await context.prisma.user.findMany({
        where: {
          OR: [
            { name: { contains: escapeRegExp(queryName), mode: 'insensitive' } },
            { username: { contains: escapeRegExp(queryName), mode: 'insensitive' } },
          ],
          // Unfinished accounts are named by their email address (#849).
          ...FINISHED_SIGNUP_WHERE,
        },
        select: { ...PUBLIC_USER_SELECT, accountStatus: true },
        // Disabled accounts are dropped below, so read a few extra.
        take: SEARCH_USER_LIMIT * 2,
      });

      return users
        .filter((u) => !isUnavailableAccount(u))
        .slice(0, SEARCH_USER_LIMIT)
        .map((u) => toPublicUser(u as PrismaUserRecord));
    },

    getUserFollowInfo: async (
      _parent: unknown,
      args: { username: string; filter?: string | null },
      context: GraphQLContext
    ): Promise<FollowInfoEntry[]> => {
      const username = args.username?.trim();
      if (!username) return [];

      const profile = await context.prisma.user.findFirst({
        where: { username },
        select: { followingIds: true, followerIds: true, accountStatus: true },
      });
      if (!profile || isUnavailableAccount(profile)) return [];

      // Legacy follow arrays can hold the same id more than once.
      const ids = uniqueArrayObjects(
        args.filter === 'following' ? profile.followingIds : profile.followerIds
      );
      if (ids.length === 0) return [];

      const users = await context.prisma.user.findMany({
        where: { id: { in: ids } },
        select: FOLLOW_INFO_USER_SELECT,
      });
      const usersById = new Map(
        users.filter((u) => !isUnavailableAccount(u)).map((u) => [u.id, u])
      );
      const profileFollowing = new Set(profile.followingIds);

      return ids.flatMap((id) => {
        const user = usersById.get(id);
        if (!user) return [];
        return [
          {
            id: user.id,
            username: user.username,
            name: user.name ?? null,
            avatar: user.avatar,
            numFollowers: uniqueArrayObjects(user.followerIds).length,
            numFollowing: uniqueArrayObjects(user.followingIds).length,
            profileFollows: profileFollowing.has(user.id),
          },
        ];
      });
    },
    getUserReports: async (
      _parent: unknown,
      args: { userId: string; status?: string | null },
      context: GraphQLContext
    ): Promise<UserReportResult[]> => {
      requireRole(context, 'moderator');
      if (!isObjectId(args.userId)) {
        throw new GraphQLError('Invalid ID format', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }
      if (args.status && !isReportStatus(args.status)) {
        throw new GraphQLError('Invalid report status', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const reports = await context.prisma.userReport.findMany({
        where: {
          reportedUserId: args.userId,
          ...(args.status && isReportStatus(args.status) ? { status: args.status } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: USER_REPORTS_LIMIT,
      });

      // Loaded separately so a report whose account no longer exists
      // resolves to null instead of failing the whole list.
      const userIds = [...new Set(reports.flatMap((r) => [r.reporterId, r.reportedUserId]))];
      const users = userIds.length
        ? await context.prisma.user.findMany({
            where: { id: { in: userIds } },
            select: PUBLIC_USER_SELECT,
          })
        : [];
      const usersById = new Map(users.map((u) => [u.id, toPublicUser(u as PrismaUserRecord)]));

      return reports.map((report) => {
        const createdAt = report.createdAt ?? report.created ?? undefined;
        return {
          _id: report.id,
          _reporterId: report.reporterId,
          _reportedUserId: report.reportedUserId,
          reason: report.reason,
          description: report.description,
          status: report.status,
          severity: report.severity,
          adminNotes: report.adminNotes,
          reporter: usersById.get(report.reporterId) ?? null,
          reportedUser: usersById.get(report.reportedUserId) ?? null,
          createdAt: toIsoDateString(createdAt),
          updatedAt: toIsoDateString(report.updatedAt ?? createdAt),
        };
      });
    },
    getBotReportedUsers: async (
      _parent: unknown,
      args: { sortBy?: string | null; limit?: number | null },
      context: GraphQLContext
    ): Promise<Common.User[]> => {
      requireRole(context, 'moderator');

      const sortBy = args.sortBy ?? 'botReports';
      if (!isBotReportSortBy(sortBy)) {
        throw new GraphQLError('Invalid sortBy', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const limit = args.limit ?? BOT_REPORTED_USERS_DEFAULT_LIMIT;
      if (!Number.isInteger(limit) || limit < 1) {
        throw new GraphQLError('limit must be a positive integer', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const users = await context.prisma.user.findMany({
        where: { botReports: { gt: 0 } },
        orderBy: BOT_REPORT_ORDER[sortBy],
        take: Math.min(limit, BOT_REPORTED_USERS_MAX_LIMIT),
        select: BOT_REPORTED_USER_SELECT,
      });

      return users.map((u) => toPublicUser(u as PrismaUserRecord));
    },

    users: async (
      _parent: unknown,
      args: { limit?: number | null; offset?: number | null; search?: string | null },
      context: GraphQLContext
    ): Promise<Common.User[]> => {
      requireRole(context, 'admin');

      const limit = Math.min(Math.max(args.limit ?? USERS_DEFAULT_LIMIT, 1), USERS_MAX_LIMIT);
      const offset = Math.max(args.offset ?? 0, 0);
      const search = (args.search ?? '').trim();
      if (search.length > USERS_SEARCH_MAX_LENGTH) {
        throw new GraphQLError(`Search can be at most ${USERS_SEARCH_MAX_LENGTH} characters`, {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      // Prisma's `contains` on MongoDB is an unescaped `$regex`, so the text is escaped
      // first (#880). Closed accounts are included, so they can be found and reopened.
      const pattern = escapeRegExp(search);
      const where: Prisma.UserWhereInput | undefined = search
        ? {
            OR: [
              { username: { contains: pattern, mode: 'insensitive' } },
              { name: { contains: pattern, mode: 'insensitive' } },
              { email: { contains: pattern, mode: 'insensitive' } },
            ],
          }
        : undefined;

      // Newest first, like legacy. No password or token fields leave the server,
      // even for admins.
      const users = await context.prisma.user.findMany({
        ...(where ? { where } : {}),
        orderBy: { joined: 'desc' },
        skip: offset,
        take: limit,
        select: ADMIN_USER_LIST_SELECT,
      });

      return users.map((u) => toPublicUser(u as PrismaUserRecord));
    },

    checkDuplicateEmail: async (
      _parent: unknown,
      args: { email: string },
      context: GraphQLContext
    ): Promise<Array<{ isDuplicate: boolean; duplicateCount: number }>> => {
      const email = args.email?.trim() ?? '';
      if (!EMAIL_PATTERN.test(email)) {
        throw new GraphQLError('Invalid email format', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      // Case-insensitive exact match without building a regex from user input.
      const matches = await context.prisma.user.findMany({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { status: true, password: true },
      });

      // An undecided request may be submitted again, so it isn't a duplicate (legacy
      // rule). Nor is an invite that was never used: requestUserAccess either points
      // the person at it or, once it has lapsed, puts them back in the queue (#691).
      const canRequestAgain = (u: { status: number | null; password: string | null }): boolean =>
        u.status === INVITE_STATUS_REQUESTED ||
        (u.status === INVITE_STATUS_APPROVED && !u.password);
      if (matches.some(canRequestAgain)) return [];

      // This query is public: the form only needs to know a match exists, so no
      // user fields are returned.
      return matches.map(() => ({
        isDuplicate: matches.length > 1,
        duplicateCount: matches.length,
      }));
    },

    verifyUserPasswordResetToken: async (
      _parent: unknown,
      args: { token: string },
      context: GraphQLContext
    ): Promise<{ _id: string; email: string; username: string } | null> => {
      const token = args.token?.trim();
      if (!token) return null;

      // An invalid, expired or used link resolves to null rather than an auth error,
      // so the page shows its "link expired" state instead of signing the visitor out.
      // Two kinds of link land here: password reset links, and invite links on the
      // signup page. Session tokens are not links and are refused.
      let userId: string;
      let resetPayload: ReturnType<typeof verifyPasswordResetToken> | null = null;
      let invitePayload: ReturnType<typeof verifyInviteSignupToken> | null = null;
      try {
        resetPayload = verifyPasswordResetToken(token);
        userId = resetPayload.userId;
      } catch {
        try {
          invitePayload = verifyInviteSignupToken(token);
          userId = invitePayload.userId;
        } catch {
          return null;
        }
      }
      if (!isObjectId(userId)) return null;

      const user = await context.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          username: true,
          accountStatus: true,
          password: true,
          status: true,
        },
      });
      if (!user || (user.accountStatus && user.accountStatus !== 'active')) return null;

      if (resetPayload) {
        if (!isPasswordResetTokenCurrent(resetPayload, user.password)) return null;
      } else if (user.password || user.status !== INVITE_STATUS_APPROVED) {
        // Invite links only work until the account is set up.
        return null;
      } else if (
        invitePayload &&
        !(await isMemberInviteUsable(context.prisma, invitePayload, user.email))
      ) {
        return null;
      }

      return { _id: user.id, email: user.email, username: user.username };
    },
  },

  Mutation: {
    sendPasswordResetEmail: async (
      _parent: unknown,
      args: { email: string },
      context: GraphQLContext
    ): Promise<boolean> => {
      const email = args.email?.trim() ?? '';
      if (!EMAIL_PATTERN.test(email)) {
        throw new GraphQLError('Invalid email format', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      await enforceRateLimit(
        context.prisma,
        `email:${email.toLowerCase()}`,
        'passwordResetEmail',
        RESET_EMAIL_LIMIT_PER_EMAIL,
        RESET_EMAIL_WINDOW_MS
      );
      // Per visitor only when the server trusts the platform's proxy (TRUST_PROXY).
      // Otherwise every request carries the proxy's address and the limit would
      // apply to the whole site.
      const clientIp = visitorIp(context.req);
      if (clientIp) {
        await enforceRateLimit(
          context.prisma,
          `ip:${clientIp}`,
          'passwordResetEmail',
          RESET_EMAIL_LIMIT_PER_IP,
          RESET_EMAIL_WINDOW_MS
        );
      }

      const user = await context.prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { id: true, email: true, username: true, password: true, accountStatus: true },
      });

      // Only active accounts with a password get a link: an approved invite sets its
      // password through its signup link instead. The response is the same either way,
      // so this can't be used to find out which addresses have accounts.
      if (user?.password && (!user.accountStatus || user.accountStatus === 'active')) {
        const token = generatePasswordResetToken(user.id, user.password);
        const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
        const resetUrl =
          `${clientUrl}/auths/password-reset?token=${encodeURIComponent(token)}` +
          `&username=${encodeURIComponent(user.username)}`;

        // Not awaited, so a known address doesn't answer noticeably slower than an unknown one.
        void sendGridEmail({
          to: user.email,
          templateId: SENDGRID_TEMPLATE_IDS.PASSWORD_RESET,
          dynamicTemplateData: { change_password_url: resetUrl },
        })
          .then((result) => {
            if (!result.success) {
              logger.warn('Password reset email was not sent', { error: result.error });
            }
          })
          .catch((err: unknown) => {
            logger.warn('Password reset email error', {
              error: err instanceof Error ? err.message : String(err),
            });
          });
      }

      return true;
    },

    updateUserPassword: async (
      _parent: unknown,
      args: { username?: string | null; password?: string | null; token?: string | null },
      context: GraphQLContext
    ): Promise<boolean> => {
      const token = args.token?.trim();
      const password = args.password ?? '';
      if (!token) throw invalidResetLink();

      assertPasswordPolicy(password);

      let payload: ReturnType<typeof verifyPasswordResetToken>;
      try {
        payload = verifyPasswordResetToken(token);
      } catch {
        throw invalidResetLink();
      }
      if (!isObjectId(payload.userId)) throw invalidResetLink();

      const user = await context.prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, username: true, password: true, accountStatus: true },
      });
      if (
        !user ||
        (user.accountStatus && user.accountStatus !== 'active') ||
        !isPasswordResetTokenCurrent(payload, user.password)
      ) {
        throw invalidResetLink();
      }

      // The link carries the username for display; if one is sent it must be the token's account.
      const username = args.username?.trim();
      if (username && username !== user.username) throw invalidResetLink();

      // The token decides the account, never the username argument. The write only
      // goes through while the stored hash is still the one the link was issued for,
      // so of two requests with the same link at once only one succeeds (#107).
      // An account without a password may have the field unset, which `null` alone
      // doesn't match on MongoDB.
      const currentHash = user.password
        ? { password: user.password }
        : { OR: [{ password: null }, { password: { isSet: false } }] };
      const updated = await context.prisma.user.updateMany({
        where: { id: user.id, ...currentHash },
        data: { password: await generateHashPassword(password) },
      });
      if (updated.count !== 1) throw invalidResetLink();

      return true;
    },

    updateUser: async (
      _parent: unknown,
      args: { user: UpdateUserInput },
      context: GraphQLContext
    ): Promise<Common.User> => {
      if (!context.user?._id) {
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }

      const input = args.user;
      if (!input?._id) {
        throw new GraphQLError('User id is required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const actorId = context.user._id.toString();
      const targetId = input._id.toString();
      const isOwnProfile = actorId === targetId;
      const isAdmin = context.user.admin === true;

      if (!isOwnProfile && !isAdmin) {
        throw new GraphQLError('Not authorized to update this user', {
          extensions: { code: 'FORBIDDEN' },
        });
      }

      // Admins updating another user may only toggle contributorBadge.
      if (!isOwnProfile && isAdmin) {
        if (input.contributorBadge === undefined || input.contributorBadge === null) {
          throw new GraphQLError('Admins may only update contributorBadge for other users', {
            extensions: { code: 'FORBIDDEN' },
          });
        }

        try {
          const adminUpdated = await context.prisma.user.update({
            where: { id: targetId },
            data: { contributorBadge: Boolean(input.contributorBadge) },
            select: PUBLIC_USER_SELECT,
          });
          return toPublicUser(adminUpdated as PrismaUserRecord);
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
            throw new GraphQLError('User not found', {
              extensions: { code: 'NOT_FOUND' },
            });
          }
          throw err;
        }
      }

      // Unfinished invite accounts (status 1/4, no password) must use completeSignup.
      const targetBeforeUpdate = await context.prisma.user.findUnique({
        where: { id: targetId },
        select: { id: true, email: true, password: true, status: true, username: true },
      });
      if (
        targetBeforeUpdate &&
        !targetBeforeUpdate.password &&
        targetBeforeUpdate.status != null &&
        UNFINISHED_INVITE_STATUSES.has(targetBeforeUpdate.status)
      ) {
        throw new GraphQLError('Pending invite accounts must complete signup via completeSignup', {
          extensions: { code: 'FORBIDDEN' },
        });
      }

      const updates: Prisma.UserUpdateInput = {};

      if (input.name !== undefined && input.name !== null) {
        const name = input.name.trim();
        if (!name) {
          throw new GraphQLError('Name is required', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        if (name.length > 50) {
          throw new GraphQLError('Name must be under 50 characters', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        updates.name = name;
      }

      if (input.username !== undefined && input.username !== null) {
        // Saved in lowercase, like legacy (#748).
        const username = normalizeUsername(input.username);
        // A new username follows the signup rule, so it can't be an email address (#849).
        // Saving the same one again is fine, so members whose older username doesn't fit
        // the rule can still save their other details, unless it holds an `@`: that one
        // has to change (#942).
        const unchanged =
          targetBeforeUpdate?.username != null &&
          normalizeUsername(targetBeforeUpdate.username) === username &&
          !isUnsafeUsername(username);
        if (!unchanged) {
          if (!isValidUsername(username)) {
            throw new GraphQLError(USERNAME_RULE_MESSAGE, {
              extensions: { code: 'BAD_USER_INPUT' },
            });
          }

          const existingUsername = await findUsernameOwner(context.prisma, username, targetId);

          if (existingUsername) {
            throw new GraphQLError('Username already exists!', {
              extensions: { code: 'BAD_USER_INPUT' },
            });
          }
          updates.username = username;
        } else if (targetBeforeUpdate?.username !== username) {
          // Still saved in lowercase, as before (#826).
          updates.username = username;
        }
      }

      // Changing the email isn't offered for now. A client that sends the email back
      // unchanged (edit forms do) still works; a different address is refused.
      if (input.email !== undefined && input.email !== null) {
        const email = input.email.trim().toLowerCase();
        const current = (targetBeforeUpdate?.email ?? '').trim().toLowerCase();
        if (email !== current) {
          throw new GraphQLError("Email addresses can't be changed right now", {
            extensions: { code: 'FORBIDDEN' },
          });
        }
      }

      if (input.password) {
        assertPasswordPolicy(input.password);
        const salt = await bcrypt.genSalt(10);
        updates.password = await bcrypt.hash(input.password, salt);
      }

      // A stolen session alone can't take the account over: changing the password needs
      // the current password (#748). A new password also ends sign-ins made before it,
      // because refresh tokens carry the password's fingerprint.
      if (updates.password !== undefined) {
        await confirmCurrentPassword(
          context,
          actorId,
          targetBeforeUpdate?.password,
          input.currentPassword
        );
      }
      // The avatar only changes through updateUserAvatar, which validates it (#705).

      if (input.bio !== undefined) {
        try {
          updates.bio = normalizeBio(input.bio);
        } catch (err) {
          throw new GraphQLError(err instanceof Error ? err.message : 'Invalid About text', {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
      }

      // TODO: themePreference field doesn't exist in Prisma schema yet.
      // Mongoose silently dropped it (strict mode). To match current behavior,
      // we skip it here. Once P0 (schema migration) is done, uncomment this.
      // if (input.themePreference !== undefined && input.themePreference !== null) {
      //   const theme = input.themePreference.trim();
      //   if (theme !== 'light' && theme !== 'dark') {
      //     throw new GraphQLError('themePreference must be light or dark', {
      //       extensions: { code: 'BAD_USER_INPUT' },
      //     });
      //   }
      //   updates.themePreference = theme;
      // }

      if (input.contributorBadge !== undefined && input.contributorBadge !== null) {
        if (!isAdmin) {
          throw new GraphQLError('Only admins can update contributorBadge', {
            extensions: { code: 'FORBIDDEN' },
          });
        }
        updates.contributorBadge = Boolean(input.contributorBadge);
      }

      if (Object.keys(updates).length === 0) {
        // Same public fields as a save, so members written by the legacy API
        // (no createdAt, etc.) read without errors.
        const current = await context.prisma.user.findUnique({
          where: { id: targetId },
          select: PUBLIC_USER_SELECT,
        });
        if (!current) {
          throw new GraphQLError('User not found', {
            extensions: { code: 'NOT_FOUND' },
          });
        }
        return toPublicUser(current as PrismaUserRecord);
      }

      try {
        const updated = await context.prisma.user.update({
          where: { id: targetId },
          data: updates,
          select: PUBLIC_USER_SELECT,
        });
        return toPublicUser(updated as PrismaUserRecord);
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
          throw new GraphQLError('User not found', {
            extensions: { code: 'NOT_FOUND' },
          });
        }
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          // Race condition: uniqueness check passed, but another request won the race
          const target = (err.meta?.target as string[]) ?? [];
          const field = target.includes('username') ? 'Username' : 'Email address';
          throw new GraphQLError(`${field} already exists!`, {
            extensions: { code: 'BAD_USER_INPUT' },
          });
        }
        throw err;
      }
    },

    updateUserAvatar: async (
      _parent: unknown,
      args: { user_id: string; avatarQualities?: Record<string, unknown> | null },
      context: GraphQLContext
    ): Promise<Common.User> => {
      if (!context.user?._id) {
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }

      const targetId = args.user_id?.toString();
      if (!targetId) {
        throw new GraphQLError('User id is required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      // Members change only their own avatar, the same rule as updateUser.
      const actorId = context.user._id.toString();
      if (actorId !== targetId) {
        throw new GraphQLError('Not authorized to update this avatar', {
          extensions: { code: 'FORBIDDEN' },
        });
      }

      let avatar;
      try {
        avatar = validateAvatarQualities(args.avatarQualities);
      } catch (err) {
        throw new GraphQLError(err instanceof Error ? err.message : 'Invalid avatar', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      // After validation so refused attempts don't use up the hourly budget.
      await enforceRateLimit(
        context.prisma,
        actorId,
        'updateUserAvatar',
        AVATAR_SAVES_PER_HOUR,
        HOUR_IN_MS
      );

      try {
        const updated = await context.prisma.user.update({
          where: { id: targetId },
          data: { avatar: avatar as Prisma.InputJsonValue },
          select: PUBLIC_USER_SELECT,
        });
        return toPublicUser(updated as PrismaUserRecord);
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
          throw new GraphQLError('User not found', {
            extensions: { code: 'NOT_FOUND' },
          });
        }
        throw err;
      }
    },

    reportBot: async (
      _parent: unknown,
      args: { userId: string; reporterId: string },
      context: GraphQLContext
    ): Promise<{ code: string; message: string }> => {
      if (!context?.user?._id) {
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }

      if (!args.userId || !args.reporterId) {
        throw new GraphQLError('User ID and Reporter ID are required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      if (!isObjectId(args.userId) || !isObjectId(args.reporterId)) {
        throw new GraphQLError('Invalid ID format', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const actorId = context.user._id.toString();
      if (actorId !== args.reporterId) {
        throw new GraphQLError('Not authorized to report on behalf of another user', {
          extensions: { code: 'FORBIDDEN' },
        });
      }

      if (args.userId === args.reporterId) {
        throw new GraphQLError('Cannot report yourself as a bot', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const targetUser = await context.prisma.user.findUnique({
        where: { id: args.userId },
        select: { id: true },
      });
      if (!targetUser) {
        throw new GraphQLError('User not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      const existingReport = await context.prisma.botReport.findFirst({
        where: {
          reporterId: args.reporterId,
          userId: args.userId,
        },
        select: { id: true },
      });
      // Reporting someone you already reported is a normal outcome, not a failure, so it is
      // returned (like SUCCESS) instead of thrown. The client shows a neutral message.
      const alreadyReported = {
        code: 'ALREADY_REPORTED',
        message: 'You have already reported this user as a bot',
      };
      if (existingReport) {
        return alreadyReported;
      }

      try {
        await context.prisma.botReport.create({
          data: {
            reporterId: args.reporterId,
            userId: args.userId,
          },
        });
      } catch (err: unknown) {
        // Two requests raced and the unique (reporter, user) index rejected this one.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          return alreadyReported;
        }
        throw err;
      }

      await context.prisma.user.update({
        where: { id: args.userId },
        data: {
          botReports: { increment: 1 },
          lastBotReportDate: new Date(),
        },
        // Legacy accounts have no createdAt, so don't read the whole record back.
        select: { id: true },
      });

      return {
        code: 'SUCCESS',
        message: 'Bot report submitted successfully',
      };
    },

    followUser: async (
      _parent: unknown,
      args: { user_id: string; action: string },
      context: GraphQLContext
    ): Promise<Common.User> => {
      if (!context.user?._id) {
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }

      const actorId = context.user._id.toString();
      const targetId = args.user_id;

      if (!targetId || !isObjectId(targetId)) {
        throw new GraphQLError('Invalid user_id', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      if (actorId === targetId) {
        throw new GraphQLError("Can't follow the same user.", {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const [actor, target] = await Promise.all([
        context.prisma.user.findUnique({
          where: { id: actorId },
          select: {
            id: true,
            name: true,
            username: true,
            followingIds: true,
            accountStatus: true,
          },
        }),
        context.prisma.user.findUnique({
          where: { id: targetId },
          select: { id: true, followerIds: true, accountStatus: true },
        }),
      ]);

      if (!actor || isUnavailableAccount(actor)) {
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }
      if (!target || isUnavailableAccount(target)) {
        throw new GraphQLError('User not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      const follow = args.action === 'follow';
      const actorFollowing = uniqueArrayObjects(actor.followingIds ?? []);
      const targetFollowers = uniqueArrayObjects(target.followerIds ?? []);

      const nextFollowing = follow
        ? uniqueArrayObjects([...actorFollowing, targetId])
        : actorFollowing.filter((id) => id !== targetId);
      const nextFollowers = follow
        ? uniqueArrayObjects([...targetFollowers, actorId])
        : targetFollowers.filter((id) => id !== actorId);

      await Promise.all([
        context.prisma.user.update({
          where: { id: actorId },
          data: { followingIds: nextFollowing },
          select: { id: true },
        }),
        context.prisma.user.update({
          where: { id: targetId },
          data: { followerIds: nextFollowers },
          select: { id: true },
        }),
      ]);

      if (follow) {
        const alreadyNotified = await context.prisma.notification.findFirst({
          where: {
            userId: targetId,
            userIdBy: actorId,
            notificationType: 'FOLLOW',
          },
          select: { id: true },
        });
        if (!alreadyNotified) {
          const labelName = actor.name?.trim() || actor.username;
          await addNotification(context.prisma, {
            userId: targetId,
            userIdBy: actorId,
            notificationType: 'FOLLOW',
            label: `${labelName} has started following you.`,
          });
        }
      }

      const updatedActor = await context.prisma.user.findUniqueOrThrow({
        where: { id: actorId },
        select: PUBLIC_USER_SELECT,
      });
      return toPublicUser(updatedActor as PrismaUserRecord);
    },

    reportUser: async (
      _parent: unknown,
      args: { reportUserInput: Common.ReportUserInput },
      context: GraphQLContext
    ): Promise<{ code: string; message: string }> => {
      if (!context.user?._id) {
        throw new GraphQLError('Authentication required', {
          extensions: { code: 'UNAUTHENTICATED' },
        });
      }

      const reporterId = context.user._id.toString();
      const input = args.reportUserInput;
      const reportedUserId = input?._reportedUserId;

      if (!reportedUserId || !isObjectId(reportedUserId)) {
        throw new GraphQLError('Valid reported user id is required', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      if (reporterId === reportedUserId) {
        throw new GraphQLError('Cannot report yourself', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      if (!input.reason || !isReportReason(input.reason)) {
        throw new GraphQLError('Invalid report reason', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const severityRaw = input.severity?.trim() || 'medium';
      if (!isReportSeverity(severityRaw)) {
        throw new GraphQLError('Invalid report severity', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const reportedUser = await context.prisma.user.findUnique({
        where: { id: reportedUserId },
        select: { id: true },
      });
      if (!reportedUser) {
        throw new GraphQLError('User not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }

      const existingReport = await context.prisma.userReport.findFirst({
        where: {
          reporterId,
          reportedUserId,
          status: { in: [ReportStatus.pending, ReportStatus.reviewed] },
        },
        select: { id: true },
      });
      if (existingReport) {
        throw new GraphQLError('You have already reported this user', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      await context.prisma.userReport.create({
        data: {
          reporterId,
          reportedUserId,
          reason: input.reason,
          description: input.description?.trim() || undefined,
          severity: severityRaw,
          status: ReportStatus.pending,
        },
        select: { id: true },
      });

      // Fire-and-forget: reputation must not block the report response.
      void calculateUserReputation(context.prisma, reportedUserId).catch((err: unknown) => {
        logger.warn('reportUser: reputation recalculation failed', {
          reportedUserId,
          error: err instanceof Error ? err.message : String(err),
        });
      });

      return {
        code: 'SUCCESS',
        message: 'User report submitted successfully',
      };
    },

    disableUser: async (
      _parent: unknown,
      args: { userId: string },
      context: GraphQLContext
    ): Promise<Common.User> => {
      requireRole(context, 'moderator');
      if (!args.userId || !isObjectId(args.userId)) {
        throw new GraphQLError('Invalid userId', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const existing = await context.prisma.user.findUnique({
        where: { id: args.userId },
        select: STAFF_TARGET_SELECT,
      });
      if (!existing) {
        throw new GraphQLError('User not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }
      if (existing.isAdmin) {
        throw new GraphQLError('Cannot disable admin accounts', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      if (existing.accountStatus === 'deletion_in_progress') {
        throw new GraphQLError('Cannot disable an account pending deletion', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      refuseStaffTargetForModerator(context, existing);

      // Conditional write: only a non-deletion account can be disabled, and the
      // status check must be part of the write to close the race with deletion.
      // Prisma's `not` skips records with no accountStatus (older accounts), so use
      // Mongo's `$ne`, which matches them.
      const claimed = (await context.prisma.$runCommandRaw({
        update: 'users',
        updates: [
          {
            q: { _id: { $oid: args.userId }, accountStatus: { $ne: 'deletion_in_progress' } },
            u: {
              $set: { accountStatus: 'disabled', updatedAt: { $date: new Date().toISOString() } },
            },
          },
        ],
      })) as { n?: number };
      if (claimed.n !== 1) {
        throw new GraphQLError('Cannot disable an account pending deletion', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      const updated = await context.prisma.user.findUnique({
        where: { id: args.userId },
        select: ADMIN_USER_STATUS_SELECT,
      });
      if (!updated) {
        throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
      }
      await recordStaffAction(context, 'user_disabled', args.userId);
      return toPublicUser(updated as PrismaUserRecord);
    },

    enableUser: async (
      _parent: unknown,
      args: { userId: string },
      context: GraphQLContext
    ): Promise<Common.User> => {
      requireRole(context, 'moderator');
      if (!args.userId || !isObjectId(args.userId)) {
        throw new GraphQLError('Invalid userId', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      const existing = await context.prisma.user.findUnique({
        where: { id: args.userId },
        select: STAFF_TARGET_SELECT,
      });
      if (!existing) {
        throw new GraphQLError('User not found', {
          extensions: { code: 'NOT_FOUND' },
        });
      }
      refuseStaffTargetForModerator(context, existing);

      // Conditional write: only a disabled account may be reactivated. The status
      // check is part of the write to close the race with deletion setting
      // deletion_in_progress between read and write.
      //
      // Known gap (#819): in 2.0 a member's emailed deletion request is handled by staff
      // closing the account with disableUser, so those accounts are `disabled`, not
      // `deletion_in_progress`, and this write can still reopen them. Nothing in this
      // codebase sets deletion_in_progress yet; closing this gap is tracked in #819 so
      // that the guard and the operator runbook change together.
      const claimed = await context.prisma.user.updateMany({
        where: { id: args.userId, accountStatus: 'disabled' },
        data: { accountStatus: 'active' },
      });
      if (claimed.count !== 1) {
        throw new GraphQLError('Only disabled accounts can be re-enabled', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      const updated = await context.prisma.user.findUnique({
        where: { id: args.userId },
        select: ADMIN_USER_STATUS_SELECT,
      });
      if (!updated) {
        throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
      }
      await recordStaffAction(context, 'user_enabled', args.userId);
      return toPublicUser(updated as PrismaUserRecord);
    },
  },
  User: {
    // Legacy users have no embedded reputation, so a profile reads the stored
    // row or calculates one. Only runs when a query selects the field.
    reputation: async (
      parent: Common.User,
      _args: unknown,
      context: GraphQLContext
    ): Promise<Common.Reputation | null> =>
      parent.reputation ?? loadUserReputation(context.prisma, parent._id),
  },
};
