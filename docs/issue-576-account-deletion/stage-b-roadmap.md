# Stage B: Implementation Roadmap

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Purpose:** Build the actual account deletion feature  
**Entry Gate:** Stage A complete, founder/legal approval received  
**Exit Gate:** Feature implemented, synthetic tests passing, ready for staging deployment

**Status (2026-12-30):** Not started as a self-service build — every Stage A deliverable is **In Progress** in an open PR (Deliverable 1 #984, 2 #985, 3 #987, 4 #988, 5 #972 approved but not merged, 6 #989; none merged, none accepted or implemented; #983 merges last). **2026-12-25 launch scope update (top of #576):** for v2.0, account closure and eligible deletion requests use the **manual email process** in #566 — the published Privacy Notice at `/privacy` tells members to email `admin@quote.vote` and promises a reply within 30 days — with intake, operator handling and the request log tracked in #819; the self-service flow below stays tracked in #576 for later delivery. D7 criteria below follow the 2026-12-16 amendment as narrowed by that update: the 14-day screening window and 30-day ordinary maximum apply, in future incident-evidence design, **only to credible reports of serious misconduct or safety issues** and are **design criteria until they are enforceable and verified**. Any separate quarantine for member-deleted content is **out of release and current implementation scope**; the earlier conditional proposal is historical context only and does not authorize implementation or changes to live retention.

**What is already on `main` (verified 2026-12-30 against `upstream/main` `620de10a`):** this roadmap predates several changes and is not a blank slate. Shipped: disabled accounts are refused in the GraphQL context, on subscriptions and on refresh, and `disableUser`/`enableUser` are the moderator write path with append-only `StaffAction` audit rows (#835; `context.ts:124-126`, `subscriptions.ts:95-127`, `userResolver.ts:1288-1355`); since #978 the sign-in reply for a closed account is shown only after the password matches (`authentication.ts:272-286`); staff can remove a post (admins; moderators on a post someone else reported, with a `content_removed` `StaffAction`) and admins can delete comments, quotes and votes (`app/data/resolvers/postsResolver.ts:56-70,594-617`, `commentResolver.ts:168-186`, `quoteResolver.ts:143-161`, `voteResolver.ts:482-500`); an operator utility erases one closed account's reputation and invitation links (#959, `pnpm users:erase-reputation`; #944 open for wiring it into deletion); encrypted backup/restore tooling and a scheduled backup job exist (#870); the frontend uses the Buddy and UserBlock APIs (#582) and `getRoster` is removed (#900). Still missing: any deletion request flow (the Settings button is disabled, `quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:180-199`), a deletion status distinct from `disabled`, "Deleted member" attribution, bulk and social-graph cleanup, the D8 verification ledger and receipt, the D7 evidence workflow and D9 identifier reservation. Phase 2's "Audit Logging" should therefore build on `StaffAction` rather than assume no audit log exists, and Phase 4's account-status work should start from the existing `disabled` state and its gates.

---

## 🔐 Prerequisites (Before Starting)

- [ ] Stage A deliverables reviewed and approved
- [ ] Founder decisions on open questions received
- [ ] Legal review of GDPR analysis complete
- [ ] Authorization to proceed with implementation received
- [ ] Implementation branch created (e.g., `feat/account-deletion`)

---

## 📋 Phase 1: Database Schema Changes

- [ ] Add `deleted` status to AccountStatus enum (today: `active`, `disabled`, `suspended`, `pending` — `prisma/schema/enums.prisma`)
- [ ] Create AccountDeletion model for workflow tracking
- [ ] Create DeletionStatus enum (pending, emailSent, emailVerified, inProgress, completed, failed)
- [ ] Create ReservedUsername model for username reservation (D9)
- [ ] Create ModerationHold / D7 evidence model for the evidence workflow — credible reports of serious misconduct or safety issues only (preliminary screening and qualified retention, trusted UTC timestamps) — **no member-deleted-content quarantine store** (out of scope) *(design criteria until enforceable and verified)*
- [ ] Add trusted server UTC `authorizedAt` and immutable expiry fields (screening deadline 14×24h, qualified deadline 30×24h from same `authorizedAt`, for credible reports of serious misconduct or safety issues only)
- [ ] Add fields to User model for deletion workflow (emailToken, emailTokenExpiry, deletionRequestedAt)
- [ ] Add DeletionReceipt model for post-completion records (D8)
- [ ] Run Prisma migration to apply schema changes
- [ ] Verify migration in development environment
- [ ] Document schema changes for operations team

**Issue Requirements:**
- [ ] D1: "Member-facing states: active or permanently deleted"
- [ ] D2: Email verification link tracking (30-min TTL)
- [ ] D7: Moderation evidence workflow tracking (amended 14/30 elapsed-day clocks, for credible reports of serious misconduct or safety issues only; no member-deleted-content quarantine store — out of scope)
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
- [ ] Keep the existing SendGrid integration (`app/data/utils/send-grid-mail.ts`) and its address redaction in logs (#858); do not log the recipient address
- [ ] Implement token generation (secure random, 30-min expiry)
- [ ] Implement token validation (single-use check)
- [ ] Implement token invalidation on resend
- [ ] Document email delivery failure handling

### 2.2 Session Management

*(Today a `disabled` account is already refused at sign-in, on refresh, in the GraphQL context and on subscriptions — #835, `app/context.ts:124-126`, `app/subscriptions.ts:95-127`, `app/data/utils/wsSession.ts:25,65-77`. The items below extend revocation to a deleted account.)*

- [ ] Identify all session storage mechanisms (JWT, cookies, etc.)
- [ ] Implement session revocation for deleted accounts
- [ ] Implement token invalidation across all services
- [ ] Document session cleanup procedures

### 2.3 Audit Logging

*(An append-only `StaffAction` log already records staff decisions — role changes, invite decisions, `user_disabled`, `user_enabled`, `content_removed`; `prisma/schema/user.prisma:97-110`, `app/data/utils/staffActions.ts:15-36`. The items below add the per-deletion ledger; they do not replace `StaffAction`.)*

- [ ] Create the deletion verification ledger for deletion events (extends, and must not replace, the existing append-only `StaffAction` staff log)
- [ ] Implement logging for each deletion step
- [ ] Implement logging for email verification events
- [ ] Implement logging for session revocation
- [ ] Implement logging for moderation holds
- [ ] Document audit log retention policy

### 2.4 Moderation Evidence Workflow (D7, 2026-12-16 amendment as narrowed by the 2026-12-25 launch scope update)

> **Scope (2026-12-25 launch scope update, top of #576):** the 14-day screening window and 30-day ordinary maximum apply **only to credible reports of serious misconduct or safety issues**. Retain only the specific reported item and necessary context, restrict access, and remove the evidence when review ends, subject to any applicable legal requirement. These limits are **design criteria until they are enforceable and verified**. Member-deleted-content quarantine is **out of release and current implementation scope**.

- [ ] Limit the workflow to credible reports of serious misconduct or safety issues (not every unresolved report)
- [ ] Capture trusted server UTC `authorizedAt` at valid deletion authorization (email-link activation)
- [ ] Implement 14-elapsed-day (14 × 24h) preliminary screening window from `authorizedAt`
- [ ] Implement 30-elapsed-day (30 × 24h) qualified-evidence maximum from the same `authorizedAt`, inclusive of screening
- [ ] Implement automatic preliminary screening for such pending reports on the specific reported item and necessary context only
- [ ] Implement evidence isolation (incident-specific and minimum necessary context only; exclude unrelated posts/votes/profiles/DMs)
- [ ] Implement reviewer qualification workflow (credible report of serious misconduct or a safety issue; designated moderator/administrator; reviewer identity, timestamp, written justification)
- [ ] Implement automatic expiry/purge independent of staff action at 14/30 deadlines; earlier removal when review ends
- [ ] Restrict access to qualified evidence (role-restricted, logged)
- [ ] Implement non-reset guarantees: retries, delayed completion, partial failures, late reports, moderator reopening and backup restore never reset or extend either clock
- [ ] Implement audit trail for moderation holds and restricted access
- [ ] Implement late report handling (no revived evidence, no renewed automatic screening hold)
- [ ] Implement separate documented lawful-exception workflow (scope, approval, access, own expiry/review)
- [ ] Keep ordinary account deletion parallel; no account-wide hold
- [ ] **Do not build any member-deleted-content quarantine** — out of release and current implementation scope (2026-12-25 launch scope update); no quarantine store, retention, access path or receipt wording; fail closed if attempted

**Issue Requirements:**
- [ ] D2: "Single-use, account/action-bound email confirmation link"
- [ ] D2: "It expires after 30 minutes; issuing another link invalidates earlier links"
- [ ] D7: "The hold lasts at most 14 elapsed days (14 × 24 hours) from valid deletion authorization, recorded by a trusted server UTC timestamp" *(applies to credible reports of serious misconduct or safety issues)*
- [ ] D7: "Qualifying evidence may be kept for a maximum of 30 elapsed days (30 × 24 hours) from the same valid deletion authorization, inclusive of the 14-day preliminary period" *(applies to credible reports of serious misconduct or safety issues; retain only the specific reported item and necessary context)*
- [ ] D7: "Automatic expiration is mandatory... erase earlier when the justified investigation concludes" *(2026-12-25 wording: remove the evidence when review ends, subject to any applicable legal requirement)*
- [ ] D7: "Retries, delayed completion, partial failures, late reports, moderator reopening and backup restoration never reset or extend the deadline"
- [ ] D7: "Record reviewer identity, timestamp and written incident-specific justification"
- [ ] D7 (2026-12-25 launch scope update): "These limits are design criteria until they are enforceable and verified."
- [ ] D7 (2026-12-25 launch scope update): "Limit the preliminary 14-day screening window and 30-day ordinary maximum to credible reports of serious misconduct or safety issues. Retain only the specific reported item and necessary context, restrict access, and remove the evidence when review ends, subject to any applicable legal requirement. These limits are design criteria until they are enforceable and verified. Leave any separate quarantine for member-deleted content out of the release and current implementation scope. The earlier conditional proposal is historical context; it does not authorize implementation or changes to live retention."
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

### 4.4 Handle Moderation Reports (D7, 2026-12-16 amendment as narrowed 2026-12-25)

- [ ] Consider only credible reports of serious misconduct or safety issues for the screening and retention limits
- [ ] Detect pending UserReport records at valid deletion authorization
- [ ] Detect pending BotReport records at valid deletion authorization
- [ ] Trigger 14-elapsed-day preliminary incident-specific screening hold anchored to trusted server UTC `authorizedAt`
- [ ] Keep ordinary account deletion running in parallel; no account-wide hold
- [ ] Isolate incident-specific evidence (specific reported item and necessary context, reason, relevant timestamps)
- [ ] Restrict access to the evidence and log each access
- [ ] Exclude unrelated posts, votes, profile info, DMs
- [ ] Qualify evidence (authorized reviewer, credible report of serious misconduct or a safety issue, identity/timestamp/written justification) or let the preliminary hold expire at day 14
- [ ] Schedule 30-elapsed-day (30 × 24h) maximum from the same `authorizedAt`, inclusive of screening; remove the evidence earlier when review ends
- [ ] Schedule automatic purge at the 14/30 deadlines independent of staff action
- [ ] Handle late reports (no clock reset, no revived expired evidence, no renewed automatic screening hold)
- [ ] Preserve deadlines across retries, delayed completion, partial failures, moderator reopening and restore replay
- [ ] **No member-deleted-content quarantine** — out of release and current implementation scope; no quarantine retention, access or claim

### 4.5 Reserve Username and Permit Verified Email Reuse (D9)

- [ ] Reserve deleted user's username in ReservedUsername table
- [ ] Document that username cannot be reused (even by same person)
- [ ] Allow freshly verified email reuse with new internal ID (new User record)
- [ ] Prevent new account from inheriting old account's data
- [ ] Update old profile URLs to resolve to "Deleted member" (never rebind)

### 4.6 Update Account Status

- [ ] Update User.accountStatus to 'deleted' (today the enum has `active`, `disabled`, `suspended`, `pending`, and `disabled` is what staff set to close an account on a deletion request — `enableUser` can reopen it)
- [ ] Update User.password to null (or remove)
- [ ] Clear User.email (or replace with hashed identifier for receipt)
- [ ] Update User.avatar to default "Deleted member" avatar
- [ ] Clear User.bio, location, website, companyName
- [ ] Preserve User.id (for referential integrity)

### 4.7 Cleanup Derived Records

- [ ] Delete the member's `policy_notice_sends` row (`PolicyNoticeSend`, #977 — one row per member per notice, keyed by `userId`, no expiry)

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
- [ ] D7: "Preliminary screening is at most 14 elapsed days from valid deletion authorization (trusted server UTC `authorizedAt`)" *(credible reports of serious misconduct or safety issues only)*
- [ ] D7: "Qualified evidence is at most 30 elapsed days from the same valid deletion authorization, inclusive of screening; earlier when review ends" *(retain only the specific reported item and necessary context; restrict access)*
- [ ] D7: "Longer retention only under a separate documented lawful exception"
- [ ] D7 (2026-12-25 launch scope update): member-deleted-content quarantine is out of release and current implementation scope; the earlier conditional proposal is historical context only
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

- [ ] Document the deployed backup schedule (the tooling is in the repo since #870; the deployed schedule is an infra fact — O7)
- [ ] Document the effective backup retention period (code default `BACKUP_KEEP_DAYS` = 14 in the scheduled job)
- [ ] Implement backup restoration replay (before restored data becomes available)
- [ ] Ensure previously completed deletions are reapplied after restore
- [ ] Document legal hold handling in backups

### 7.3 Documentation

- [ ] Write operator runbook for account deletion (the manual v2.0 procedure is tracked in #819; this item is the runbook for the automated flow)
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
- [ ] D7 moderation evidence workflow implemented for credible reports of serious misconduct or safety issues (14/30 elapsed days from valid deletion authorization; specific reported item and necessary context only; restricted access; removal when review ends; no account-wide hold; automatic expiry), and shown to be enforceable and verified
- [ ] Member-deleted-content quarantine absent (out of release and current implementation scope)
- [ ] Manual v2.0 procedure confirmed by operations for the live Privacy Notice's 30-day promise (#819 — mailbox owner, operator, escalation contact, verification method, request log)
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
- Stage A deliverables, all In Progress in open PRs on 2026-12-30 (1 #984, 2 #985, 3 #987, 4 #988, 5 #972 approved/not merged, 6 #989)
- Founder decisions on open questions
- Legal review of GDPR analysis

---

## 📝 Notes

**Dependencies:**
- Stage A complete — all six deliverables are In Progress in open PRs (1 #984, 2 #985, 3 #987, 4 #988, 5 #972 approved but not merged, 6 #989; none merged or accepted)
- Founder/legal approval
- SendGrid account configured
- Trusted server UTC clock and automatic expiry scheduling verified
- Member-deleted-content quarantine is out of release and current implementation scope (2026-12-25 launch scope update); nothing in this roadmap builds it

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
