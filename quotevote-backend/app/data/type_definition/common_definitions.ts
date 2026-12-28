export const CommonDefinitions = `
  scalar DateTime
  scalar ObjectId

  " A public topic and how many live posts it got in the period asked for (#933) "
  type PopularTag {
    _id: String!
    title: String!
    postCount: Int!
  }

  " Where a member stands with the Terms of Service (#723) "
  type TermsStatus {
    currentVersion: String!
    " The version members must have accepted, once a re-acceptance is set "
    requiredVersion: String
    effectiveFrom: DateTime
    " False only while a re-acceptance is in force and the member hasn't accepted it "
    accepted: Boolean!
    " True while a re-acceptance is set and the member hasn't accepted it, before it takes effect too "
    noticePending: Boolean!
  }

  input RosterInput {
    buddyId: String!
  }

  input TypingInput {
    messageRoomId: String!
    isTyping: Boolean!
  }

  " A staff decision: who did what, to whom, and when (#616) "
  type StaffAction {
    _id: String!
    " role_granted, role_revoked, invite_approved, invite_declined, invite_reset, user_disabled, user_enabled or content_removed "
    action: String!
    actorId: String!
    actor: User
    targetId: String
    " The user acted on, when the target is a user "
    target: User
    " Extra context, such as the role granted or revoked "
    detail: String
    createdAt: DateTime
  }
`;
