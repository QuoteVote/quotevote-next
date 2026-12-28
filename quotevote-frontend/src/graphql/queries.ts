import { gql } from '@apollo/client'

/**
 * Get buddy list query
 */
export const GET_BUDDY_LIST = gql`
  query GetBuddyList {
    getBuddyList {
      user {
        _id
        name
        username
        avatar
      }
      presence {
        status
        statusMessage
        lastSeen
      }
    }
  }
`

/**
 * When each message of a room was read (the new backend's `readByDetailed`), for "Seen 2:51 PM".
 * Separate from GET_ROOM_MESSAGES on purpose: the legacy API has no such field, so there this
 * query fails on its own and the conversation still loads, showing "Seen" without a time.
 */
export const GET_ROOM_READ_TIMES = gql`
    query getRoomReadTimes($messageRoomId: String!, $limit: Int) {
      messages(messageRoomId: $messageRoomId, limit: $limit) {
        _id
        readByDetailed {
          userId
          readAt
        }
      }
    }
  `

/**
 * Messages of a chat room, oldest first.
 * Without `limit` it returns the whole history (Discussion tab). The conversation view
 * (MessageItemList) asks for the newest `limit`, then pages back with `before`, the id of
 * the oldest message it has (#796).
 */
export const GET_ROOM_MESSAGES = gql`
    query getRoomMessages($messageRoomId: String!, $limit: Int, $before: String) {
      messages(messageRoomId: $messageRoomId, limit: $limit, before: $before) {
        _id
        messageRoomId
        userId
        userName
        title
        text
        created
        type
        readBy
        deleted
        user {
          _id
          name
          username
          avatar
        }
      }
    }
  `

/**
 * Get pending buddy requests (incoming and outgoing)
 */
export const GET_BUDDY_REQUESTS = gql`
  query GetBuddyRequests {
    buddyRequests {
      _id
      status
      createdAt
      requester {
        _id
        name
        username
        avatar
      }
      recipient {
        _id
        name
        username
        avatar
      }
    }
  }
`

/**
 * Get block status between the current user and another user
 */
export const GET_USER_BLOCK_STATUS = gql`
  query GetUserBlockStatus($userId: String!) {
    userBlockStatus(userId: $userId) {
      userId
      blockedByMe
      blockedMe
    }
  }
`

/**
 * Verify password reset token query
 */
export const VERIFY_PASSWORD_RESET_TOKEN = gql`
  query VerifyUserPasswordResetToken($token: String!) {
    verifyUserPasswordResetToken(token: $token)
  }
`

/**
 * Verify an invite signup link (new backend). Returns the approved, unfinished invite or null.
 */
export const VERIFY_INVITE_SIGNUP_TOKEN = gql`
  query VerifyInviteSignupToken($token: String!) {
    verifyInviteSignupToken(token: $token)
  }
`

/** Public topics with the most posts in the last 24 hours, most first (#933). */
export const POPULAR_TAGS_QUERY = gql`
  query popularTags($hours: Int, $limit: Int) {
    popularTags(hours: $hours, limit: $limit) {
      _id
      title
      postCount
    }
  }
`

/**
 * Get tags, for post creation and the topic filter. Leave out `limit` to get every tag.
 */
export const TAGS_QUERY = gql`
  query tags($limit: Int) {
    tags(limit: $limit) {
      _id
      creatorId
      adminIds
      allowedUserIds
      privacy
      title
      url
      description
    }
  }
`

/**
 * Get a single tag by ID
 */
export const GET_TAG = gql`
  query getTag($tagId: String!) {
    tag(tagId: $tagId) {
      _id
      title
    }
  }
`

/**
 * Get action reactions query
 */
export const GET_ACTION_REACTIONS = gql`
  query GetActionReactions($actionId: String!) {
    actionReactions(actionId: $actionId) {
      _id
      userId
      actionId
      emoji
    }
  }
`

/**
 * Get a single post by ID
 */
