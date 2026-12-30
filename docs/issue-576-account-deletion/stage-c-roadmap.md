# Stage C: Testing and Validation Roadmap

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Purpose:** Verify implementation against D1–D9 policy requirements  
**Entry Gate:** Stage B complete, feature implemented  
**Exit Gate:** All tests passing, security/privacy validated, ready for production deployment

**Status (2026-12-30):** Not started — Stage B not started; D7 criteria below follow the 2026-12-16 amendment as narrowed by the **2026-12-25 launch scope update** at the top of #576: the 14-day screening window and 30-day ordinary maximum apply, in future incident-evidence design, **only to credible reports of serious misconduct or safety issues**, retaining only the specific reported item and necessary context, with restricted access and removal when review ends, and are **design criteria until they are enforceable and verified**. Any separate quarantine for member-deleted content is **out of release and current implementation scope** (the earlier conditional proposal is historical context only); no test or implementation may create quarantine storage or claim quarantine retention. The other Stage A deliverables are **In Progress** in open PRs (1 #984, 2 #985, 3 #987, 4 #988, 6 #989; none merged). Deliverable 5 (#821) is **In Progress** in PR #972 — approved 2026-12-25, CI green, **not merged** — and its baseline tests already cover several of the items below on `main` (the disabled-account refusal, the #978 sign-in reply and the #959 erasure utility), so "Distinguish executed tests from proposed tests" starts from that suite rather than from nothing. While v2.0 runs the manual email process (2026-12-25 launch scope update), the checks that can be exercised today are those of the manual path documented in #819, not of the self-service flow below.

---

## 🔐 Prerequisites (Before Starting)

- [ ] Stage B implementation complete
- [ ] All backend mutations and workflows implemented
- [ ] All frontend UI components implemented
- [ ] Database migrations applied to test environment
- [ ] Test data fixtures created (synthetic accounts)
- [ ] Test environment configured (isolated from production)

---

## 📋 Phase 1: Unit Testing

### 1.1 Schema and Model Tests

- [ ] Test AccountDeletion model creation and updates
- [ ] Test ReservedUsername model creation and queries
- [ ] Test ModerationHold model creation and updates
- [ ] Test AccountStatus enum transitions (active → deleted)
- [ ] Verify all foreign key constraints maintained after deletion
- [ ] Verify referential integrity for disassociated records

### 1.2 Email Service Tests

- [ ] Test email token generation (secure random, correct length)
- [ ] Test email token expiration (30-min TTL)
- [ ] Test email token invalidation on resend
- [ ] Test single-use token enforcement
- [ ] Test email template rendering (verification link)
- [ ] Test email template rendering (completion receipt)
- [ ] Test email delivery failure handling

### 1.3 Moderation Evidence Tests (D7, 2026-12-16 amendment as narrowed by the 2026-12-25 launch scope update)

