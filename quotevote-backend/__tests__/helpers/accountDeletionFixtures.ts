/**
 * Isolated synthetic-data fixtures and D7 UTC timeline helpers for Stage A
 * verification under #576 / #821.
 *
 * Strictly synthetic identifiers, `@example.invalid` addresses, and non-secret
 * placeholder hashes only. Never contains real member PII or production IDs.
 * Does NOT authorize or implement account deletion or D7 content quarantine.
 */

export const CONDITIONAL_QUARANTINE_APPROVED = false as const;

export const SYNTHETIC_BASE_UTC = '2026-12-01T10:15:30.000Z';

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export const D7_PRELIMINARY_SCREENING_DAYS = 14;
export const D7_ORDINARY_MAX_DAYS = 30;

export const SYNTHETIC_IDS = {
  departingMember: '64f000000000000000000101',
  legacyMember: '64f000000000000000000102',
  survivingParticipant: '64f000000000000000000103',
  moderatorActor: '64f000000000000000000104',
  adminActor: '64f000000000000000000105',
  reporter: '64f000000000000000000106',
  unfinishedSignup: '64f000000000000000000107',
  reRegisteredMember: '64f000000000000000000108',
  tag: '64f000000000000000000201',
  post: '64f000000000000000000301',
  deletedPost: '64f000000000000000000302',
  legacyPost: '64f000000000000000000303',
  postRoom: '64f000000000000000000401',
  deletedPostRoom: '64f000000000000000000402',
  dmRoom: '64f000000000000000000403',
  legacyDmRoom: '64f000000000000000000404',
  postChatMsg: '64f000000000000000000501',
  deletedPostChatMsg: '64f000000000000000000502',
  legacyDmMsg: '64f000000000000000000503',
  modernDmMsg: '64f000000000000000000504',
  comment: '64f000000000000000000601',
  quote: '64f000000000000000000701',
  legacyQuote: '64f000000000000000000702',
  vote: '64f000000000000000000801',
  withdrawnVote: '64f000000000000000000802',
  legacyVote: '64f000000000000000000803',
  buddyRelAccepted: '64f000000000000000000901',
  buddyRelPending: '64f000000000000000000902',
  legacyRoster: '64f000000000000000000903',
  userBlock: '64f000000000000000000904',
  userReportPending: '64f000000000000000000a01',
  userReportQualified: '64f000000000000000000a02',
  botReport: '64f000000000000000000a03',
  userInvite: '64f000000000000000000b01',
  termsAcceptance: '64f000000000000000000c01',
  staffAction: '64f000000000000000000d01',
  deletionJob: '64f000000000000000000e01',
} as const;

/**
 * Computes exact elapsed UTC timestamp (`anchor + days * 24h`) per the
 * 2026-12-16 D7 policy (event-time expiry, never calendar-day midnight).
 */
export function elapsedDaysFrom(anchorIso: string, days: number): Date {
  return new Date(new Date(anchorIso).getTime() + days * MS_PER_DAY);
}

/** Earliest ordinary expiry when both an authorization clock and item clock apply. */
export function earliestOrdinaryExpiry(authExpiry: Date, itemExpiry: Date): Date {
  return authExpiry.getTime() <= itemExpiry.getTime() ? authExpiry : itemExpiry;
}

export interface SyntheticUserFixtures {
  activeMember: {
    id: string;
    email: string;
    username: string;
    name: string;
    password: string;
    accountStatus: 'active';
    emailVerified: boolean;
    followingIds: string[];
    followerIds: string[];
    blockedUserIds: string[];
    createdAt: Date;
    updatedAt: Date;
  };
  disabledMember: {
    id: string;
    email: string;
    username: string;
    name: string;
    password: string;
    accountStatus: 'disabled';
    emailVerified: boolean;
  };
  /** Pre-v2 Mongo document shape: lacks `accountStatus`, `emailVerified`, `createdAt`, `updatedAt`. */
  legacyMemberRaw: {
    _id: { $oid: string };
    email: string;
    username: string;
    name: string;
    hash_password: string;
    status: number;
    admin: boolean;
    _wallet: string;
    _followingId: { $oid: string }[];
    _followersId: { $oid: string }[];
    memberOfGroups: { $oid: string }[];
  };
  unfinishedSignup: {
    id: string;
    email: string;
    username: string;
    password: null;
    accountStatus: 'active';
    emailVerified: boolean;
  };
  reRegisteredWithSameEmail: {
    id: string;
    email: string;
    username: string;
    name: string;
    password: string;
    accountStatus: 'active';
    emailVerified: boolean;
  };
}