export const GET_POST = gql`
  query post($postId: String!) {
    post(postId: $postId) {
      _id
      userId
      created
      tagId
      title
      text
      url
      citationUrl
      upvotes
      downvotes
      approvedBy
      rejectedBy
      discussionCount
      reportedBy
      bookmarkedBy
      enable_voting
      creator {
        _id
        name
        avatar
        username
        contributorBadge
      }
      comments {
        _id
        created
        userId
        content
        startWordIndex
        endWordIndex
        postId
        url
        reaction
        user {
          _id
          username
          name
          avatar
          contributorBadge
        }
      }
      votes {
        _id
        startWordIndex
        endWordIndex
        created
        type
        tags
        content
        user {
          _id
          username
          name
          avatar
          contributorBadge
        }
      }
      quotes {
        _id
        startWordIndex
        endWordIndex
        created
        quote
        user {
          _id
          username
          name
          avatar
          contributorBadge
        }
      }
      messageRoom {
        _id
        users
        postId
        messageType
        created
      }
    }
  }
`

/**
 * Get top posts query
 */
export const GET_TOP_POSTS = gql`
  query topPosts(
    $limit: Int!
    $offset: Int!
    $searchKey: String!
    $startDateRange: String
    $endDateRange: String
    $friendsOnly: Boolean
    $interactions: Boolean
    $userId: String
    $sortOrder: String
    $tagId: String
  ) {
    posts(
      limit: $limit
      offset: $offset
      searchKey: $searchKey
      startDateRange: $startDateRange
      endDateRange: $endDateRange
      friendsOnly: $friendsOnly
      interactions: $interactions
      userId: $userId
      sortOrder: $sortOrder
      tagId: $tagId
    ) {
      entities {
        _id
        userId
        tagId
        title
        text
        upvotes
        downvotes
        bookmarkedBy
        created
        url
        citationUrl
        attribution
        rejectedBy
        approvedBy
        discussionCount
        enable_voting
        featuredSlot
        creator {
          name
          username
          avatar
          _id
          contributorBadge
        }
        votes {
          _id
          startWordIndex
          endWordIndex
          type
        }
        comments {
          _id
        }
        quotes {
          _id
        }
        messageRoom {
          _id
          messages {
            _id
          }
        }
      }
      pagination {
        total_count
        limit
        offset
      }
    }
  }
`

/**
 * Paginated version of GET_TOP_POSTS for page-based pagination
 */
export const GET_PAGINATED_POSTS = gql`
  query paginatedPosts(
    $limit: Int!
    $offset: Int!
    $searchKey: String!
    $startDateRange: String
    $endDateRange: String
    $friendsOnly: Boolean
    $interactions: Boolean
    $userId: String
    $sortOrder: String
  ) {
    posts(
      limit: $limit
      offset: $offset
      searchKey: $searchKey
      startDateRange: $startDateRange
      endDateRange: $endDateRange
      friendsOnly: $friendsOnly
      interactions: $interactions
      userId: $userId
      sortOrder: $sortOrder
    ) {
      entities {
        _id
        userId
        tagId
        title
        text
        upvotes
        downvotes
        bookmarkedBy
        created
        url
        citationUrl
        rejectedBy
        approvedBy
        enable_voting
        featuredSlot
        creator {
          name
          username
          avatar
          _id
          contributorBadge
        }
        votes {
          _id
          startWordIndex
          endWordIndex
          type
        }
        comments {
          _id
        }
        quotes {
          _id
        }
        messageRoom {
          _id
          messages {
            _id
          }
        }
      }
      pagination {
        total_count
        limit
        offset
      }
    }
  }
`

/**
 * Get friends posts query
 */