> **Scope (2026-12-25 launch scope update, top of #576):** the 14-day screening window and 30-day ordinary maximum apply **only to credible reports of serious misconduct or safety issues** and are **design criteria until they are enforceable and verified**. Member-deleted-content quarantine is **out of release and current implementation scope**, so it has no tests.

- [ ] Test trusted server UTC `authorizedAt` capture at valid deletion authorization
- [ ] Test that the limits apply only to credible reports of serious misconduct or safety issues (an ordinary unresolved report triggers no hold and no retention)
- [ ] Test 14-elapsed-day (14 × 24h) preliminary screening calculation from `authorizedAt`
- [ ] Test 30-elapsed-day (30 × 24h) qualified-evidence maximum from the same `authorizedAt`, inclusive of screening
- [ ] Test elapsed boundaries day 0/8/14/15/29/30 (no calendar-date/timezone arithmetic)
- [ ] Test evidence isolation (specific reported item and necessary context only)
- [ ] Test restricted access (role-restricted) and its audit trail
- [ ] Test automatic expiry/purge at the 14-day screening deadline and 30-day qualified deadline, independent of staff action; earlier when review ends
- [ ] Test reviewer qualification workflow and documented lawful exceptions
- [ ] Test non-reset on retries, delayed completion, partial failures, late reports, moderator reopening and restore replay
- [ ] Test late report handling (no revived expired evidence, no renewed automatic screening hold)
- [ ] Test that no member-deleted-content quarantine store, retention, access path or wording exists (out of release and current implementation scope)

### 1.4 Per-Domain Operation Tests

- [ ] Test Post disassociation (userId → "Deleted member")
- [ ] Test Comment disassociation (userId → "Deleted member")
- [ ] Test Quote disassociation (userId → "Deleted member")
- [ ] Test Vote disassociation (userId → "Deleted member")
- [ ] Test Message disassociation (userId → "Deleted member")
- [ ] Test aggregate vote preservation (unwithdrawn votes)
- [ ] Test vote withdrawal (remove from aggregates)
- [ ] Test Post.votedBy Json field cleanup
- [ ] Test Post.approvedBy/rejectedBy/reportedBy/bookmarkedBy array cleanup
- [ ] Test MessageRoom.userIds array cleanup
- [ ] Test BuddyRelationship deletion (incoming and outgoing)
- [ ] Test UserBlock deletion (incoming and outgoing)
- [ ] Test User.followingIds/followerIds/blockedUserIds array cleanup
- [ ] Test dependent count updates (buddy, follower, following counts)
- [ ] Test notification cleanup (follow requests, buddy requests)
- [ ] Test Tag.adminIds/allowedUserIds array cleanup
- [ ] Test ReservedUsername creation
- [ ] Test UserReputation deletion (stored and embedded score) — the #959 operator utility is the starting point
- [ ] Test PolicyNoticeSend deletion (the member's `policy_notice_sends` row)
- [ ] Test Presence deletion
- [ ] Test Typing deletion

### 1.5 Read-Only Enforcement Tests

- [ ] Test createMessage rejection for deleted post chat
- [ ] Test createMessage rejection for deleted account DM
- [ ] Test vote rejection for deleted post
- [ ] Test reaction rejection for deleted post chat
- [ ] Test user's own message deletion still allowed (D4)
- [ ] Test user's own vote withdrawal still allowed (D4)
- [ ] Test report submission still allowed (D4, D5)

### 1.6 Username/Email Tests

- [ ] Test username reservation prevents reuse
- [ ] Test reserved username returns error on signup
- [ ] Test freshly verified email reuse creates a new internal ID
- [ ] Test new account has no inherited data
- [ ] Test old profile URLs resolve to "Deleted member"

**Issue Requirements:**
- [ ] "Synthetic-data fixtures and QA plan for D1–D9"
- [ ] "Distinguish executed tests from proposed tests and cite results"

**Essay Principles:**
- [ ] "Do not imply features are deployed"

---

## 📋 Phase 2: Integration Testing

### 2.1 Account Deletion Workflow Integration

- [ ] Test complete deletion flow: request → email → confirm → complete
- [ ] Test fresh authentication requirement
- [ ] Test consequence disclosure display
- [ ] Test explicit confirmation requirement
- [ ] Test email verification link (30-min TTL)
- [ ] Test token invalidation on resend
- [ ] Test cancellation before email verification
- [ ] Test session revocation after email verification
- [ ] Test completion receipt email
- [ ] Test idempotent execution (retry succeeds)
- [ ] Test partial-failure recovery (resume from checkpoint)

### 2.2 Cross-Model Integration

- [ ] Test Post disassociation + comment disassociation together
- [ ] Test Vote disassociation + aggregate preservation together
- [ ] Test MessageRoom cleanup + message disassociation together
- [ ] Test social graph cleanup + count updates together
- [ ] Test amended D7 screening/evidence track runs in parallel with ordinary deletion (no account-wide hold) and preserves incident isolation
- [ ] Test username reservation + email reuse together

### 2.3 GraphQL API Integration

- [ ] Test requestAccountDeletion mutation (authenticated)
- [ ] Test requestAccountDeletion mutation (unauthenticated)
- [ ] Test confirmAccountDeletion mutation (valid token)
- [ ] Test confirmAccountDeletion mutation (expired token)
- [ ] Test confirmAccountDeletion mutation (invalid token)
- [ ] Test confirmAccountDeletion mutation (replayed token)
- [ ] Test account deletion queries after completion
- [ ] Test the manual v2.0 path end to end with a synthetic account and mailbox: request received at `admin@quote.vote` → case logged → ownership confirmed → account closed (`disabled`) → access refused → erasure utility run → reply sent within 30 days stating what was deleted and what remains
- [ ] Test GraphQL subscriptions blocked for deleted accounts

### 2.4 Database Integration

- [ ] Test Prisma transactions for atomic operations
- [ ] Test rollback on partial failure
- [ ] Test concurrent deletion attempts
- [ ] Test deletion with pending reports
- [ ] Test deletion with active sessions
- [ ] Test deletion with unread notifications

**Issue Requirements:**
- [ ] "Synthetic end-to-end and security/privacy tests"
- [ ] "Deletion and restoration verification is demonstrable"

**Essay Principles:**
- [ ] "Verify restored-backup deletion replay before restored data becomes available to ordinary application use"

---

## 📋 Phase 3: End-to-End Testing

### 3.1 Synthetic Account Fixtures

- [ ] Create synthetic account: active user with posts, comments, quotes, votes
- [ ] Create synthetic account: active user with DMs (sender and recipient)
- [ ] Create synthetic account: active user with social relationships (Buddy/Follow/Block)
- [ ] Create synthetic account: active user with pending reports (reporter and reported)
- [ ] Create synthetic account: active user with legacy data (Roster, DirectMessage)
- [ ] Create synthetic account: active user with all of the above
- [ ] Document synthetic account creation procedures
- [ ] Document synthetic account cleanup procedures

### 3.2 D1 Account Lifecycle Tests

- [ ] Test active account state (visible profile, can participate)
- [ ] Test deletion request (account still active until email verified)
- [ ] Test email verified (account access revoked)
- [ ] Test deletion completed (account status = deleted)
- [ ] Test deleted account cannot log in
- [ ] Test deleted account cannot make API calls
- [ ] Test deleted account profile shows "Deleted member"
- [ ] Test no hibernation/pause state exists
- [ ] Test no reactivation mechanism exists

### 3.3 D2 Authorization Tests

*(Baseline already on `main` and covered by PR #972's baseline tests: a `disabled` account is refused at sign-in — with the closed-account reply only after the right password, #978, `authentication.ts:272-286` — on refresh, in the GraphQL context and on subscriptions, #835. The items below concern the self-service flow.)*

- [ ] Test fresh authentication required for deletion request
- [ ] Test stale session rejected
- [ ] Test consequence disclosure displayed
- [ ] Test explicit confirmation required
- [ ] Test email verification link sent to verified email
- [ ] Test setup-created admins, legacy/provenance-unknown accounts, and changed addresses require a fresh current-address challenge before deletion/export delivery
- [ ] Test 30-minute TTL enforced
- [ ] Test single-use token enforced
- [ ] Test token invalidation on resend
- [ ] Test cancellation before email verification
- [ ] Test session revocation after email verification
- [ ] Test server-trusted target ID (not client-selected)
- [ ] Test scanner-safe GET plus explicit JSON non-GET redemption through Apollo preflight/CORS; simple form/text requests fail before resolvers (#107/#918 baseline)
- [ ] Test rate limiting on deletion requests
- [ ] Test audit logging for all deletion events

### 3.4 D3 Public Contributions Tests

- [ ] Test Post disassociation (shows "Deleted member")
- [ ] Test Comment disassociation (shows "Deleted member")
- [ ] Test Quote disassociation (shows "Deleted member")
- [ ] Test Vote disassociation (shows "Deleted member")
- [ ] Test aggregate vote preservation (unwithdrawn votes remain in totals)
- [ ] Test vote withdrawal (remove from aggregates)
- [ ] Test voter-to-account link severed (no reconstructing voting history)
- [ ] Test deleted votes remain withdrawn (not resurrected)
- [ ] Test account deletion does not decrement existing counts
- [ ] Test original post deletion closes new voting
- [ ] Test vote withdrawal allowed after post closure

### 3.5 D4 Post/Chat Tests

- [ ] Test deleted post leaves stable permalink placeholder
- [ ] Test deleted post shows "Deleted member" attribution
- [ ] Test post-chat becomes read-only after post deletion
- [ ] Test new messages rejected in deleted post chat
- [ ] Test new votes rejected in deleted post chat
- [ ] Test new reactions rejected in deleted post chat
- [ ] Test user's own message deletion still allowed
- [ ] Test user's own vote withdrawal still allowed
- [ ] Test report submission still allowed
- [ ] Test independent quote-and-response survives source deletion
- [ ] Test chat message tombstone ("Message deleted by its author")
- [ ] Test deleted individual messages preserve ordering

### 3.6 D5 Direct Message Tests

- [ ] Test DM recipient retains history after sender deletion
- [ ] Test departed member shows "Deleted member"
- [ ] Test departed member has no functioning profile link
- [ ] Test DM room becomes read-only after sender deletion
- [ ] Test new messages rejected to deleted account
- [ ] Test GraphQL subscriptions cannot send to deleted account
- [ ] Test recipient can report abuse from retained correspondence
- [ ] Test no ordinary per-message delete/unsend/hide/archive
- [ ] Test no remove-conversation-from-inbox feature
- [ ] Test user profile/cached name not linked to deleted account
- [ ] Test notification previews updated

### 3.7 D6 Social Graph Tests

- [ ] Test incoming Buddy relationships removed
- [ ] Test outgoing Buddy relationships removed
- [ ] Test incoming Follow relationships removed
- [ ] Test outgoing Follow relationships removed
- [ ] Test incoming Block relationships removed
- [ ] Test outgoing Block relationships removed
- [ ] Test pending Buddy requests canceled
- [ ] Test dependent counts updated (buddy, follower, following)
- [ ] Test obsolete notifications cleared
- [ ] Test shared DM rooms survive independently of Buddy status
- [ ] Test unwithdrawn aggregate votes unaffected by social edge removal
- [ ] Test fresh registration never inherits prior relationships

### 3.8 D7 Moderation Tests (D7, 2026-12-16 amendment as narrowed by the 2026-12-25 launch scope update)

- [ ] Test that only credible reports of serious misconduct or safety issues enter the preliminary screening and the qualified-evidence limits
- [ ] Test such pending reports trigger max 14-elapsed-day preliminary incident-specific screening from valid deletion authorization (`authorizedAt`)
- [ ] Test trusted server UTC `authorizedAt` anchors both D7 clocks (not later verified completion)
- [ ] Test 14 × 24h elapsed boundary and automatic expiry for unqualified/unreviewed holds
- [ ] Test qualified evidence max 30 × 24h from the same `authorizedAt`, inclusive of screening
- [ ] Test ordinary deletion continues in parallel; no account-wide hold
- [ ] Test evidence isolation (specific reported item and necessary context only)
- [ ] Test access to qualified evidence is restricted and logged
- [ ] Test unrelated posts/votes/profile excluded
- [ ] Test reported DM includes message and strictly relevant context
- [ ] Test qualified holds require authorized review and audit
- [ ] Test qualified holds are removed when review ends, subject to any applicable legal requirement
- [ ] Test qualified holds expire automatically at 30-elapsed-day limit even with moderation backlog
- [ ] Test retries, delayed completion, partial failures, moderator reopening and backup restore never reset or extend either deadline
- [ ] Test late report does not restart either clock, revive expired evidence, or authorize a renewed 14-day hold
- [ ] Test separate documented lawful exception workflow and own expiry/review
- [ ] Test audit trail for reviewer identity, timestamp, justification
- [ ] Test that no member-deleted-content quarantine exists and no receipt or notice wording claims one (out of release and current implementation scope)

### 3.9 D8 Fulfillment Tests

- [ ] Test cancellation possible until email authorization
- [ ] Test irreversible deletion after email authorization
- [ ] Test no self-service recovery period
- [ ] Test completion requires verification of every operation
- [ ] Test idempotent execution (retries converge)
- [ ] Test partial-failure retries/resume
- [ ] Test cross-store checks
- [ ] Test evidence of completion
- [ ] Test post-completion receipt sent
- [ ] Test receipt explains surviving public content
- [ ] Test receipt explains other members' independent quotations
- [ ] Test receipt explains recipient-held DMs
- [ ] Test receipt explains disassociated aggregate votes
- [ ] Test receipt explains lawful restricted evidence
- [ ] Test receipt explains backup/processor limitations (the live notice already says existing backups may expire on a different schedule from active data)
- [ ] Test email delivery failure handled independently

### 3.10 D9 Identifier Tests

- [ ] Test former username reserved
- [ ] Test reserved username cannot be reused by anyone
- [ ] Test reserved username returns error on signup
- [ ] Test previously used email can register new account
- [ ] Test new account uses new internal ID
- [ ] Test new account has no inherited posts
- [ ] Test new account has no inherited votes
- [ ] Test new account has no inherited DMs
- [ ] Test new account has no inherited social relationships
- [ ] Test new account has no inherited permissions
- [ ] Test new account has no inherited historic attribution
- [ ] Test old profile URLs resolve to inert "Deleted member"
- [ ] Test old mentions remain inert
- [ ] Test old profile URLs never rebind/redirect to new account
- [ ] Test stable deleted-post permalinks continue (D4)
- [ ] Test stable chat-message permalinks continue (D4)

**Issue Requirements:**
- [ ] "Synthetic end-to-end and security/privacy tests"
- [ ] Verification checklist (synthetic accounts only) — 10 categories
- [ ] "Distinguish executed tests from proposed tests and cite results"
- [ ] "Record precise gaps as focused follow-up issues"

**Essay Principles:**
- [ ] "Do not imply features are deployed"
- [ ] "Synthetic-data fixtures and QA plan for D1–D9 and legacy-shaped records"

---

## 📋 Phase 4: Security Testing

### 4.1 Authentication and Authorization

- [ ] Test fresh authentication enforcement
- [ ] Test stale session rejection
- [ ] Test server-trusted target ID resolution
- [ ] Test client-selected user ID rejection
- [ ] Test Apollo built-in CSRF prevention and CORS preflight on the JSON non-GET redemption path; do not assume a separate application CSRF-token mechanism exists
- [ ] Test token replay prevention
- [ ] Test token secrecy (not logged, not exposed)
- [ ] Test rate limiting on deletion requests
- [ ] Test privilege gating (admin/moderator actions)
- [ ] Test OAuth-specific behavior (if applicable)

### 4.2 Token Security

- [ ] Test email token generation (cryptographically secure)
- [ ] Test email token storage (hashed, not plaintext)
- [ ] Test email token transmission (HTTPS only)
- [ ] Test email token expiration (30-min TTL)
- [ ] Test email token single-use enforcement
- [ ] Test email token invalidation on resend
- [ ] Test email token invalidation on cancellation
- [ ] Test email token invalidation on completion
- [ ] Test deletion token rejection by backend `verifyToken` and Next.js proxy `resolveJwtSession`/`qv-token` handling (verified and unverified routing modes)
- [ ] Test deletion token cannot populate or authorize `qv-refresh`, `/auth/refresh`, password reset, invite signup, or export download paths

### 4.3 Session Security

- [ ] Test session revocation after email authorization
- [ ] Test repeated WebSocket account-lookup failures still trigger active close/fail-closed reconciliation rather than relying on the independent JWT-expiry backstop
- [ ] Test all active sessions are rejected server-side, including other tabs/devices; do not rely on browser cleanup
- [ ] Test stateless Bearer JWTs are rejected by account hydration/new-request gates after redemption rather than claiming their bytes were revoked
- [ ] Test `localStorage['token']`/`localStorage['refreshToken']` removal and `qv-token`/`qv-refresh` expiry as best-effort cleanup immediately after confirmed redemption
- [ ] Test an unexpired `qv-token` may pass proxy routing while GraphQL still refuses the deleted/non-active account; proxy acceptance is not API authorization
- [ ] Test proxy renewal updates only `qv-token`, leaves `localStorage`/`qv-refresh` unchanged, and subsequent browser reconciliation cannot renew a non-active account
- [ ] Test refresh tokens are rejected by backend `/auth/refresh` and cannot renew proxy/client sessions
- [ ] Test and consolidate `LogoutPage`, `SettingsIconButton`, `Sidebar`, and `SettingsContent` cleanup so every path removes both localStorage tokens and expires both cookies; current inline handlers are not comprehensive
- [ ] Test API keys invalidated
- [ ] Test concurrent sessions handled

### 4.4 Data Security

- [ ] Test restricted evidence storage (D7 moderation evidence only; no member-deleted-content quarantine store exists)
- [ ] Test reviewer access controls and role-restricted qualification
- [ ] Test audit logging for evidence access/use
- [ ] Test that no member-deleted-content quarantine data exists, is reachable or is claimed anywhere
- [ ] Test PII exclusion from logs
- [ ] Test secrets exclusion from logs
- [ ] Test data export/erasure access paths
- [ ] Test that the #959 reputation/invitation erasure utility (`pnpm users:erase-reputation`) dry run changes nothing and a write removes only the target account's reputation and invitation links
- [ ] Test manual identity verification procedures
- [ ] Test legally authorized representative workflows

### 4.5 Penetration Testing

- [ ] Test account deletion via unauthorized API calls
- [ ] Test account deletion with forged email tokens
- [ ] Test account deletion with replayed tokens
- [ ] Test account deletion with expired tokens
- [ ] Test account deletion with mismatched user IDs
- [ ] Test account deletion with insufficient privileges
- [ ] Test account deletion rate limit bypass attempts
- [ ] Test account deletion CSRF attacks
- [ ] Test account deletion session hijacking attempts

**Issue Requirements:**
- [ ] "Synthetic end-to-end and security/privacy tests"
- [ ] D2: "Technical review must specify authentication freshness, CSRF/token replay protection, token secrecy, rate limiting, invalidation"

**Essay Principles:**
- [ ] "Requests by legally authorized representatives require human review and verification of authority"
- [ ] "Minimize proof retained and avoid disclosing other members' data"

---

## 📋 Phase 5: Privacy Testing

### 5.1 GDPR Compliance

- [ ] Test data minimization (only necessary data processed)
- [ ] Test storage limitation (data deleted when no longer needed)
- [ ] Test access rights (member can request their data)
- [ ] Test erasure rights (member can request deletion)
- [ ] Test Article 9 special-category handling (civic posts/votes)
- [ ] Test lawful basis documentation
- [ ] Test processor obligations (SendGrid, backups)
- [ ] Test data protection impact assessment (if required)

### 5.2 Data Exposure

- [ ] Test "Deleted member" attribution prevents identification
- [ ] Test profile links disabled for deleted accounts
- [ ] Test cached names cleared
- [ ] Test notification previews updated
- [ ] Test search indexes updated (deleted accounts excluded)
- [ ] Test API responses exclude deleted account data
- [ ] Test GraphQL queries exclude deleted account data
- [ ] Test subscriptions exclude deleted accounts

### 5.3 Third-Party Copies

- [ ] Test text content remains identifying (acknowledged limitation)
- [ ] Test independent quotations survive (conversational stewardship)
- [ ] Test recipient-held DMs preserved
- [ ] Test backup copies handled per retention schedule
- [ ] Test processor copies handled per retention schedule
- [ ] Test search engine caches (if applicable)

### 5.4 Privacy Notice Accuracy

- [ ] Test that the **published** Privacy Notice at `/privacy` (#970) matches actual behavior — the manual email closure process (email `admin@quote.vote`, verify, close, confirm what was deleted and what remains, reply within 30 days) and its statements on "Deleted member" attribution, direct messages, votes and backups
- [ ] Test no false promises about anonymization
- [ ] Test no false promises about universal instantaneous erasure
- [ ] Test accurate statement of what remains and why
- [ ] Test backup/processor limitations accurately stated
- [ ] Test lawful restricted evidence accurately stated

**Issue Requirements:**
- [ ] "Synthetic end-to-end and security/privacy tests"
- [ ] D7: "Assess actual GDPR applicability, lawful basis and data minimization/storage limitation"
- [ ] D8: "Explain surviving public content, other members' independent quotations, recipient-held DMs, disassociated aggregate votes, lawful restricted evidence, and backup/processor limitations"
- [ ] D8: "Without claiming universal instantaneous erasure"

**Essay Principles:**
- [ ] "Privacy Notice is a promise document. Don't promise what the house cannot deliver"
- [ ] "No blanket claim of anonymization or GDPR compliance"
- [ ] "Removing an account identifier does not guarantee anonymity when text or third-party copies remain identifying"

---

## 📋 Phase 6: Backup and Restoration Testing

### 6.1 Backup Verification

- [ ] Test backup includes all deletion-related tables
- [ ] Test that `pnpm db:backup` and `pnpm db:restore` cover the deletion-related collections once they exist (the scripts dump and restore every collection since #870 and #902)
- [ ] Test backup includes AccountDeletion records
- [ ] Test backup includes ReservedUsername records
- [ ] Test backup includes ModerationHold records
- [ ] Test backup includes audit logs
- [ ] Document the deployed backup retention schedule (code default `BACKUP_KEEP_DAYS` = 14; deployed value is an infra fact — O7)
- [ ] Document backup restoration procedures (`pnpm db:restore` exists since #870; whether it has been tested against a production backup is an infra fact — O7)

### 6.2 Restoration Replay

- [ ] Test restored data includes completed deletions
- [ ] Test previously completed deletions are reapplied after restore
- [ ] Test restored deleted accounts remain in "deleted" status
- [ ] Test restored "Deleted member" attributions remain
- [ ] Test restored social graph cleanup remains
- [ ] Test restored moderation holds remain
- [ ] Test restored username reservations remain
- [ ] Test restored data not available to ordinary application use until deletion replay complete

### 6.3 Legal Hold Handling

- [ ] Test restored D7 evidence retains original `authorizedAt` deadlines; expired holds stay expired
- [ ] Test restored 30-elapsed-day qualified limits still enforced from original `authorizedAt` (never reset by restore)
- [ ] Test restored preliminary screening holds still expire at original 14 × 24h deadline
- [ ] Test restored records do not revive expired evidence or reset clock on restore
- [ ] Test that no member-deleted-content quarantine store is created by a restore (out of scope)
- [ ] Document legal hold handling in backups

**Issue Requirements:**
- [ ] D8: "Verify restored-backup deletion replay before restored data becomes available to ordinary application use"
- [ ] D8: "Previously completed deletions are reapplied after backup restore"
- [ ] "Legal holds/retention basis are separately documented"

**Essay Principles:**
- [ ] "Distinguish live-system verified completion from later restricted backup/processor expiration"
- [ ] "Separate live-system verified completion from later restricted backup/processor expiration"

---

## 📋 Phase 7: Performance Testing

### 7.1 Load Testing

- [ ] Test account deletion under concurrent load
- [ ] Test email delivery under concurrent load
- [ ] Test database operations under concurrent load
- [ ] Test API response times under concurrent load
- [ ] Document performance baselines

### 7.2 Scalability Testing

- [ ] Test deletion workflow with large data volumes (1000+ posts)
- [ ] Test deletion workflow with large data volumes (1000+ messages)
- [ ] Test deletion workflow with large data volumes (1000+ votes)
- [ ] Test deletion workflow with large data volumes (100+ social relationships)
- [ ] Document scalability limits

### 7.3 Failure Recovery Testing

- [ ] Test deletion workflow with network failures
- [ ] Test deletion workflow with database failures
- [ ] Test deletion workflow with email service failures
- [ ] Test partial-failure recovery (resume from checkpoint)
- [ ] Test idempotent execution (retry succeeds)
- [ ] Document failure recovery procedures

**Issue Requirements:**
- [ ] "Deletion and restoration verification is demonstrable"

**Essay Principles:**
- [ ] "Design idempotent execution, partial-failure retries/resume, cross-store checks"

---

## 🎯 Stage C Exit Gate

- [ ] All unit tests passing
- [ ] All integration tests passing
- [ ] All end-to-end tests passing (synthetic accounts)
- [ ] All security tests passing
- [ ] All privacy tests passing
- [ ] All backup/restoration tests passing
- [ ] All performance tests passing
- [ ] Test results documented (executed vs. proposed)
- [ ] Gaps recorded as focused follow-up issues
- [ ] Security review complete
- [ ] Privacy review complete
- [ ] GDPR compliance verified (or gaps documented)
- [ ] Privacy Notice accuracy verified
- [ ] Operator documentation complete
- [ ] Troubleshooting guide complete
- [ ] Escalation procedures documented
- [ ] Ready for staging deployment
- [ ] Staging deployment plan documented
- [ ] Production deployment plan documented

---

## 📚 References

- [Issue #576](https://github.com/QuoteVote/quotevote-next/issues/576)
- Stage A deliverables, all In Progress in open PRs on 2026-12-30 (1 #984, 2 #985, 3 #987, 4 #988, 5 #972 approved/not merged, 6 #989)
- Stage B implementation (schema, backend, frontend, infrastructure)
- Synthetic data fixtures (Stage A Deliverable 5, PR #972 — not merged; its fixtures and baseline tests already run against `main`)

---

## 📝 Notes

**Dependencies:**
- Stage B complete
- For the manual v2.0 process: the #819 launch-day items confirmed by operations (mailbox owner and backup, operator with production access, escalation contact, ownership-verification method, restricted request log), so the published 30-day promise can be exercised and recorded with synthetic accounts
- Test environment configured
- Synthetic data fixtures created
- SendGrid test account configured

**Risks:**
- Test environment not isolated from production
- Synthetic data not representative of real data
- Performance issues under load
- Security vulnerabilities discovered late
- Privacy compliance gaps discovered late

**Mitigations:**
- Isolated test environment
- Comprehensive synthetic data fixtures
- Early performance testing
- Early security review
- Early privacy review
- Focused follow-up issues for discovered gaps