export function buildSyntheticUsers(): SyntheticUserFixtures {
  const created = new Date(SYNTHETIC_BASE_UTC);
  return {
    activeMember: {
      id: SYNTHETIC_IDS.departingMember,
      email: 'synthetic-departing@example.invalid',
      username: 'synth_departing',
      name: 'Synthetic Departing',
      password: '$2b$10$syntheticPlaceholderHashValueNotARealSecret0000000000',
      accountStatus: 'active',
      emailVerified: true,
      followingIds: [SYNTHETIC_IDS.survivingParticipant],
      followerIds: [SYNTHETIC_IDS.survivingParticipant],
      blockedUserIds: [],
      createdAt: created,
      updatedAt: created,
    },
    disabledMember: {
      id: SYNTHETIC_IDS.survivingParticipant,
      email: 'synthetic-disabled@example.invalid',
      username: 'synth_disabled',
      name: 'Synthetic Disabled',
      password: '$2b$10$syntheticPlaceholderHashValueNotARealSecret0000000001',
      accountStatus: 'disabled',
      emailVerified: true,
    },
    legacyMemberRaw: {
      _id: { $oid: SYNTHETIC_IDS.legacyMember },
      email: 'synthetic-legacy@example.invalid',
      username: 'synth_legacy',
      name: 'Synthetic Legacy',
      hash_password: '$2b$10$syntheticLegacyHashPlaceholderValue000000000000000000',
      status: 2,
      admin: false,
      _wallet: 'synthetic-wallet-ref',
      _followingId: [{ $oid: SYNTHETIC_IDS.survivingParticipant }],
      _followersId: [{ $oid: SYNTHETIC_IDS.survivingParticipant }],
      memberOfGroups: [{ $oid: SYNTHETIC_IDS.tag }],
    },
    unfinishedSignup: {
      id: SYNTHETIC_IDS.unfinishedSignup,
      email: 'synthetic-unfinished@example.invalid',
      username: 'synthetic-unfinished@example.invalid',
      password: null,
      accountStatus: 'active',
      emailVerified: false,
    },
    reRegisteredWithSameEmail: {
      id: SYNTHETIC_IDS.reRegisteredMember,
      email: 'synthetic-departing@example.invalid',
      username: 'synth_fresh_identity',
      name: 'Synthetic Fresh Identity',
      password: '$2b$10$syntheticPlaceholderHashValueNotARealSecret0000000002',
      accountStatus: 'active',
      emailVerified: true,
    },
  };
}

export interface SyntheticPublicContentFixtures {
  livePost: {
    id: string;
    userId: string;
    tagId: string;
    title: string;
    text: string;
    upvotes: number;
    downvotes: number;
    reported: number;
    approvedBy: string[];
    rejectedBy: string[];
    reportedBy: string[];
    bookmarkedBy: string[];
    votedBy: string[];
    enableVoting: boolean;
    deleted: boolean;
    created: Date;
  };
  deletedPost: {
    id: string;
    userId: string;
    tagId: string;
    title: string;
    text: string;
    upvotes: number;
    downvotes: number;
    deleted: boolean;
    created: Date;
  };
  /** Pre-Aug-2025 shape: no `deleted` or `createdAt`, legacy `{ type, userId }` `votedBy`. */
  legacyPostRaw: {
    _id: { $oid: string };
    userId: { $oid: string };
    groupId: { $oid: string };
    title: string;
    text: string;
    upvotes: number;
    downvotes: number;
    votedBy: { type: 'up' | 'down'; userId: { $oid: string } }[];
    created: Date;
  };
  independentQuote: {
    id: string;
    userId: string;
    quoted: string;
    postId: string;
    quote: string;
    startWordIndex: number;
    endWordIndex: number;
    deleted: boolean;
    created: Date;
  };
  /** Legacy Quote: stored as `quoter`, lacks `quoted` and `createdAt`. */
  legacyQuote: {
    id: string;
    userId: string;
    quoted: null;
    postId: string;
    quote: string;
    startWordIndex: number | null;
    endWordIndex: number | null;
    deleted: boolean;
    created: Date;
  };
  liveVote: {
    id: string;
    userId: string;
    postId: string;
    type: 'up';
    startWordIndex: number;
    endWordIndex: number;
    deleted: boolean;
    created: Date;
  };
  withdrawnVote: {
    id: string;
    userId: string;
    postId: string;
    type: 'down';
    startWordIndex: number;
    endWordIndex: number;
    deleted: boolean;
    created: Date;
  };
}

