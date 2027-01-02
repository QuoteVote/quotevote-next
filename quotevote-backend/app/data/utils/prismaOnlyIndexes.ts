import type { ModelIndexSource } from '~/types/modelIndexes';

/**
 * The indexes of the eight collections the live database got from the Mongoose models (#169),
 * with the same keys, options and order, so an existing database has nothing to build. They
 * differ from the `@@index` entries in `prisma/schema`. Unnamed ones get MongoDB's default
 * name, as before. The unique ones have no duplicate check here, so `pnpm db:unique-indexes`
 * runs first at the switch.
 */
export const MODEL_INDEXES: ModelIndexSource[] = [
  {
    collection: 'messages',
    indexes: [
      [{ messageRoomId: 1, created: -1 }, {}],
      [{ userId: 1 }, {}],
    ],
  },
  {
    collection: 'posts',
    indexes: [
      [{ title: 'text', text: 'text' }, {}],
      [{ featuredSlot: 1 }, { unique: true, sparse: true }],
      [{ featuredSlot: 1, created: -1 }, {}],
      [{ featuredSlot: 1, pointTimestamp: -1 }, {}],
      [{ featuredSlot: 1, userId: 1 }, {}],
      [{ featuredSlot: 1, groupId: 1 }, {}],
      [{ featuredSlot: 1, deleted: 1 }, {}],
      [{ featuredSlot: 1, approved: 1 }, {}],
      [{ userId: 1, featuredSlot: 1 }, {}],
      [{ groupId: 1, featuredSlot: 1 }, {}],
    ],
  },
  {
    collection: 'users',
    indexes: [
      [{ username: 1 }, { unique: true }],
      [{ email: 1 }, { unique: true }],
      [{ accountStatus: 1 }, {}],
      [{ botReports: -1, lastBotReportDate: -1 }, {}],
    ],
  },
  {
    // Only the roster migration reads it, but its indexes stay until that has run (#183).
    collection: 'rosters',
    indexes: [
      [{ userId: 1 }, {}],
      [{ buddyId: 1 }, {}],
      [{ userId: 1, buddyId: 1 }, { unique: true }],
      [{ userId: 1, status: 1 }, {}],
    ],
  },
  {
    collection: 'votes',
    indexes: [
      [{ content: 'text' }, {}],
      [{ postId: 1 }, {}],
      [{ userId: 1 }, {}],
      [{ postId: 1, userId: 1 }, {}],
    ],
  },
  {
    collection: 'messagerooms',
    indexes: [
      [{ users: 1, lastActivity: -1 }, {}],
      [{ postId: 1 }, {}],
    ],
  },
  {
    collection: 'presences',
    indexes: [
      [{ userId: 1 }, { unique: true }],
      [{ status: 1 }, {}],
      [{ lastHeartbeat: 1 }, {}],
    ],
  },
  {
    collection: 'typings',
    indexes: [
      [{ messageRoomId: 1 }, {}],
      [{ messageRoomId: 1, userId: 1 }, { unique: true }],
      [{ expiresAt: 1 }, { expireAfterSeconds: 0 }],
    ],
  },
];

/**
 * Indexes the Prisma schema declares with `@@index` on collections that have no Mongoose
 * model. `pnpm db:unique-indexes` builds only the unique indexes, so without this list these
 * were never built at the switch.
 *
 * Prisma's runtime metadata doesn't include `@@index`, and the deployed backend has no
 * schema files, so they're listed here. `__tests__/unit/utils/prismaOnlyIndexes.test.ts`
 * fails when this list and `prisma/schema` disagree. Names follow Prisma's own
 * (`<collection>_<stored fields>_idx`, #747), so Prisma sees them as the indexes it declares.
 */
export const PRISMA_ONLY_INDEXES: ModelIndexSource[] = [
  {
    collection: 'buddyrelationships',
    indexes: [
      [{ requesterId: 1, status: 1 }, { name: 'buddyrelationships_requesterId_status_idx' }],
      [{ recipientId: 1, status: 1 }, { name: 'buddyrelationships_recipientId_status_idx' }],
    ],
  },
  {
    collection: 'directmessages',
    indexes: [
      [{ userId: 1 }, { name: 'directmessages_userId_idx' }],
      [{ created: 1 }, { name: 'directmessages_created_idx' }],
    ],
  },
  {
    collection: 'newsletter_subscribers',
    indexes: [
      [{ confirmTokenHash: 1 }, { name: 'newsletter_subscribers_confirmTokenHash_idx' }],
      [{ status: 1 }, { name: 'newsletter_subscribers_status_idx' }],
    ],
  },
  {
    collection: 'staff_actions',
    indexes: [[{ createdAt: 1 }, { name: 'staff_actions_createdAt_idx' }]],
  },
  {
    collection: 'terms_acceptances',
    indexes: [[{ userId: 1 }, { name: 'terms_acceptances_userId_idx' }]],
  },
  {
    collection: 'userblocks',
    indexes: [[{ blockedUserId: 1 }, { name: 'userblocks_blockedUserId_idx' }]],
  },
];

/**
 * Indexes that delete expired records, which `prisma/schema` can't declare. Newsletter
 * signups nobody confirmed go once their link expires (#945). The filter keeps confirmed
 * addresses, and unsubscribed ones, which must stay so they are never emailed.
 */
export const TTL_INDEXES: ModelIndexSource[] = [
  {
    collection: 'newsletter_subscribers',
    indexes: [
      [
        { confirmExpiresAt: 1 },
        {
          name: 'newsletter_subscribers_pending_expiry',
          expireAfterSeconds: 0,
          partialFilterExpression: { status: 'pending' },
        },
      ],
    ],
  },
];