export const GET_FRIENDS_POSTS = gql`
  query friendsPosts(
    $limit: Int!
    $offset: Int!
    $searchKey: String!
    $startDateRange: String
    $endDateRange: String
    $friendsOnly: Boolean
    $interactions: Boolean
  ) {
    posts(
      limit: $limit
      offset: $offset
      searchKey: $searchKey
      startDateRange: $startDateRange
      endDateRange: $endDateRange
      friendsOnly: $friendsOnly
      interactions: $interactions
    ) {
      entities {
        _id
        userId
        title
        text
        upvotes
        downvotes
        bookmarkedBy
        created
        url
        citationUrl
        creator {
          name
          username
          avatar
          _id
          contributorBadge
        }
        votes {
          _id
          startWordIndex
          endWordIndex
          type
        }
        comments {
          _id
        }
        quotes {
          _id
        }
        messageRoom {
          _id
          messages {
            _id
          }
        }
      }
      pagination {
        total_count
        limit
        offset
      }
    }
  }
`

/**
 * Every post holding a featured slot (12 at most), for the control panel. The panel's post list
 * only holds recent posts, so an older post kept its slot without showing up there (#996).
 */
export const GET_FEATURED_SLOTS = gql`
  query featuredSlots {
    featuredPosts(limit: 12, offset: 0) {
      entities {
        _id
        title
        text
        featuredSlot
      }
    }
  }
`

/**
 * Get featured posts query
 */
export const GET_FEATURED_POSTS = gql`
  query featuredPosts(
    $limit: Int
    $offset: Int
    $searchKey: String
    $startDateRange: String
    $endDateRange: String
    $friendsOnly: Boolean
    $tagId: String
    $userId: String
    $approved: Boolean
    $deleted: Boolean
    $interactions: Boolean
    $sortOrder: String
  ) {
    featuredPosts(
      limit: $limit
      offset: $offset
      searchKey: $searchKey
      startDateRange: $startDateRange
      endDateRange: $endDateRange
      friendsOnly: $friendsOnly
      tagId: $tagId
      userId: $userId
      approved: $approved
      deleted: $deleted
      interactions: $interactions
      sortOrder: $sortOrder
    ) {
      entities {
        _id
        userId
        tagId
        title
        text
        upvotes
        downvotes
        approvedBy
        rejectedBy
        discussionCount
        bookmarkedBy
        created
        url
        citationUrl
        creator {
          name
          username
          avatar
          _id
          contributorBadge
        }
        votes {
          _id
          startWordIndex
          endWordIndex
          type
        }
        comments {
          _id
        }
        quotes {
          _id
        }
        messageRoom {
          _id
          messages {
            _id
          }
        }
      }
      pagination {
        total_count
        limit
        offset
      }
    }
  }
`

/**
 * Get user by username query
 *
 * `bio` and `presence` are intentionally absent: the hosted API's `User` type
 * exposes neither. Presence is available separately via `getPresence(userId)`.
 * About text is loaded with `GET_USER_BIO` so a missing `bio` field cannot
 * take down the whole profile page (#440).
 */
export const GET_USER = gql`
  query user($username: String!) {
    user(username: $username) {
      _id
      name
      username
      upvotes
      downvotes
      _followingId
      _followersId
      avatar
      contributorBadge
      admin
      isModerator
      isInviteApprover
      reputation {
        _id
        overallScore
        inviteNetworkScore
        conductScore
        activityScore
        metrics {
          totalInvitesSent
          totalInvitesAccepted
          totalInvitesDeclined
          averageInviteeReputation
          totalReportsReceived
          totalReportsResolved
          totalUpvotes
          totalDownvotes
          totalPosts
          totalComments
        }
        lastCalculated
      }
    }
  }
`

/**
 * Optional About/bio fetch. Hosted GraphQL rejects unknown `User.bio`;
 * callers must use `errorPolicy: 'all'` and ignore failures so profile
 * navigation still succeeds (#440 / #362).
 */
export const GET_USER_BIO = gql`
  query userBio($username: String!) {
    user(username: $username) {
      _id
      bio
    }
  }
`

/**
 * Get user follow info (followers or following)
 */