export function buildSyntheticPublicContent(): SyntheticPublicContentFixtures {
  const created = new Date(SYNTHETIC_BASE_UTC);
  return {
    livePost: {
      id: SYNTHETIC_IDS.post,
      userId: SYNTHETIC_IDS.departingMember,
      tagId: SYNTHETIC_IDS.tag,
      title: 'Synthetic Civic Discussion',
      text: 'This is a synthetic post body used for account deletion QA verification.',
      upvotes: 2,
      downvotes: 1,
      reported: 0,
      approvedBy: [],
      rejectedBy: [],
      reportedBy: [],
      bookmarkedBy: [SYNTHETIC_IDS.survivingParticipant],
      votedBy: [SYNTHETIC_IDS.departingMember, SYNTHETIC_IDS.survivingParticipant],
      enableVoting: true,
      deleted: false,
      created,
    },
    deletedPost: {
      id: SYNTHETIC_IDS.deletedPost,
      userId: SYNTHETIC_IDS.departingMember,
      tagId: SYNTHETIC_IDS.tag,
      title: 'Synthetic Deleted Post',
      text: 'Original post text before author deletion.',
      upvotes: 1,
      downvotes: 0,
      deleted: true,
      created,
    },
    legacyPostRaw: {
      _id: { $oid: SYNTHETIC_IDS.legacyPost },
      userId: { $oid: SYNTHETIC_IDS.legacyMember },
      groupId: { $oid: SYNTHETIC_IDS.tag },
      title: 'Synthetic Legacy Post',
      text: 'Legacy post document missing deleted and createdAt fields.',
      upvotes: 1,
      downvotes: 0,
      votedBy: [{ type: 'up', userId: { $oid: SYNTHETIC_IDS.departingMember } }],
      created,
    },
    independentQuote: {
      id: SYNTHETIC_IDS.quote,
      userId: SYNTHETIC_IDS.survivingParticipant,
      quoted: SYNTHETIC_IDS.departingMember,
      postId: SYNTHETIC_IDS.deletedPost,
      quote: 'Respondent analysis referencing the now-deleted post.',
      startWordIndex: 0,
      endWordIndex: 8,
      deleted: false,
      created,
    },
    legacyQuote: {
      id: SYNTHETIC_IDS.legacyQuote,
      userId: SYNTHETIC_IDS.survivingParticipant,
      quoted: null,
      postId: SYNTHETIC_IDS.legacyPost,
      quote: 'Legacy quote document missing quoted field.',
      startWordIndex: null,
      endWordIndex: null,
      deleted: false,
      created,
    },
    liveVote: {
      id: SYNTHETIC_IDS.vote,
      userId: SYNTHETIC_IDS.survivingParticipant,
      postId: SYNTHETIC_IDS.deletedPost,
      type: 'up',
      startWordIndex: 0,
      endWordIndex: 8,
      deleted: false,
      created,
    },
    withdrawnVote: {
      id: SYNTHETIC_IDS.withdrawnVote,
      userId: SYNTHETIC_IDS.departingMember,
      postId: SYNTHETIC_IDS.post,
      type: 'down',
      startWordIndex: 0,
      endWordIndex: 7,
      deleted: true,
      created,
    },
  };
}

