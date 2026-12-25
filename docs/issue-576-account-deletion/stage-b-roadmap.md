# Stage B: Implementation Roadmap

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Purpose:** Build the actual account deletion feature  
**Entry Gate:** Stage A complete, founder/legal approval received  
**Exit Gate:** Feature implemented, synthetic tests passing, ready for staging deployment

**Status (2026-12-24):** Not started — Stage A Deliverables 2–4 are drafts under review (#818/#819/#820 not accepted), Deliverable 5 remains with its assignee (#821) and Deliverable 6 (#822) is pending. D7 criteria below follow the 2026-12-16 amendment; author-deleted public-text quarantine is **conditionally approved direction only, DO NOT IMPLEMENT** pending legal/engineering/disclosure/separate production approval.

---

## 🔐 Prerequisites (Before Starting)

- [ ] Stage A deliverables reviewed and approved
- [ ] Founder decisions on open questions received
- [ ] Legal review of GDPR analysis complete
- [ ] Authorization to proceed with implementation received
- [ ] Implementation branch created (e.g., `feat/account-deletion`)

---

## 📋 Phase 1: Database Schema Changes

- [ ] Add `deleted` status to AccountStatus enum
- [ ] Create AccountDeletion model for workflow tracking
- [ ] Create DeletionStatus enum (pending, emailSent, emailVerified, inProgress, completed, failed)
- [ ] Create ReservedUsername model for username reservation (D9)
- [ ] Create ModerationHold / D7 evidence model for amended evidence workflow (preliminary screening and qualified retention, trusted UTC timestamps) — **no quarantine store while blocked**
- [ ] Add trusted server UTC `authorizedAt` and immutable expiry fields (screening deadline 14×24h, qualified deadline 30×24h from same `authorizedAt`)
- [ ] Add fields to User model for deletion workflow (emailToken, emailTokenExpiry, deletionRequestedAt)
- [ ] Add DeletionReceipt model for post-completion records (D8)
- [ ] Run Prisma migration to apply schema changes
- [ ] Verify migration in development environment
- [ ] Document schema changes for operations team

**Issue Requirements:**
- [ ] D1: "Member-facing states: active or permanently deleted"
- [ ] D2: Email verification link tracking (30-min TTL)
- [ ] D7: Moderation evidence workflow tracking (amended 14/30 elapsed-day clocks; quarantine blocked)
- [ ] D8: Deletion completion verification
- [ ] D9: Username reservation

**Essay Principles:**
- [ ] "No voluntary pause, hibernation, or account reactivation"
- [ ] "Deletion terminates the original account and its privileges"

---

## 📋 Phase 2: Backend Core Infrastructure

### 2.1 Email Service Integration

- [ ] Configure SendGrid for deletion verification emails
- [ ] Create email template for verification link
- [ ] Create email template for completion receipt (D8)
- [ ] Implement token generation (secure random, 30-min expiry)
- [ ] Implement token validation (single-use check)
- [ ] Implement token invalidation on resend
- [ ] Document email delivery failure handling

### 2.2 Session Management

- [ ] Identify all session storage mechanisms (JWT, cookies, etc.)
- [ ] Implement session revocation for deleted accounts
- [ ] Implement token invalidation across all services
- [ ] Document session cleanup procedures

### 2.3 Audit Logging

- [ ] Create audit log schema/model for deletion events
- [ ] Implement logging for each deletion step
- [ ] Implement logging for email verification events
- [ ] Implement logging for session revocation
- [ ] Implement logging for moderation holds
- [ ] Document audit log retention policy

### 2.4 Moderation Evidence Workflow (D7, 2026-12-16 amendment)

- [ ] Capture trusted server UTC `authorizedAt` at valid deletion authorization (email-link activation)
- [ ] Implement 14-elapsed-day (14 × 24h) preliminary screening window from `authorizedAt`
- [ ] Implement 30-elapsed-day (30 × 24h) qualified-evidence maximum from the same `authorizedAt`, inclusive of screening
- [ ] Implement automatic preliminary screening for pending reports on the reported incident only
- [ ] Implement evidence isolation (incident-specific and minimum necessary context only; exclude unrelated posts/votes/profiles/DMs)
- [ ] Implement reviewer qualification workflow (credible safety or credible serious/material Terms violation; reviewer identity, timestamp, written justification)
- [ ] Implement automatic expiry/purge independent of staff action at 14/30 deadlines; earlier erasure when purpose ends
- [ ] Implement non-reset guarantees: retries, delayed completion, partial failures, late reports, moderator reopening and backup restore never reset or extend either clock
- [ ] Implement audit trail for moderation holds and restricted access
- [ ] Implement late report handling (no revived evidence, no renewed automatic screening hold)
- [ ] Implement separate documented lawful-exception workflow (scope, approval, access, own expiry/review)
- [ ] Keep ordinary account deletion parallel; no account-wide hold
- [ ] **DO NOT IMPLEMENT** author-deleted public-text quarantine while blocked; fail closed if attempted; separate legal/engineering/disclosure/production approval required before any work

**Issue Requirements:**
- [ ] D2: "Single-use, account/action-bound email confirmation link"
- [ ] D2: "It expires after 30 minutes; issuing another link invalidates earlier links"
- [ ] D7: "The hold lasts at most 14 elapsed days (14 × 24 hours) from valid deletion authorization, recorded by a trusted server UTC timestamp"
- [ ] D7: "Qualifying evidence may be kept for a maximum of 30 elapsed days (30 × 24 hours) from the same valid deletion authorization, inclusive of the 14-day preliminary period"
- [ ] D7: "Automatic expiration is mandatory... erase earlier when the justified investigation concludes"
- [ ] D7: "Retries, delayed completion, partial failures, late reports, moderator reopening and backup restoration never reset or extend the deadline"
- [ ] D7: "Record reviewer identity, timestamp and written incident-specific justification"
- [ ] D7: "Author-deleted public-text quarantine: DO NOT IMPLEMENT; conditionally approved design direction only; blocked pending legal/engineering/disclosure/production approval; if ever approved item-level max 30 elapsed days from trusted content-deletion event"
- [ ] D8: "Send a post-completion receipt to the former verified email address"

**Essay Principles:**
- [ ] "Investigate and document how to preserve necessary reported evidence safely"
- [ ] "Escalate alternatives for founder/legal approval rather than silently selecting a new trigger"

---

## 📋 Phase 3: Backend Account Deletion Workflow

### 3.1 Request Account Deletion Mutation

- [ ] Implement fresh authentication check
- [ ] Implement consequence disclosure (what survives, what's removed)
- [ ] Generate email verification token (30-min TTL)
- [ ] Store token in AccountDeletion record
- [ ] Send verification email via SendGrid
- [ ] Handle email delivery failures
- [ ] Implement cancellation before email verification
- [ ] Implement token resend (invalidates previous tokens)

### 3.2 Confirm Account Deletion Mutation

- [ ] Validate email token (single-use, 30-min TTL check)
- [ ] Mark deletion as email-verified
- [ ] Revoke all active sessions
- [ ] Trigger per-domain deletion operations (Phase 4)
- [ ] Implement idempotent execution (retries converge)
- [ ] Implement partial-failure recovery (resume from checkpoint)
- [ ] Implement cross-store verification (every operation verified)
- [ ] Send completion receipt email (D8)
- [ ] Mark deletion as completed
- [ ] Handle failure states and retry logic

### 3.3 Cancellation Workflow

- [ ] Implement cancellation before email verification
- [ ] Invalidate pending tokens on cancellation
- [ ] Restore account to active state
- [ ] Document that no cancellation is possible after email verification

**Issue Requirements:**
- [ ] D2: "Require fresh authentication through the member's supported sign-in method"
- [ ] D2: "Show the material and irreversible consequences"
- [ ] D2: "Require explicit in-app confirmation"
- [ ] D2: "Give members an opportunity to delete their own contributions before closing the account"
- [ ] D2: "Send a single-use, account/action-bound email confirmation link"
- [ ] D2: "Until a valid link is used, the member may cancel"
- [ ] D2: "On valid email authorization, revoke account access and start irreversible deletion"
- [ ] D2: "No voluntary grace/recovery period"
- [ ] D2: "The server resolves the target account from trusted authentication/authorization context, never a client-selected user ID"
- [ ] D8: "A member may cancel until they activate the valid email authorization link"
- [ ] D8: "Afterward, revoke access and initiate irreversible deletion promptly"

**Essay Principles:**
- [ ] "Deletion is irreversible; no hibernation or reactivation"
- [ ] "No self-service recovery period"

---

## 📋 Phase 4: Backend Per-Domain Deletion Operations

### 4.1 Disassociate Public Contributions (D3, D4)

- [ ] Create "Deleted member" system user (or use special identifier)
- [ ] Update Post.userId to "Deleted member" for all user's posts
- [ ] Update Comment.userId to "Deleted member" for all user's comments
- [ ] Update Quote.userId to "Deleted member" for all user's quotes
- [ ] Update Vote.userId to "Deleted member" for all user's unwithdrawn votes
- [ ] Update Message.userId to "Deleted member" for all user's messages
- [ ] Preserve aggregate vote counts (unwithdrawn votes remain in totals)
- [ ] Withdraw deleted votes (remove from aggregates)
- [ ] Update Post.votedBy Json field (remove deleted user references)
- [ ] Update Post.approvedBy/rejectedBy/reportedBy/bookmarkedBy arrays (remove deleted user)
- [ ] Update denormalized vote counts (upvotes, downvotes)

### 4.2 Handle Message Rooms (D4, D5)

- [ ] Remove deleted user from MessageRoom.userIds arrays
- [ ] Mark DM rooms as read-only (prevent new messages)
- [ ] Mark post-chat rooms as read-only if post is deleted
- [ ] Preserve MessageRoom records (for history)
- [ ] Update lastSeenMessages (remove deleted user entries)

### 4.3 Remove Social Graph (D6)

- [ ] Delete all BuddyRelationship records (incoming and outgoing)
- [ ] Delete all UserBlock records (incoming and outgoing)
- [ ] Clear User.followingIds array
- [ ] Clear User.followerIds array (for all followers)
- [ ] Clear User.blockedUserIds array
- [ ] Cancel pending Buddy requests
- [ ] Update dependent counts (buddy count, follower count, following count)
- [ ] Clear obsolete notifications (follow requests, buddy requests)
- [ ] Update Tag.adminIds/allowedUserIds arrays (remove deleted user)

### 4.4 Handle Moderation Reports (D7, 2026-12-16 amendment)

- [ ] Detect pending UserReport records at valid deletion authorization
- [ ] Detect pending BotReport records at valid deletion authorization
- [ ] Trigger 14-elapsed-day preliminary incident-specific screening hold anchored to trusted server UTC `authorizedAt`
- [ ] Keep ordinary account deletion running in parallel; no account-wide hold
- [ ] Isolate incident-specific evidence (reported item, minimum context, reason, relevant timestamps)
- [ ] Exclude unrelated posts, votes, profile info, DMs
- [ ] Qualify evidence (authorized reviewer, credible safety or serious/material Terms violation, identity/timestamp/written justification) or let the preliminary hold expire at day 14
- [ ] Schedule 30-elapsed-day (30 × 24h) maximum from the same `authorizedAt`, inclusive of screening; earlier purge when purpose ends
- [ ] Schedule automatic purge at the 14/30 deadlines independent of staff action
- [ ] Handle late reports (no clock reset, no revived expired evidence, no renewed automatic screening hold)
- [ ] Preserve deadlines across retries, delayed completion, partial failures, moderator reopening and restore replay
- [ ] **DO NOT IMPLEMENT** author-deleted public-text quarantine while blocked; no quarantine retention/access/claim

### 4.5 Reserve Username and Permit Verified Email Reuse (D9)

- [ ] Reserve deleted user's username in ReservedUsername table
- [ ] Document that username cannot be reused (even by same person)
- [ ] Allow freshly verified email reuse with new internal ID (new User record)
- [ ] Prevent new account from inheriting old account's data
- [ ] Update old profile URLs to resolve to "Deleted member" (never rebind)

### 4.6 Update Account Status

- [ ] Update User.accountStatus to 'deleted'
- [ ] Update User.password to null (or remove)
- [ ] Clear User.email (or replace with hashed identifier for receipt)
- [ ] Update User.avatar to default "Deleted member" avatar
- [ ] Clear User.bio, location, website, companyName
- [ ] Preserve User.id (for referential integrity)

### 4.7 Cleanup Derived Records

- [ ] Delete UserReputation records
- [ ] Delete Presence records
- [ ] Delete Typing records
- [ ] Delete Notification records (or disassociate)
- [ ] Delete Activity records (or disassociate)
- [ ] Delete Reaction records (or disassociate)
- [ ] Delete Collection records (or disassociate)
- [ ] Handle TermsAcceptance records (per legal guidance)
- [ ] Handle VoteLog records (per legal guidance)
- [ ] Handle UserInvite records (per legal guidance)

**Issue Requirements:**
- [ ] D3: "On account deletion, the member's remaining public contributions stay visible with the neutral attribution 'Deleted member'"
- [ ] D3: "Previously unwithdrawn votes remain in aggregate totals after the voter's account is deleted"
- [ ] D3: "Individual voter-to-account attribution/history must be removed"
- [ ] D3: "Account deletion alone does not decrement existing counts"
- [ ] D4: "Deleting an original post removes its source text from ordinary public display and leaves a stable deleted-post placeholder at its original permalink"
- [ ] D4: "The entire chronological chat on a deleted original post becomes read-only"
- [ ] D5: "After one participant permanently deletes their account, the other participant retains the one-to-one DM history"
- [ ] D5: "The departed member appears as 'Deleted member' without a functioning profile link"
- [ ] D5: "The room becomes read-only"
- [ ] D6: "Remove all incoming and outgoing Buddy, Follow, and UserBlock relationships"
- [ ] D6: "Cancel pending Buddy requests"
- [ ] D6: "Update dependent counts/views/indexes"
- [ ] D6: "Shared DM rooms follow D5 and must survive independently of Buddy status"
- [ ] D7: "Preliminary screening is at most 14 elapsed days from valid deletion authorization (trusted server UTC `authorizedAt`)"
- [ ] D7: "Qualified evidence is at most 30 elapsed days from the same valid deletion authorization, inclusive of screening; earlier when purpose ends"
- [ ] D7: "Longer retention only under a separate documented lawful exception"
- [ ] D7: "Author-deleted public-text quarantine DO NOT IMPLEMENT; blocked pending legal/engineering/disclosure/production approval"
- [ ] D9: "Former usernames are reserved against reuse, including reuse by the same person"
- [ ] D9: "A previously used email address may register a new account after fresh verification"
- [ ] D9: "Use a new internal ID, with no inherited posts, votes, DMs, social relationships, permissions or historic attribution"

**Essay Principles:**
- [ ] "Removing an account identifier does not guarantee anonymity when text or third-party copies remain identifying"
- [ ] "Conversational stewardship does not establish joint copyright"
- [ ] "Valid safety/privacy/copyright/legal interventions may override the ordinary default"

---

## 📋 Phase 5: Backend Read-Only Enforcement

### 5.1 Post-Chat Read-Only

- [ ] Update createMessage mutation to check if post is deleted
- [ ] Prevent new messages in deleted post's chat
- [ ] Prevent new votes on deleted post
- [ ] Prevent new reactions in deleted post's chat
- [ ] Allow users to delete their own earlier messages (D4)
- [ ] Allow users to withdraw their own earlier votes (D4)
- [ ] Allow users to report content (D4)

### 5.2 DM Room Read-Only

- [ ] Update createMessage mutation to check if participant is deleted
- [ ] Prevent new messages to deleted account
- [ ] Update GraphQL subscriptions to prevent sending to deleted account
- [ ] Update message room queries to mark as read-only
- [ ] Allow recipient to report abuse from retained correspondence (D5)

**Issue Requirements:**
- [ ] D4: "The entire chronological chat on a deleted original post becomes read-only for new participation"
- [ ] D4: "Prohibit new chat messages, votes, vote-direction changes and other new engagement in UI and backend/subscriptions"
- [ ] D4: "Members may still delete their own earlier messages, withdraw earlier votes, report content"
- [ ] D5: "The room becomes read-only, with no messages permitted to the deleted account"

**Essay Principles:**
- [ ] "Distinguish live-system verified completion from later restricted backup/processor expiration"

---

## 📋 Phase 6: Frontend Implementation

### 6.1 Account Deletion UI

- [ ] Create /settings/delete-account page
- [ ] Implement consequence disclosure (what survives, what's removed)
- [ ] Implement explicit confirmation checkbox
- [ ] Implement "Send Verification Email" button
- [ ] Implement "email sent" confirmation page
- [ ] Implement 30-minute expiry warning
- [ ] Implement "Resend Email" button (with fresh authentication)
- [ ] Implement "Cancel" button (before email verification)

### 6.2 Email Verification Flow

- [ ] Create /account/delete/confirm page (with token parameter)
- [ ] Implement token validation on page load
- [ ] Implement "Confirm Deletion" button
- [ ] Implement "deletion in progress" page
- [ ] Implement "deletion completed" page
- [ ] Implement "invalid or expired token" error page
- [ ] Implement redirect to home after completion

### 6.3 "Deleted Member" Rendering

- [ ] Update user display components to check accountStatus
- [ ] Render "Deleted member" for deleted accounts
- [ ] Remove profile links for deleted accounts
- [ ] Update post author display
- [ ] Update comment author display
- [ ] Update quote author display
- [ ] Update message author display
- [ ] Update vote attribution display

### 6.4 Read-Only UI

- [ ] Update post-chat UI to show read-only state
- [ ] Disable message input for deleted post chats
- [ ] Disable vote buttons for deleted post chats
- [ ] Disable reaction buttons for deleted post chats
- [ ] Show "This chat is read-only" message
- [ ] Update DM room UI to show read-only state
- [ ] Disable message input for deleted account DMs
- [ ] Show "This conversation is read-only" message
- [ ] Keep "Delete Message" option for users' own messages (D4)
- [ ] Keep "Withdraw Vote" option for users' own votes (D4)
- [ ] Keep "Report" option for all users (D4, D5)

### 6.5 Username/Email Handling

- [ ] Update signup form to check username reservation
- [ ] Show "This username is reserved" error for reserved usernames
- [ ] Allow freshly verified email reuse with new account
- [ ] Ensure new account has no inherited data
- [ ] Update profile URL routing to handle deleted accounts
- [ ] Show "Deleted member" for old profile URLs

**Issue Requirements:**
- [ ] D2: "Show the material and irreversible consequences"
- [ ] D2: "Require explicit in-app confirmation"
- [ ] D3: "The member's remaining public contributions stay visible with the neutral attribution 'Deleted member'"
- [ ] D4: "The entire chronological chat on a deleted original post becomes read-only"
- [ ] D5: "The departed member appears as 'Deleted member' without a functioning profile link"
- [ ] D5: "The room becomes read-only"
- [ ] D9: "Old profile URLs and mentions resolve only to inert generic deleted-member references"

**Essay Principles:**
- [ ] "Privacy Notice is a promise document. Don't promise what the house cannot deliver"

---

## 📋 Phase 7: Infrastructure and Operations

### 7.1 Monitoring and Alerting

- [ ] Set up monitoring for deletion failures
- [ ] Set up alerting for incomplete deletions
- [ ] Set up monitoring for email delivery failures
- [ ] Set up alerting for moderation hold expirations
- [ ] Set up logging for all deletion operations
- [ ] Create operational dashboard for deletion metrics

### 7.2 Backup and Recovery

- [ ] Document backup schedules
- [ ] Document backup retention periods
- [ ] Implement backup restoration replay (before restored data becomes available)
- [ ] Ensure previously completed deletions are reapplied after restore
- [ ] Document legal hold handling in backups

### 7.3 Documentation

- [ ] Write operator runbook for account deletion
- [ ] Write troubleshooting guide for common failures
- [ ] Write escalation procedures for edge cases
- [ ] Document manual identity verification procedures
- [ ] Document legally authorized representative workflows
- [ ] Document moderation evidence review procedures

**Issue Requirements:**
- [ ] D8: "Verify restored-backup deletion replay before restored data becomes available to ordinary application use"
- [ ] D8: "Previously completed deletions are reapplied after backup restore"
- [ ] "A responsible operator is assigned"

**Essay Principles:**
- [ ] "Distinguish live-system verified completion from later restricted backup/processor expiration"

---

## 🎯 Stage B Exit Gate

- [ ] All database schema changes applied and verified
- [ ] Backend account deletion workflow implemented
- [ ] All per-domain deletion operations implemented
- [ ] Read-only enforcement implemented
- [ ] Frontend account deletion UI implemented
- [ ] "Deleted member" rendering implemented
- [ ] Read-only UI implemented
- [ ] Username/email reservation implemented
- [ ] Amended D7 moderation evidence workflow implemented (14/30 elapsed days from valid deletion authorization; no account-wide hold; automatic expiry)
- [ ] Author-deleted public-text quarantine explicitly blocked/unimplemented (unless separately approved after all gates)
- [ ] Email service integration complete
- [ ] Session revocation implemented
- [ ] Audit logging implemented
- [ ] Monitoring and alerting configured
- [ ] Operator documentation complete
- [ ] Unit tests passing
- [ ] Integration tests passing
- [ ] Synthetic data tests passing (from Stage A Deliverable 5)
- [ ] Security review complete
- [ ] Privacy review complete
- [ ] Code review complete
- [ ] Ready for staging deployment

---

## 📚 References

- [Issue #576](https://github.com/QuoteVote/quotevote-next/issues/576)
- Stage A deliverables (data inventory, security assessment, runbook, GDPR analysis, QA plan, privacy readiness)
- Founder decisions on open questions
- Legal review of GDPR analysis

---

## 📝 Notes

**Dependencies:**
- Stage A complete (Deliverables 2–4 drafts under review; 5–6 pending)
- Founder/legal approval
- SendGrid account configured
- Trusted server UTC clock and automatic expiry scheduling verified
- Author-deleted public-text quarantine blocked pending legal/engineering/disclosure/separate production approval

**Risks:**
- Email delivery failures
- Network timeouts during deletion
- Partial failures requiring manual intervention
- GDPR compliance uncertainties
- Backup restoration edge cases

**Mitigations:**
- Idempotent execution
- Partial-failure recovery
- Comprehensive logging
- Manual intervention procedures
- Legal review before production