// Backend schema: `getUserFollowInfo(username, filter): JSON` — it returns a
// JSON scalar (an array of { id, username, avatar, numFollowers,
// numFollowing }), so the query must NOT have a selection set.
export const GET_FOLLOW_INFO = gql`
  query getUserFollowInfo($username: String!, $filter: String) {
    getUserFollowInfo(username: $username, filter: $filter)
  }
`

/**
 * Get chat room between two users
 */
export const GET_CHAT_ROOM = gql`
  query getChatRoom($otherUserId: String!) {
    messageRoom(otherUserId: $otherUserId) {
      _id
      users
      postId
      messageType
      created
      title
      avatar
    }
  }
`

/**
 * Get all chat rooms for the current user
 * Used for chat sidebar counts and room lists
 */
export const GET_CHAT_ROOMS = gql`
  query getChatRooms {
    messageRooms {
      _id
      users
      messageType
      created
      title
      avatar
      lastMessageTime
      lastActivity
      unreadMessages
      lastMessage {
        text
        userId
        userName
        created
        readByOther
      }
      postDetails {
        _id
        title
        text
        url
      }
    }
  }
`

/**
 * Message authors for each room, used by the Messages search for @person (#531).
 * Fetched only while the user is searching, not with the polled room list.
 */
export const GET_CHAT_ROOM_SEARCH_DATA = gql`
  query getChatRoomSearchData {
    messageRooms {
      _id
      messages {
        _id
        userId
        user {
          _id
          username
          name
        }
      }
    }
  }
`

/**
 * Messages matching a search across the signed-in user's conversations (#601)
 */
export const SEARCH_MESSAGES = gql`
  query searchMessages($text: String!, $limit: Int, $cursor: String) {
    searchMessages(text: $text, limit: $limit, cursor: $cursor) {
      results {
        _id
        messageRoomId
        created
        snippet
      }
      nextCursor
    }
  }
`

/**
 * The tag of a discussion's post, shown on its Messages card (#531)
 */
export const GET_POST_TAG_ID = gql`
  query getPostTagId($postId: String!) {
    post(postId: $postId) {
      _id
      tagId
    }
  }
`

/**
 * Search users by name or username
 */
export const SEARCH_USERNAMES = gql`
  query searchUsernames($query: String!) {
    searchUser(queryName: $query) {
      _id
      username
      name
      avatar
      contributorBadge
    }
  }
`

/**
 * Search query for posts and users
 * Uses posts(searchKey) for content and searchUser(queryName) for users
 */
export const SEARCH = gql`
  query search($text: String!) {
    posts(searchKey: $text, limit: 5, offset: 0) {
      entities {
        _id
        title
        text
        url
        tagId
        creator {
          _id
          name
          username
        }
      }
    }
    searchUser(queryName: $text) {
      _id
      name
      username
      avatar
    }
  }
`

/**
 * Get message reactions query
 * Used by PostChatReactions component
 */
export const GET_MESSAGE_REACTIONS = gql`
  query messageReactions($messageId: String!) {
    messageReactions(messageId: $messageId) {
      _id
      emoji
      messageId
      userId
    }
  }
`

/**
 * Get users query (admin only)
 * Used for admin tooltips and user management
 */
export const GET_USERS = gql`
  query users($limit: Int, $offset: Int) {
    users(limit: $limit, offset: $offset) {
      _id
      name
      username
      contributorBadge
    }
  }
`

/**
 * Get user activity query
 */