export interface SyntheticMessagingAndSocialFixtures {
  modernDmRoom: {
    id: string;
    userIds: string[];
    postId: null;
    messageType: 'USER';
    isDirect: true;
    title: null;
    avatar: null;
    lastMessageTime: Date;
    lastActivity: Date;
    created: Date;
  };
  /** Legacy DM room: `isDirect: false` despite `messageType: 'USER'`, no `createdAt`/`updatedAt`. */
  legacyDmRoom: {
    id: string;
    userIds: string[];
    postId: null;
    messageType: 'USER';
    isDirect: false;
    title: null;
    avatar: null;
    lastMessageTime: null;
    lastActivity: Date;
    created: Date;
  };
  /** Legacy DirectMessage collection doc (no `messageRoomId`). */
  legacyDirectMessageCollectionDoc: {
    id: string;
    userId: string;
    title: string;
    text: string;
    created: Date;
  };
  dmMessageWithCachedUserName: {
    id: string;
    messageRoomId: string;
    userId: string;
    userName: string | null;
    title: null;
    text: string;
    type: string | null;
    mutationType: null;
    deleted: boolean | null;
    readBy: string[];
    readByDetailed: { userId: string; readAt: Date }[];
    deliveredTo: { userId: string; deliveredAt: Date }[];
    created: Date;
  };
  postChatRoom: {
    id: string;
    userIds: string[];
    postId: string;
    messageType: 'POST';
    isDirect: false;
    title: null;
    avatar: null;
    lastMessageTime: null;
    lastActivity: Date;
    created: Date;
  };
  buddyAccepted: {
    id: string;
    requesterId: string;
    recipientId: string;
    pairKey: string;
    status: 'accepted';
    createdAt: Date;
    acceptedAt: Date;
  };
  buddyPending: {
    id: string;
    requesterId: string;
    recipientId: string;
    pairKey: string;
    status: 'pending';
    createdAt: Date;
    acceptedAt: null;
  };
  legacyRosterRow: {
    id: string;
    userId: string;
    buddyId: string;
    status: 'accepted';
    initiatedBy: string;
  };
  userBlockRow: {
    id: string;
    blockerId: string;
    blockedUserId: string;
    createdAt: Date;
  };
}

export function buildSyntheticMessagingAndSocial(): SyntheticMessagingAndSocialFixtures {
  const created = new Date(SYNTHETIC_BASE_UTC);
  const pairAccepted = [SYNTHETIC_IDS.departingMember, SYNTHETIC_IDS.survivingParticipant]
    .sort()
    .join(':');
  const pairPending = [SYNTHETIC_IDS.departingMember, SYNTHETIC_IDS.legacyMember].sort().join(':');

  return {
    modernDmRoom: {
      id: SYNTHETIC_IDS.dmRoom,
      userIds: [SYNTHETIC_IDS.departingMember, SYNTHETIC_IDS.survivingParticipant],
      postId: null,
      messageType: 'USER',
      isDirect: true,
      title: null,
      avatar: null,
      lastMessageTime: created,
      lastActivity: created,
      created,
    },
    legacyDmRoom: {
      id: SYNTHETIC_IDS.legacyDmRoom,
      userIds: [SYNTHETIC_IDS.legacyMember, SYNTHETIC_IDS.survivingParticipant],
      postId: null,
      messageType: 'USER',
      isDirect: false,
      title: null,
      avatar: null,
      lastMessageTime: null,
      lastActivity: created,
      created,
    },
    legacyDirectMessageCollectionDoc: {
      id: '64f000000000000000000599',
      userId: SYNTHETIC_IDS.legacyMember,
      title: 'Legacy DM Subject',
      text: 'Legacy directmessages collection record.',
      created,
    },
    dmMessageWithCachedUserName: {
      id: SYNTHETIC_IDS.modernDmMsg,
      messageRoomId: SYNTHETIC_IDS.dmRoom,
      userId: SYNTHETIC_IDS.departingMember,
      userName: 'Synthetic Departing',
      title: null,
      text: 'Synthetic DM sent before account deletion.',
      type: 'USER',
      mutationType: null,
      deleted: null,
      readBy: [SYNTHETIC_IDS.survivingParticipant],
      readByDetailed: [{ userId: SYNTHETIC_IDS.survivingParticipant, readAt: created }],
      deliveredTo: [],
      created,
    },
    postChatRoom: {
      id: SYNTHETIC_IDS.deletedPostRoom,
      userIds: [SYNTHETIC_IDS.departingMember, SYNTHETIC_IDS.survivingParticipant],
      postId: SYNTHETIC_IDS.deletedPost,
      messageType: 'POST',
      isDirect: false,
      title: null,
      avatar: null,
      lastMessageTime: null,
      lastActivity: created,
      created,
    },
    buddyAccepted: {
      id: SYNTHETIC_IDS.buddyRelAccepted,
      requesterId: SYNTHETIC_IDS.departingMember,
      recipientId: SYNTHETIC_IDS.survivingParticipant,
      pairKey: pairAccepted,
      status: 'accepted',
      createdAt: created,
      acceptedAt: created,
    },
    buddyPending: {
      id: SYNTHETIC_IDS.buddyRelPending,
      requesterId: SYNTHETIC_IDS.departingMember,
      recipientId: SYNTHETIC_IDS.legacyMember,
      pairKey: pairPending,
      status: 'pending',
      createdAt: created,
      acceptedAt: null,
    },
    legacyRosterRow: {
      id: SYNTHETIC_IDS.legacyRoster,
      userId: SYNTHETIC_IDS.legacyMember,
      buddyId: SYNTHETIC_IDS.survivingParticipant,
      status: 'accepted',
      initiatedBy: SYNTHETIC_IDS.legacyMember,
    },
    userBlockRow: {
      id: SYNTHETIC_IDS.userBlock,
      blockerId: SYNTHETIC_IDS.departingMember,
      blockedUserId: SYNTHETIC_IDS.reporter,
      createdAt: created,
    },
  };
}

