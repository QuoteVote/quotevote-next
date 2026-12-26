jest.mock('~/data/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

jest.mock('~/data/utils/rateLimiter', () => ({
  checkRateLimit: jest.fn().mockResolvedValue(true),
  resetRateLimit: jest.fn().mockResolvedValue(undefined),
}));

import { AccountStatus } from '@prisma/client';
import { chatResolver } from '~/data/resolvers/chatResolver';
import { postsResolver } from '~/data/resolvers/postsResolver';
import { quoteResolver } from '~/data/resolvers/quoteResolver';
import { userResolver } from '~/data/resolvers/userResolver';
import { voteResolver } from '~/data/resolvers/voteResolver';
import { loadRoomViews } from '~/data/resolvers/utils/chatRooms';
import { attachMessageAuthors } from '~/data/resolvers/utils/messages';
import { DELETED_MESSAGE_TEXT } from '~/data/resolvers/utils/messageWrites';
import {
  generatePasswordResetToken,
  isPasswordResetTokenCurrent,
  verifyPasswordResetToken,
} from '~/data/utils/authentication';
import { checkRestoreTarget } from '~/data/utils/databaseBackup';
import { normalizeVotedBy } from '~/data/utils/postPrismaMapper';
import { findUsernameOwner } from '~/data/utils/usernames';
import { SESSION_CLOSE_CODE, watchSession } from '~/data/utils/wsSession';
import type { GraphQLContext } from '~/types/graphql';
import {
  CONDITIONAL_QUARANTINE_APPROVED,
  D7_ORDINARY_MAX_DAYS,
  D7_PRELIMINARY_SCREENING_DAYS,
  SYNTHETIC_BASE_UTC,
  SYNTHETIC_IDS,
  buildD7TimelineFixtures,
  buildSyntheticMessagingAndSocial,
  buildSyntheticPublicContent,
  buildSyntheticUsers,
  earliestOrdinaryExpiry,
  elapsedDaysFrom,
} from '../helpers/accountDeletionFixtures';

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

function makeContext(overrides: {
  userId?: string | null;
  user?: GraphQLContext['user'];
  prisma?: Record<string, unknown>;
}): GraphQLContext {
  return {
    userId: overrides.userId ?? null,
    user: overrides.user ?? null,
    requestId: 'synth-qa-req',
    req: {} as GraphQLContext['req'],
    res: {} as GraphQLContext['res'],
    pubsub: {
      publish: jest.fn().mockResolvedValue(undefined),
    } as unknown as GraphQLContext['pubsub'],
    prisma: (overrides.prisma ?? {}) as unknown as GraphQLContext['prisma'],
  };
}

/**
 * Baseline tests marked "verified gap" (QA-AUTH-01, QA-ID-01, QA-AUTH-07,
 * QA-PUB-02, QA-DM-02) pin today's behavior on `main` (9134452d). Each Stage B
 * implementation PR that closes one of those gaps is expected to flip the
 * corresponding test rather than treat the failure as a regression. See
 * `docs/backend/account-deletion-qa.md` for the full mapping.
 */
describe('Stage A account deletion QA baseline (#576 / #821)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Synthetic and legacy-shaped fixtures integrity', () => {
    it('uses only valid synthetic ObjectIds and .invalid emails with zero real PII', () => {
      const users = buildSyntheticUsers();
      const content = buildSyntheticPublicContent();
      const social = buildSyntheticMessagingAndSocial();

      for (const id of Object.values(SYNTHETIC_IDS)) {
        expect(id).toMatch(OBJECT_ID_RE);
      }
      expect(users.activeMember.email).toMatch(/@example\.invalid$/);
      expect(users.disabledMember.email).toMatch(/@example\.invalid$/);
      expect(users.legacyMemberRaw.email).toMatch(/@example\.invalid$/);
      expect(users.unfinishedSignup.email).toMatch(/@example\.invalid$/);
      expect(users.reRegisteredWithSameEmail.email).toBe(users.activeMember.email);
      expect(users.reRegisteredWithSameEmail.id).not.toBe(users.activeMember.id);

      // Legacy post votedBy objects remain readable via normalizeVotedBy.
      expect(normalizeVotedBy(content.legacyPostRaw.votedBy)).toEqual([
        SYNTHETIC_IDS.departingMember,
      ]);
      expect(social.legacyDmRoom.isDirect).toBe(false);
      expect(social.legacyDmRoom.messageType).toBe('USER');
      expect(social.legacyDirectMessageCollectionDoc.userId).toBe(SYNTHETIC_IDS.legacyMember);
    });
  });

  describe('D1 & D9 baseline — AccountStatus, legacy users, and identifier reuse', () => {
    // Maps to QA-AUTH-01 in docs/backend/account-deletion-qa.md
    it('defines no deleted or deletion_in_progress member state in AccountStatus yet (verified gap)', () => {
      const statuses = Object.values(AccountStatus) as string[];
      expect(statuses).toEqual(['active', 'disabled', 'suspended', 'pending']);
      expect(statuses).not.toContain('deleted');
      expect(statuses).not.toContain('deletion_in_progress');
    });

    it('hides disabled accounts on Query.user while treating legacy missing accountStatus as active', async () => {
      const users = buildSyntheticUsers();
      const findFirst = jest
        .fn()
        .mockResolvedValueOnce({
          id: users.disabledMember.id,
          username: users.disabledMember.username,
          name: users.disabledMember.name,
          avatar: null,
          bio: null,
          contributorBadge: false,
          upvotes: 0,
          downvotes: 0,
          followingIds: [],
          followerIds: [],
          reputation: null,
          accountStatus: 'disabled',
        })
        .mockResolvedValueOnce({
          id: SYNTHETIC_IDS.legacyMember,
          username: users.legacyMemberRaw.username,
          name: users.legacyMemberRaw.name,
          avatar: null,
          bio: null,
          contributorBadge: false,
          upvotes: 0,
          downvotes: 0,
          followingIds: [SYNTHETIC_IDS.survivingParticipant],
          followerIds: [SYNTHETIC_IDS.survivingParticipant],
          reputation: null,
          accountStatus: undefined,
        });

      const ctx = makeContext({ prisma: { user: { findFirst } } });

      // Disabled user returns null (not "Deleted member" placeholder).
      await expect(
        userResolver.Query.user(null, { user_id: users.disabledMember.id }, ctx)
      ).resolves.toBeNull();

      // Legacy user lacking accountStatus still resolves as active.
      const legacyPublic = await userResolver.Query.user(
        null,
        { user_id: SYNTHETIC_IDS.legacyMember },
        ctx
      );
      expect(legacyPublic?._id).toBe(SYNTHETIC_IDS.legacyMember);
      expect(legacyPublic?.username).toBe('synth_legacy');
    });

    // Maps to QA-ID-01 in docs/backend/account-deletion-qa.md
    it('checks only live User rows in findUsernameOwner — former handles are not reserved yet (verified gap)', async () => {
      const findFirst = jest.fn().mockResolvedValue(null);
      const owner = await findUsernameOwner({ user: { findFirst } } as never, '  Synth_Departing ');

      expect(owner).toBeNull();
      expect(findFirst).toHaveBeenCalledTimes(1);
      expect(findFirst).toHaveBeenCalledWith({
        where: { username: { equals: 'synth_departing', mode: 'insensitive' } },
        select: { id: true },
      });
    });
  });

  describe('D2 baseline — Single-use token precedent and enableUser reversal risk', () => {
    it('supports password-fingerprint single-use invalidation for reset tokens as D2 design precedent', () => {
      const users = buildSyntheticUsers();
      const token = generatePasswordResetToken(users.activeMember.id, users.activeMember.password);
      const verified = verifyPasswordResetToken(token);

      expect(isPasswordResetTokenCurrent(verified, users.activeMember.password)).toBe(true);
      expect(
        isPasswordResetTokenCurrent(verified, '$2b$10$syntheticRotatedHash00000000000000000000000')
      ).toBe(false);
    });

    // Maps to QA-AUTH-07 in docs/backend/account-deletion-qa.md
    it('allows moderator enableUser to set accountStatus back to active without checking deletion state (verified gap)', async () => {
      const update = jest.fn().mockResolvedValue({
        id: SYNTHETIC_IDS.departingMember,
        username: 'synth_departing',
        name: 'Synthetic Departing',
        avatar: null,
        bio: null,
        contributorBadge: false,
        upvotes: 0,
        downvotes: 0,
        followingIds: [],
        followerIds: [],
        reputation: null,
        accountStatus: 'active',
        isAdmin: false,
      });
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: SYNTHETIC_IDS.departingMember,
            isAdmin: false,
            isModerator: false,
            isInviteApprover: false,
          }),
          update,
        },
        staffAction: { create: jest.fn().mockResolvedValue({ id: 'sa-1' }) },
      };
      const ctx = makeContext({
        userId: SYNTHETIC_IDS.moderatorActor,
        user: { _id: SYNTHETIC_IDS.moderatorActor, isModerator: true } as GraphQLContext['user'],
        prisma,
      });

      const res = await userResolver.Mutation.enableUser(
        null,
        { userId: SYNTHETIC_IDS.departingMember },
        ctx
      );
      expect(res.accountStatus).toBe('active');
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: SYNTHETIC_IDS.departingMember },
          data: { accountStatus: 'active' },
        })
      );
    });
  });

  describe('D3 & D4 baseline — Deleted post closure, chat read-only, votes, and quotes', () => {
    // Maps to QA-PUB-02 in docs/backend/account-deletion-qa.md
    it('returns null on Query.post for deleted posts rather than a stable placeholder (verified gap)', async () => {
      const content = buildSyntheticPublicContent();
      const ctx = makeContext({
        prisma: { post: { findUnique: jest.fn().mockResolvedValue(content.deletedPost) } },
      });

      await expect(
        postsResolver.Query.post(null, { postId: content.deletedPost.id }, ctx)
      ).resolves.toBeNull();
    });

    it('blocks new chat messages on a deleted post while letting the author delete earlier messages (D4 verified)', async () => {
      const social = buildSyntheticMessagingAndSocial();

      const postChatMessage = {
        id: SYNTHETIC_IDS.deletedPostChatMsg,
        messageRoomId: social.postChatRoom.id,
        userId: SYNTHETIC_IDS.departingMember,
        userName: 'Synthetic Departing',
        title: null,
        text: 'Earlier comment in post chat.',
        type: 'POST',
        mutationType: null,
        deleted: false,
        readBy: [],
        readByDetailed: [],
        deliveredTo: [],
        created: new Date(SYNTHETIC_BASE_UTC),
      };

      const prisma = {
        messageRoom: {
          findUnique: jest.fn().mockResolvedValue(social.postChatRoom),
        },
        post: {
          findUnique: jest.fn().mockResolvedValue({ deleted: true }),
        },
        message: {
          findUnique: jest.fn().mockResolvedValue(postChatMessage),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        user: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: SYNTHETIC_IDS.departingMember,
              name: 'Synthetic Departing',
              username: 'synth_departing',
              avatar: null,
              bio: null,
              contributorBadge: false,
              upvotes: 0,
              downvotes: 0,
              followingIds: [],
              followerIds: [],
              reputation: null,
            },
          ]),
        },
      };

      const ctx = makeContext({
        userId: SYNTHETIC_IDS.departingMember,
        user: { _id: SYNTHETIC_IDS.departingMember } as GraphQLContext['user'],
        prisma,
      });

      // New participation is forbidden once the post is deleted.
      await expect(
        chatResolver.Mutation.createMessage(
          null,
          { message: { messageRoomId: social.postChatRoom.id, text: 'New reply after deletion' } },
          ctx
        )
      ).rejects.toThrow("This post's chat is read-only");

      // Author can still delete their own earlier chat message and publish tombstone text.
      const deleted = await chatResolver.Mutation.deleteMessage(
        null,
        { messageId: postChatMessage.id },
        ctx
      );
      expect(deleted).toEqual({ _id: postChatMessage.id });
      expect(prisma.message.updateMany).toHaveBeenCalledWith({
        where: { id: postChatMessage.id },
        data: { deleted: true },
      });
      expect(ctx.pubsub.publish).toHaveBeenCalledWith(
        'MESSAGE_DELETED',
        expect.objectContaining({
          message: expect.objectContaining({
            text: DELETED_MESSAGE_TEXT,
            mutation_type: 'DELETED',
            readBy: [],
          }),
        })
      );
    });

    it('rejects new votes on a deleted post while still allowing explicit vote withdrawal (D3/D4 verified)', async () => {
      const content = buildSyntheticPublicContent();
      const prisma = {
        post: {
          findUnique: jest.fn().mockResolvedValue(content.deletedPost),
        },
        vote: {
          findUnique: jest.fn().mockResolvedValue({
            id: content.liveVote.id,
            userId: content.liveVote.userId,
            postId: content.liveVote.postId,
            type: content.liveVote.type,
            deleted: false,
          }),
          findRaw: jest.fn().mockResolvedValue([]),
        },
        $runCommandRaw: jest.fn().mockResolvedValue({ ok: 1, n: 1, nModified: 1 }),
        $transaction: jest.fn(),
      };
      prisma.$transaction.mockImplementation((fn: (tx: unknown) => Promise<unknown>) => fn(prisma));

      const ctx = makeContext({
        userId: SYNTHETIC_IDS.survivingParticipant,
        user: { _id: SYNTHETIC_IDS.survivingParticipant, admin: false } as GraphQLContext['user'],
        prisma,
      });

      // New vote rejected when post.deleted === true.
      await expect(
        voteResolver.Mutation.addVote(
          null,
          {
            vote: {
              postId: content.deletedPost.id,
              type: 'up',
              tags: '#agree',
              startWordIndex: 0,
              endWordIndex: 5,
            },
          },
          ctx
        )
      ).rejects.toThrow('Post not found');

      // Explicit withdrawal still succeeds on the closed/deleted post and decrements upvotes.
      const res = await voteResolver.Mutation.deleteVote(
        null,
        { voteId: content.liveVote.id },
        ctx
      );
      expect(res).toEqual({ _id: content.liveVote.id });
      expect(prisma.$runCommandRaw).toHaveBeenCalledWith(
        expect.objectContaining({
          update: 'votes',
          updates: [
            expect.objectContaining({
              u: expect.objectContaining({ $set: { deleted: true } }),
            }),
          ],
        })
      );
      const postUpdateCall = prisma.$runCommandRaw.mock.calls.find(
        ([arg]) => (arg as { update?: string }).update === 'posts'
      )?.[0] as {
        updates: { u: { $set: { upvotes: { $max: [number, { $add: unknown[] }] } } }[] }[];
      };
      expect(postUpdateCall.updates[0].u[0].$set.upvotes.$max[1].$add[1]).toBe(-1);
    });

    it('keeps independent Quote artifacts readable even when quoted field is missing or source author is absent', async () => {
      const content = buildSyntheticPublicContent();
      const ctx = makeContext({
        prisma: {
          quote: {
            findRaw: jest
              .fn()
              .mockResolvedValue([
                { _id: { $oid: content.independentQuote.id } },
                { _id: { $oid: content.legacyQuote.id } },
              ]),
            findMany: jest.fn().mockResolvedValue([content.independentQuote, content.legacyQuote]),
          },
          user: { findMany: jest.fn().mockResolvedValue([]) },
        },
      });

      const quotes = await quoteResolver.Query.latestQuotes(null, { limit: 10 }, ctx);
      expect(quotes).toHaveLength(2);
      expect(quotes[0].postId).toBe(content.deletedPost.id);
      expect(quotes[1].quoted).toBeUndefined();
      // Current mapper leaves author null when user row is absent (no "Deleted member" stub yet).
      expect(quotes[0].user).toBeNull();
    });
  });

  describe('D5 & D6 baseline — Direct messages, legacy DM rooms, and attribution leaks', () => {
    it('forbids deleting direct messages (D5 verified) and reads legacy isDirect=false DM rooms', async () => {
      const social = buildSyntheticMessagingAndSocial();
      const legacyMsg = {
        id: SYNTHETIC_IDS.legacyDmMsg,
        messageRoomId: social.legacyDmRoom.id,
        userId: SYNTHETIC_IDS.legacyMember,
        userName: 'Synthetic Legacy',
        title: null,
        text: 'Legacy DM message without deleted field.',
        type: 'USER',
        mutationType: null,
        deleted: null,
        readBy: [],
        readByDetailed: [],
        deliveredTo: [],
        created: new Date(SYNTHETIC_BASE_UTC),
      };

      const prisma = {
        message: {
          findUnique: jest.fn().mockResolvedValue(legacyMsg),
          findMany: jest.fn().mockResolvedValue([legacyMsg]),
        },
        messageRoom: {
          findUnique: jest.fn().mockResolvedValue(social.legacyDmRoom),
        },
        user: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      };

      const ctx = makeContext({
        userId: SYNTHETIC_IDS.legacyMember,
        user: { _id: SYNTHETIC_IDS.legacyMember } as GraphQLContext['user'],
        prisma,
      });

      await expect(
        chatResolver.Mutation.deleteMessage(null, { messageId: legacyMsg.id }, ctx)
      ).rejects.toThrow("Direct messages can't be deleted");

      // Survivor still reads legacy DM room history; current fallback emits 'Unknown User'.
      const survivorCtx = makeContext({ userId: SYNTHETIC_IDS.survivingParticipant, prisma });
      const history = await chatResolver.Query.messages(
        null,
        { messageRoomId: social.legacyDmRoom.id },
        survivorCtx
      );
      expect(history).toHaveLength(1);
      expect(history[0].text).toBe('Legacy DM message without deleted field.');
      expect(history[0].userName).toBe('Unknown User');
    });

    // Maps to QA-DM-02 in docs/backend/account-deletion-qa.md
    it('exposes Unknown User fallback and cached Message.userName in loadRoomViews when sender row is missing (verified gap)', async () => {
      const social = buildSyntheticMessagingAndSocial();
      const prisma = {
        user: { findMany: jest.fn().mockResolvedValue([]) },
        post: { findMany: jest.fn().mockResolvedValue([]) },
        message: {
          findMany: jest
            .fn()
            .mockResolvedValueOnce([]) // unread
            .mockResolvedValueOnce([social.dmMessageWithCachedUserName]), // lastRows
          groupBy: jest.fn().mockResolvedValue([
            {
              messageRoomId: social.modernDmRoom.id,
              _max: { created: new Date(SYNTHETIC_BASE_UTC) },
            },
          ]),
        },
      };

      const views = await loadRoomViews(
        prisma as never,
        [social.modernDmRoom],
        SYNTHETIC_IDS.survivingParticipant
      );

      expect(views).toHaveLength(1);
      // Documents current baseline gap vs. D5 "Deleted member":
      expect(views[0].title).toBe('Unknown User');
      expect(views[0].lastMessage?.userName).toBe('Synthetic Departing');

      const attached = await attachMessageAuthors(
        prisma as never,
        [
          {
            _id: social.dmMessageWithCachedUserName.id,
            messageRoomId: social.modernDmRoom.id,
            userId: SYNTHETIC_IDS.departingMember,
            text: social.dmMessageWithCachedUserName.text,
            created: social.dmMessageWithCachedUserName.created,
          },
        ],
        'USER'
      );
      expect(attached[0].userName).toBe('Unknown User');
    });

    // Maps to QA-DM-02 in docs/backend/account-deletion-qa.md
    it('allows createMessage by componentId=disabledUserId because recipient accountStatus is not checked (verified gap)', async () => {
      const users = buildSyntheticUsers();
      const social = buildSyntheticMessagingAndSocial();
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({ id: users.disabledMember.id }),
          findMany: jest.fn().mockResolvedValue([]),
        },
        userBlock: { findMany: jest.fn().mockResolvedValue([]) },
        messageRoom: {
          findFirst: jest.fn().mockResolvedValue(social.modernDmRoom),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        typing: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
        message: {
          create: jest.fn().mockResolvedValue({
            ...social.dmMessageWithCachedUserName,
            userId: SYNTHETIC_IDS.departingMember,
            text: 'Sent to disabled recipient',
          }),
        },
      };

      const ctx = makeContext({
        userId: SYNTHETIC_IDS.departingMember,
        user: { _id: SYNTHETIC_IDS.departingMember } as GraphQLContext['user'],
        prisma,
      });

      const created = await chatResolver.Mutation.createMessage(
        null,
        {
          message: {
            componentId: users.disabledMember.id,
            type: 'USER',
            text: 'Sent to disabled recipient',
          },
        },
        ctx
      );
      expect(created.text).toBe('Sent to disabled recipient');
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: users.disabledMember.id },
        select: { id: true },
      });
    });
  });

  describe('D7 (2026-12-16) synthetic timeline & quarantine-gate invariants', () => {
    it('evaluates 14-day screening and 30-day ordinary caps by exact elapsed UTC time on days 0/8/14/15/29/30', () => {
      const d7 = buildD7TimelineFixtures(SYNTHETIC_BASE_UTC, -5);

      expect(CONDITIONAL_QUARANTINE_APPROVED).toBe(false);
      expect(d7.quarantineFeatureEnabled).toBe(false);

      // Exact 14 * 24h and 30 * 24h UTC timestamps (not calendar midnight).
      expect(d7.screeningDeadlineAt.toISOString()).toBe('2026-12-15T10:15:30.000Z');
      expect(d7.ordinaryAuthMaxAt.toISOString()).toBe('2026-12-31T10:15:30.000Z');
      expect(d7.contentDeletedAt.toISOString()).toBe('2026-11-26T10:15:30.000Z');
      expect(d7.itemQuarantineMaxAt.toISOString()).toBe('2026-12-26T10:15:30.000Z');

      // Overlapping clocks take earliest ordinary expiry without pooling windows.
      expect(d7.timelineChecks[0].effectiveEarliestCap).toEqual(d7.itemQuarantineMaxAt);
      expect(
        earliestOrdinaryExpiry(
          elapsedDaysFrom(SYNTHETIC_BASE_UTC, D7_ORDINARY_MAX_DAYS),
          elapsedDaysFrom(SYNTHETIC_BASE_UTC, D7_PRELIMINARY_SCREENING_DAYS)
        )
      ).toEqual(d7.screeningDeadlineAt);

      const byDay = Object.fromEntries(d7.timelineChecks.map((c) => [c.dayOffset, c]));
      expect(byDay[0].authScreeningActive).toBe(true);
      expect(byDay[8].authScreeningActive).toBe(true);
      // Day 14 exact boundary expires preliminary screening; day 15 has no renewed screening hold.
      expect(byDay[14].authScreeningActive).toBe(false);
      expect(byDay[15].authScreeningActive).toBe(false);
      expect(byDay[15].authQualifiedCapActive).toBe(true);
      expect(byDay[29].authQualifiedCapActive).toBe(true);
      expect(byDay[30].authQualifiedCapActive).toBe(false);
    });
  });

  describe('D8 & Infrastructure baseline — WebSocket error behavior and backup restore target guard', () => {
    // Maps to QA-AUTH-07 in docs/backend/account-deletion-qa.md
    it('leaves WebSocket open when accountStillActive lookup rejects (verified fail-open gap)', async () => {
      jest.useFakeTimers();
      const socket = {
        close: jest.fn(),
        once: jest.fn(),
      };
      const accountStillActive = jest
        .fn()
        .mockRejectedValueOnce(new Error('transient db outage'))
        .mockResolvedValueOnce(false);

      watchSession(socket, {
        token: 'not-a-jwt-no-exp',
        userId: SYNTHETIC_IDS.departingMember,
        accountStillActive,
        checkIntervalMs: 1000,
      });

      await jest.advanceTimersByTimeAsync(1000);
      expect(socket.close).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(1000);
      expect(socket.close).toHaveBeenCalledWith(SESSION_CLOSE_CODE, 'Account unavailable');
      jest.useRealTimers();
    });

    it('blocks restoring backups into source, live, or non-empty databases (verified preflight guard)', () => {
      expect(
        checkRestoreTarget({
          targetUrl: 'mongodb://localhost:27017/quotevote_prod',
          sourceDatabase: 'quotevote_prod',
          targetCollections: [],
        })
      ).toContain('Refusing to restore into "quotevote_prod"');

      expect(
        checkRestoreTarget({
          targetUrl: 'mongodb://localhost:27017/quotevote_restore_sandbox',
          sourceDatabase: 'quotevote_prod',
          liveUrl: 'mongodb://localhost:27017/quotevote_restore_sandbox',
          targetCollections: [],
        })
      ).toContain('live database');

      expect(
        checkRestoreTarget({
          targetUrl: 'mongodb://localhost:27017/quotevote_restore_sandbox',
          sourceDatabase: 'quotevote_prod',
          targetCollections: ['users'],
        })
      ).toContain('already has 1 collection(s)');

      expect(
        checkRestoreTarget({
          targetUrl: 'mongodb://localhost:27017/quotevote_restore_sandbox',
          sourceDatabase: 'quotevote_prod',
          targetCollections: ['system.indexes'],
        })
      ).toBeNull();
    });
  });
});