export const GET_USER_ACTIVITY = gql`
  query activities(
    $user_id: String!
    $limit: Int!
    $offset: Int!
    $searchKey: String!
    $startDateRange: String
    $endDateRange: String
    $activityEvent: JSON
  ) {
    activities(
      user_id: $user_id
      limit: $limit
      offset: $offset
      searchKey: $searchKey
      startDateRange: $startDateRange
      endDateRange: $endDateRange
      activityEvent: $activityEvent
    ) {
      entities {
        _id
        created
        postId
        userId
        user {
          _id
          name
          username
          avatar
          contributorBadge
        }
        activityType
        content
        post {
          _id
          tagId
          title
          text
          url
          upvotes
          downvotes
          votes {
            _id
          }
          quotes {
            _id
          }
          comments {
            _id
          }
          messageRoom {
            _id
            messages {
              _id
            }
          }
          bookmarkedBy
          created
          creator {
            _id
            name
            username
            avatar
            contributorBadge
          }
        }
        voteId
        vote {
          _id
          startWordIndex
          endWordIndex
          created
          type
          tags
        }
        commentId
        comment {
          _id
          created
          userId
          content
          startWordIndex
          endWordIndex
        }
        quoteId
        quote {
          _id
          startWordIndex
          endWordIndex
          created
          quote
        }
      }
      pagination {
        total_count
        limit
        offset
      }
    }
  }
`

/**
 * Get notifications query
 *
 * Unread (`status: new`) and read notifications, newest first (the backend's default 50).
 * The panel filters them by kind on the client.
 */
export const GET_NOTIFICATIONS = gql`
  query notifications {
    notifications {
      _id
      userId
      userIdBy
      userBy {
        _id
        name
        avatar
        username
        contributorBadge
      }
      label
      status
      created
      notificationType
      post {
        _id
        title
        url
        deleted
      }
    }
  }
`

/**
 * Check duplicate email query
 * Used to verify if an email has already been used to request an invite
 */
export const GET_CHECK_DUPLICATE_EMAIL = gql`
  query checkDuplicateEmail($email: String!) {
    checkDuplicateEmail(email: $email)
  }
`

/**
 * Get user invitation requests (admin only)
 */
export const USER_INVITE_REQUESTS = gql`
  query userInviteRequests {
    userInviteRequests {
      joined
      email
      status
      signedUp
      _id
    }
  }
`

/**
 * Invites a member emailed from the app, newest first.
 */
export const USER_SENT_INVITES = gql`
  query getUserInvites($userId: String!) {
    getUserInvites(userId: $userId) {
      _id
      email
      status
      joined
      expiresAt
    }
  }
`

/**
 * Get user reports (admin only)
 */
export const GET_USER_REPORTS = gql`
  query getUserReports($userId: String!, $status: String) {
    getUserReports(userId: $userId, status: $status) {
      _id
      _reporterId
      _reportedUserId
      reason
      description
      severity
      status
      adminNotes
      createdAt
    }
  }
`

/**
 * Get users reported as bots (admin only)
 * Used for admin moderation tools
 */
export const GET_BOT_REPORTED_USERS = gql`
  query getBotReportedUsers($sortBy: String, $limit: Int) {
    getBotReportedUsers(sortBy: $sortBy, limit: $limit) {
      _id
      name
      username
      email
      botReports
      accountStatus
      lastBotReportDate
      joined
      avatar
      contributorBadge
    }
  }
`

/**
 * Server-side SEO queries: minimal public fields for metadata, structured data and the sitemap
 */
export const GET_POST_METADATA = gql`
  query postMetadata($postId: String!) {
    post(postId: $postId) {
      _id
      title
      text
      url
      created
      creator {
        name
        username
      }
    }
  }
`

export const GET_USER_METADATA = gql`
  query userMetadata($username: String!) {
    user(username: $username) {
      _id
      name
      username
      avatar
    }
  }
`

export const GET_SITEMAP_POSTS = gql`
  query sitemapPosts($limit: Int!, $offset: Int!, $searchKey: String!) {
    posts(limit: $limit, offset: $offset, searchKey: $searchKey) {
      entities {
        url
        created
        creator {
          username
        }
      }
    }
  }
`

/** Where the signed-in member stands on the Terms (#723), for the notice at sign-in. */
export const GET_TERMS_STATUS = gql`
  query termsStatus {
    termsStatus {
      currentVersion
      requiredVersion
      effectiveFrom
      accepted
      noticePending
    }
  }
`