export interface D7TimelineScenario {
  label: string;
  dayOffset: number;
  checkAt: Date;
  authScreeningActive: boolean;
  authQualifiedCapActive: boolean;
  itemQuarantineCapActive: boolean;
  effectiveEarliestCap: Date;
}

export interface D7SyntheticFixtures {
  quarantineFeatureEnabled: false;
  authorizationAt: Date;
  screeningDeadlineAt: Date;
  ordinaryAuthMaxAt: Date;
  contentDeletedAt: Date;
  itemQuarantineMaxAt: Date;
  timelineChecks: D7TimelineScenario[];
  pendingReportAtAuth: {
    id: string;
    reportedUserId: string;
    reporterId: string;
    status: 'pending';
    reason: 'harassment';
    severity: 'high';
    createdAt: Date;
  };
  qualifiedHoldRecord: {
    id: string;
    reportId: string;
    reviewerId: string;
    qualifiedAt: Date;
    justification: string;
    expiresAt: Date;
    earlyErasureRequired: boolean;
  };
}

/**
 * Builds deterministic D7 (2026-12-16) synthetic timeline fixtures covering
 * days 0, 8, 14, 15, 29, and 30, plus overlapping clocks and blocked quarantine gate.
 */
export function buildD7TimelineFixtures(
  authorizationIso = SYNTHETIC_BASE_UTC,
  contentDeletedDayOffset = -5
): D7SyntheticFixtures {
  const authorizationAt = new Date(authorizationIso);
  const screeningDeadlineAt = elapsedDaysFrom(authorizationIso, D7_PRELIMINARY_SCREENING_DAYS);
  const ordinaryAuthMaxAt = elapsedDaysFrom(authorizationIso, D7_ORDINARY_MAX_DAYS);

  const contentDeletedAt = elapsedDaysFrom(authorizationIso, contentDeletedDayOffset);
  const itemQuarantineMaxAt = elapsedDaysFrom(contentDeletedAt.toISOString(), D7_ORDINARY_MAX_DAYS);
  const effectiveEarliestCap = earliestOrdinaryExpiry(ordinaryAuthMaxAt, itemQuarantineMaxAt);

  const dayOffsets = [0, 8, 14, 15, 29, 30] as const;
  const timelineChecks: D7TimelineScenario[] = dayOffsets.map((dayOffset) => {
    const checkAt = elapsedDaysFrom(authorizationIso, dayOffset);
    return {
      label: `day-${dayOffset}`,
      dayOffset,
      checkAt,
      authScreeningActive: checkAt.getTime() < screeningDeadlineAt.getTime(),
      authQualifiedCapActive: checkAt.getTime() < ordinaryAuthMaxAt.getTime(),
      itemQuarantineCapActive: checkAt.getTime() < itemQuarantineMaxAt.getTime(),
      effectiveEarliestCap,
    };
  });

  return {
    quarantineFeatureEnabled: CONDITIONAL_QUARANTINE_APPROVED,
    authorizationAt,
    screeningDeadlineAt,
    ordinaryAuthMaxAt,
    contentDeletedAt,
    itemQuarantineMaxAt,
    timelineChecks,
    pendingReportAtAuth: {
      id: SYNTHETIC_IDS.userReportPending,
      reportedUserId: SYNTHETIC_IDS.departingMember,
      reporterId: SYNTHETIC_IDS.reporter,
      status: 'pending',
      reason: 'harassment',
      severity: 'high',
      createdAt: elapsedDaysFrom(authorizationIso, -1),
    },
    qualifiedHoldRecord: {
      id: SYNTHETIC_IDS.userReportQualified,
      reportId: SYNTHETIC_IDS.userReportPending,
      reviewerId: SYNTHETIC_IDS.moderatorActor,
      qualifiedAt: elapsedDaysFrom(authorizationIso, 2),
      justification: 'Synthetic credible safety concern limited to reported incident context.',
      expiresAt: ordinaryAuthMaxAt,
      earlyErasureRequired: false,
    },
  };
}
