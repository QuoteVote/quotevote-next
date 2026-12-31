export const Query = `
type Query {
  " Hello world check "
  hello: String

  " Status of server "
  status: String

  " Where the signed-in member stands with the Terms of Service (#723) "
  termsStatus: TermsStatus

  " This will give the public news feed "
  activities(offset: Int, limit: Int, searchKey: String, startDateRange: String, endDateRange: String, user_id: String, activityEvent: JSON): Activities

  " Get all tags "
  tags(created: String, key: String, title: String, limit: Int): [Tag]
  " Public topics with the most live posts in the last hours given (default 24), most first (#933) "
  popularTags(hours: Int, limit: Int): [PopularTag!]!

  " Get a specific tag by ID "
  tag(tagId: String!): Tag

  " This will query the list of user invite requests "
  userInviteRequests: [UserInvite]

  " This will query a post "
  post(postId: String!): Post

  " The link an old, already shared post link should open, or null "
  legacyPostLink(url: String!): String

  " Get latest quotes "
  latestQuotes(limit: Int!): [Quote!]!

  " This will query the list of posts "
  posts(offset: Int, limit: Int, searchKey: String, startDateRange: String, endDateRange: String, friendsOnly: Boolean, tagId: String, userId: String, approved: Boolean, deleted: Boolean, interactions: Boolean, sortOrder: String): Posts

  " This will query the top posts (alias for posts) "
  topPosts(limit: Int!, offset: Int!, searchKey: String!, startDateRange: String, endDateRange: String, friendsOnly: Boolean, interactions: Boolean, userId: String, sortOrder: String): Posts

  " Posts selected for homepage carousel "
  featuredPosts(offset: Int, limit: Int, searchKey: String, startDateRange: String, endDateRange: String, friendsOnly: Boolean, tagId: String, userId: String, approved: Boolean, deleted: Boolean, interactions: Boolean, sortOrder: String): Posts

  " The list of users, newest first (admin only). search matches part of the username, name or email; closed accounts are included "
  users(limit: Int, offset: Int, search: String): [User]

  " This will query the user "
  user(user_id: String, username: String, creatorId: String): User

  " This will search for users by username or name "
  searchUser(queryName: String!): [User]

  " This will query the user follow info "
  getUserFollowInfo(username: String, filter: String): JSON

  " Get user invites "
  getUserInvites(userId: String!, status: String): [UserInvite]

  " Get user reports "
  getUserReports(userId: String!, status: String): [UserReport]

  " Staff decisions, newest first (admin only) "
  staffActions(limit: Int, offset: Int): [StaffAction]

  " Get users reported as bots (admin only) "
  getBotReportedUsers(sortBy: String, limit: Int): [User]

  " This will query the user messages by Message Room ID"
  # A chat's messages, oldest first. Without limit: the whole history. With limit: at most that
  # many of the newest (up to 100); before (a message id) pages back to older ones (#796).
  messages(messageRoomId: String!, limit: Int, before: String): [Message]

  " This will query the list user message rooms"
  messageRooms: [MessageRoom]
  
  " This will query the user message room"
  messageRoom(otherUserId: String!): MessageRoom

  " Search the text of messages in the signed-in user's conversations "
  searchMessages(text: String!, limit: Int, cursor: String): MessageSearchResult

  " This will query duplicate email"
  checkDuplicateEmail(email: String!): JSON

  " This will query user info if token is valid"
  verifyUserPasswordResetToken(token: String!): JSON

  " Verify a limited-purpose invite signup token (not a session)"
  verifyInviteSignupToken(token: String!): JSON
  
  " The signed-in user's notifications, unread and read, newest first (50 by default, at most 100) "
  notifications(limit: Int): [Notification]

  " Cleared notifications for the signed-in user (status deleted), newest first (#464)"
  notificationHistory(limit: Int): [Notification]

  " This will query the message Reactions"
  messageReactions(messageId: String!): [Reaction]

  " This will query the action Reactions"
  actionReactions(actionId: String!): [Reaction]

  # ===== Presence Queries =====
  " Get user presence by user ID"
  getPresence(userId: String!): Presence

  " Get buddy list with presence information"
  getBuddyList: [BuddyWithPresence!]!

  " Pending buddy requests sent to or by the current user"
  buddyRequests: [BuddyRelationship!]!

  " Block state between the current user and another user"
  userBlockStatus(userId: String!): UserBlockStatus!

  # ===== Typing Queries =====
  " Get typing users in a message room"
  getTypingUsers(messageRoomId: String!): [TypingIndicator]
}`;
