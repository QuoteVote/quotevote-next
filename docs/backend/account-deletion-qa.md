# Stage A — Deliverable 5: Synthetic-Data Fixtures and QA Plan (D1–D9 & Legacy Records)

**Parent Issue:** [#576 Document and Validate a Verified Account Deletion Runbook — Umbrella](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Sub-issue:** [#821 7.81.5 Develop Synthetic Account Deletion Verification and QA](https://github.com/QuoteVote/quotevote-next/issues/821)  
**Source Baseline:** `main` at `26635670` (2027-01-01)  
**Policy Baseline:** Founder decisions D1–D9, including the **2026-12-16 D7 amendment** (14-elapsed-day preliminary screening, 30-elapsed-day ordinary qualified-evidence maximum from valid deletion authorization, and conditionally approved — **BLOCKED** — 30-day author-deleted public-content quarantine proposal).  
**Status:** Stage A Deliverable 5 (inspection, synthetic baseline verification, and conditional QA plan — **no production mutation, no live deletion, no quarantine implementation**).

---

## Authority Boundary & Non-Deployment Notice

1. This deliverable covers **Stage A inspection, isolated synthetic-data verification, and Stage B/C QA planning only**.
2. **Self-service account deletion is NOT implemented or deployed** on `main` (`26635670`). A disabled `Delete account` placeholder button exists in Settings, admin `Close account` / `Reopen` controls exist in User management (`#1004`), and an operator-invoked reputation/invite erasure utility (`reputationErasure.ts`, `pnpm users:erase-reputation`) was added in `#959`, while the end-to-end self-service deletion workflow, `DeletionJob` ledger, D1/D2/D8 lifecycle, and remaining per-domain deletions remain unbuilt. Passing baseline tests in [`accountDeletionBaseline.test.ts`](../../quotevote-backend/__tests__/unit/accountDeletionBaseline.test.ts) verify *current* baseline behavior (including pinning where D1–D9 gaps still exist) and synthetic fixture/clock invariants — they **never** imply production authorization, Stage B completion, or legal/engineering approval of any retention or quarantine feature.
3. **D7 Quarantine Gate:** The 30-day quarantine of author-deleted public text is **approved in principle only and BLOCKED** pending affirmative legal review (GDPR Articles 5, 6, 9, 17), verified technical feasibility, Privacy Notice reconciliation (#566 / PR #569), and separate production approval. All quarantine tests in Section 4.5 are **Proposed / Blocked**.
4. **Zero Real PII / Secrets:** All fixtures in [`accountDeletionFixtures.ts`](../../quotevote-backend/__tests__/helpers/accountDeletionFixtures.ts) use synthetic 24-hex ObjectIds, `@example.invalid` domains, and placeholder hash strings. Legacy `QuoteVote/quotevote-monorepo` remains read-only reference.

---

## 1. Dependencies & Baseline Changes on `main` (`26635670`)

| Dependency | Status | Relevance to #821 |
|---|---|---|
| **#817 (7.81.1 Inventory)** | Closed / Accepted | Established model-by-model ownership, legacy collection list (`directmessages`, `rosters`, `SolidConnection`), and D1–D9 target mapping. |
| **#818 (7.81.2 Security)** | Open (review reconciled) | Documented fresh-auth precedent (`confirmCurrentPassword`), single-use reset-token race guards, `StaffAction` precedent, and WebSocket `wsSession` fail-open gap. |
| **#819 (7.81.3 Runbook)** | Open (preliminary draft) | Defined `DeletionJob` state machine (`requested -> email_pending -> verified -> in_progress -> completed/failed`), idempotent ledger sweeps, and independent receipt delivery. |
| **#820 (7.81.4 Retention)** | Open | Retention schedules, backup replay, special-category GDPR review, and unresolved O1/O2/O5/O7 items remain open; QA marks infrastructure/legal retention tests accordingly. |

**Notable `main` (`26635670`) changes verified for #821:**
* **#1004 (`UserManagementTab.tsx`, `userResolver.ts`):** Added admin `Close account` / `Reopen` controls (email search, `disableUser`/`enableUser`, `StaffAction` audit row) in [`UserManagementTab.tsx`](../../quotevote-frontend/src/components/Admin/UserManagementTab.tsx#L64-L137), validated end to end with synthetic accounts on [`#819`](https://github.com/QuoteVote/quotevote-next/issues/819#issuecomment-8265125021).
* **#959 (`reputationErasure.ts`, `scripts/erase-account-reputation.ts`, `SettingsPageClient.tsx`):** Added `eraseAccountReputation` (invoked via `pnpm users:erase-reputation`, dry-run by default with `--write`) to delete `userreputations` (`userId` and legacy `_userId`), unset `users.reputation`, clear/cancel sent and received `userinvites` (`invitedBy`/`_inviterId`, `acceptedBy`/`_invitedUserId`, email) while keeping accepted invite counts intact, and refresh inviters' stored scores — with unit ([`reputationErasure.test.ts`](../../quotevote-backend/__tests__/unit/reputationErasure.test.ts)) and real-Mongo ([`prisma-account-reputation-erasure.test.ts`](../../quotevote-backend/__tests__/integration/prisma-account-reputation-erasure.test.ts)) tests. Also added a disabled `Delete account` button under Account in [`SettingsPageClient.tsx`](../../quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx#L180-L198).
* **#978 (`authentication.ts`):** Password login for `accountStatus === 'disabled'` accounts now returns a neutral closed-account `403` message *only after* password verification succeeds, avoiding an account-existence oracle on wrong passwords.
* **#957 (`SettingsPageClient.tsx`, `userResolver.ts`):** Email edits are currently disabled in Settings UI and refused (`FORBIDDEN`) by `updateUser`.
* **#970 / #977 / #981 (`privacy/page.tsx`, `terms/page.tsx`, `PolicyNoticeSend`):** Published Privacy Notice and Terms of Service pages, updated sign-in reacceptance dialog, and one-time policy notice mailer.
* **#943 (`publicReadReceipts.ts`, `chatResolver.ts`):** Post discussion chats (`messageType: 'POST'`) no longer attach `readBy` / `readByDetailed` per-message receipts in `visibleMessages` (`withoutReads`), and `clearPublicReadReceipts` migrates prior post-chat receipts into `MessageRoom.lastSeenMessages`.
* **#942 (`emailUsernames.ts`):** Finished accounts with email-shaped usernames can be remediated to neutral `member_<8chars>` handles and message `userName` copies refreshed.
* **#944 (`social.prisma`):** `UserInvite.acceptedById` (`@map("acceptedBy")`) records which account accepted an invite at completion time.
* **#927 (`postsResolver.ts`):** `Post.url` / `PostDetails.url` are dynamically built (`buildPostLink`) and `legacyPostLink` resolves old shared URLs through `Query.post`.

---

## 2. Executed Verification vs. Proposed Tests (Summary)

### 2.1 Executed Tests (Against `main` `26635670`)

| Suite / Command | Environment | Result | What It Verifies |
|---|---|---|---|
| `pnpm test -- --coverage=false __tests__/unit/accountDeletionBaseline.test.ts` (in `quotevote-backend/`) | Isolated Jest (mocked Prisma/pubsub/rate-limiter; zero DB mutation) | **Executed: 16 passed, 0 failed, 0 skipped** | Verifies synthetic & legacy-shaped fixtures, current D1–D9 baseline behaviors (`deleteMessage`, `addVote`/`deleteVote`, `Query.post`, `Query.user`, `latestQuotes`, `findUsernameOwner`, `enableUser`, `loadRoomViews`, `wsSession`, `checkRestoreTarget`), and exact UTC D7 clock math. |
| `pnpm test --silent -- --coverage=false` (in `quotevote-backend/`) | Isolated Jest on Windows NTFS | **184/185 suites passed (2,289 passed, 2 skipped, 1 failed)** (at `9134452d`, before `#991`/`#1002`/`#1004` merge) | Full backend regression check including `accountDeletionBaseline.test.ts` and `#959`'s `reputationErasure.test.ts`. The sole failure is `__tests__/unit/utils/databaseBackupRun.test.ts:64` (`mode & 0o777 === 0o666` on Windows NTFS vs. POSIX `0o600` assumption). |
| `pnpm type-check`, `pnpm lint`, & `npx prettier --check` (in `quotevote-backend/`) | Local Node/TS/ESLint/Prettier | **Passed (0 errors)** | Confirms TypeScript strict compilation, ESLint cleanliness, and Prettier formatting across backend and new QA files. |
| `pnpm test:prisma` (in `quotevote-backend/`) | Requires local MongoDB **replica set** (`check-replica-set.ts`) | **Not executed locally** (`mongod` on `:27017` is not running with `--replSet`) | Disposable real-Mongo integration suite (including `#959`'s `prisma-account-reputation-erasure.test.ts`) must be run in a replica-set MongoDB environment (CI or Docker `mongo:7 --replSet rs0`). |

### 2.2 Separation of Evidence Status

Throughout this plan:
* **Executed (Verified):** Directly run and observed against `main` (`26635670`) in [`accountDeletionBaseline.test.ts`](../../quotevote-backend/__tests__/unit/accountDeletionBaseline.test.ts) or existing `main` suites such as [`reputationErasure.test.ts`](../../quotevote-backend/__tests__/unit/reputationErasure.test.ts).
* **Proposed (Stage B/C):** Executable specification for behavior not yet implemented on `main`.
* **Blocked (Legal/Engineering Gate):** Proposed tests for the D7 30-day author-deleted public-content quarantine; **must not be implemented or run against live data** without affirmative legal + engineering approval.

---

## 3. Synthetic-Data Fixtures Catalog

Implemented in [`quotevote-backend/__tests__/helpers/accountDeletionFixtures.ts`](../../quotevote-backend/__tests__/helpers/accountDeletionFixtures.ts):

1. **Users & Identifiers (`buildSyntheticUsers`):**
   * `activeMember` (`64f...101`): active, `emailVerified: true`, `followingIds`/`followerIds`.
   * `disabledMember` (`64f...103`): `accountStatus: 'disabled'` (moderation control, distinct from deletion).
   * `legacyMemberRaw` (`64f...102`): pre-v2 document shape lacking `accountStatus`, `emailVerified`, `createdAt`, `updatedAt`, using legacy field names `hash_password`, `status: 2`, `admin`, `_wallet`, `_followingId`, `_followersId`, `memberOfGroups`.
   * `unfinishedSignup` (`64f...107`): `password: null`, email-shaped `username`.
   * `reRegisteredWithSameEmail` (`64f...108`): fresh ObjectId reusing `activeMember.email` under D9.
2. **Public Contributions & Votes (`buildSyntheticPublicContent`):**
   * `livePost`, `deletedPost` (`deleted: true`), `legacyPostRaw` (missing `deleted`/`createdAt`, `votedBy: [{ type: 'up', userId }]`).
   * `independentQuote` (referencing `deletedPost`) and `legacyQuote` (missing `quoted`, `startWordIndex`, `endWordIndex`).
   * `liveVote` (on `deletedPost`) and `withdrawnVote` (`deleted: true`).
3. **Messaging & Social Graph (`buildSyntheticMessagingAndSocial`):**
   * `modernDmRoom` (`messageType: 'USER', isDirect: true`), `legacyDmRoom` (`messageType: 'USER', isDirect: false`), `legacyDirectMessageCollectionDoc` (`directmessages` shape).
   * `dmMessageWithCachedUserName` (explicitly tests cached `Message.userName` PII exposure).
   * `postChatRoom` (`messageType: 'POST'`), `buddyAccepted`, `buddyPending`, `legacyRosterRow`, `userBlockRow`.
4. **D7 Timeline & Gate Fixtures (`buildD7TimelineFixtures`):**
   * `CONDITIONAL_QUARANTINE_APPROVED = false`.
   * Exact UTC `elapsedDaysFrom(anchor, days)` (`anchor + days * 24h`) for **days 0, 8, 14, 15, 29, and 30**, plus `earliestOrdinaryExpiry(authExpiry, itemExpiry)`.
   * `pendingReportAtAuth` and `qualifiedHoldRecord` (moderator-signed with justification).

---

## 4. Verification Matrix: #576 Checklist, D1–D9, and Legacy Records

### 4.1 Authorization & Account Lifecycle (D1, D2)

| ID | Policy / Checklist Requirement | Current Evidence (`26635670`) | Status | Proposed / Follow-Up QA |
|---|---|---|---|---|
| **QA-AUTH-01** | Member states `active` / `permanently deleted`; no voluntary pause/hibernation/reactivation (D1) | `AccountStatus` in [`enums.prisma`](../../quotevote-backend/prisma/schema/enums.prisma#L3-L8) only defines `active`, `disabled`, `suspended`, `pending`. Proven in baseline test. | **Executed (Gap)** | **Proposed (Stage B):** Assert `deletion_in_progress` and `deleted` states exist and cannot transition back to `active`. |
| **QA-AUTH-02** | Fresh authentication required at deletion initiation and resend (D2) | `confirmCurrentPassword` pattern exists in [`userResolver.ts`](../../quotevote-backend/app/data/resolvers/userResolver.ts#L178-L201); no deletion endpoint exists. | **Proposed** | Test password-gated deletion request + resend; verify refresh-token renewal alone fails freshness check; cover OAuth/lost-email & representative manual flows. |
| **QA-AUTH-03** | Explicit consequence disclosure & pre-deletion contribution cleanup prompt (D2) | `Delete account` button in Settings is present (`data-testid="settings-delete-account"`, `disabled`, hint `"Account deletion isn't available yet."` in [`SettingsPageClient.tsx`](../../quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx#L180-L198)); no disclosure or deletion flow behind it. | **Partly Covered (Disabled Placeholder) / Proposed** | Frontend + E2E test verifying enabling the control opens irreversible-consequence disclosure and link to manage/delete own posts/chat/votes before closure. |
| **QA-AUTH-04** | Server-trusted target account ID only (`context.userId`) (D2) | Pattern used in `updateUser`/`deletePost`, but no deletion mutation exists. | **Proposed** | Fuzz client payload with alternate `userId`; verify server ignores or rejects cross-account target. |
| **QA-AUTH-05** | Single-use email link: 30-min TTL, resend invalidates older links, GET scanner-safe, cancel before activation (D2) | Single-use password-fingerprint precedent verified in [`authentication.ts`](../../quotevote-backend/app/data/utils/authentication.ts#L117-L160). | **Executed (Precedent) / Proposed** | Test 30-min expiry (`1800s`), atomic generation rotation on resend, race between concurrent redeem vs. cancel vs. resend, read-only GET link preview, and rejection of deletion token on GraphQL/WS/refresh. |
| **QA-AUTH-06** | Email ownership verification lifecycle (D2) | Email changes are currently disabled in Settings UI ([`SettingsPageClient.tsx`](../../quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx#L167-L172)) and refused (`FORBIDDEN`) by [`userResolver.ts`](../../quotevote-backend/app/data/resolvers/userResolver.ts#L869-L877) (`#957`); however legacy/existing `emailVerified` provenance remains unverified. | **Partly Covered (Changes Blocked) / Gap** | Test unverified/legacy `emailVerified` accounts are gated through verified recovery or documented manual identity check; if self-service email change is later enabled, verify `emailVerified` resets until confirmed. |
| **QA-AUTH-07** | Access revocation on activation; `enableUser` cannot undo deletion; WS revocation fail-closed (D2/D8) | `enableUser` in [`userResolver.ts`](../../quotevote-backend/app/data/resolvers/userResolver.ts#L1358-L1388) unconditionally sets `active`. [`wsSession.ts`](../../quotevote-backend/app/data/utils/wsSession.ts#L65-L76) leaves sockets open when lookup rejects (proven in baseline test). | **Executed (Gap)** | Assert `enableUser` rejects `deletion_in_progress`/`deleted`; test immediate active WS teardown, fail-closed reconciliation on DB error, and write-fencing for in-flight requests. |
| **QA-AUTH-08** | Closed-account login rejection without account-existence oracle (D1/D2) | [`authentication.ts`](../../quotevote-backend/app/data/utils/authentication.ts#L279-L286) (`#978`) rejects `accountStatus === 'disabled'` with neutral `"This account is closed"` `403` only after password verification passes (covered in [`authentication.test.ts`](../../quotevote-backend/__tests__/unit/authentication.test.ts)). | **Partly Covered (#978) / Proposed** | Extend the same post-password neutral rejection (or non-login gate) to `deletion_in_progress` and `deleted` states once introduced. |
| **QA-AUTH-09** | Current 2.0 manual closure path: email request → operator closure (`disabled`) → `pnpm users:erase-reputation` → email confirmation (D2/D8 / Privacy Notice) | [`privacy/page.tsx`](../../quotevote-frontend/src/app/privacy/page.tsx#L565-L591) directs members to email `admin@quote.vote`; [`UserManagementTab.tsx`](../../quotevote-frontend/src/components/Admin/UserManagementTab.tsx#L64-L137) (`#1004`) / [`disableUser`](../../quotevote-backend/app/data/resolvers/userResolver.ts#L1321-L1356) closes accounts (`disabled`, `user_disabled` in `StaffAction`); [`reputationErasure.ts`](../../quotevote-backend/app/data/utils/reputationErasure.ts) runs via `pnpm users:erase-reputation`. An end-to-end synthetic run on [`#819`](https://github.com/QuoteVote/quotevote-next/issues/819#issuecomment-8265125021) verified User management search/closure, post-password `403` vs. wrong-password `401`, old session-token refusal, profile & member-search hiding, backup archive/checksum, and `pnpm users:erase-reputation` (dry run, `--write`, idempotent rerun, vote totals unchanged). | **Executed (Closure + `403`/`401` + Session + Search/Profile + Backup + Reputation/Invite CLI on #819) / Gap (Confirmation Email + D3–D6/D9 Cleanup)** | Remaining open gaps to cover in follow-ups: automated/verified confirmation email dispatch, PII clearing, `"Deleted member"` attribution, DM/social-graph cleanup, username reservation, and admin-account escalation/handling. |

### 4.2 Completion, Ledger, and Receipt (D8)

| ID | Policy / Checklist Requirement | Current Evidence (`26635670`) | Status | Proposed / Follow-Up QA |
|---|---|---|---|---|
| **QA-COMP-01** | `completed` requires verified cross-store outcomes; partial/failed steps stay explicitly incomplete and converge on idempotent retry | Best-effort `StaffAction` exists ([`user.prisma`](../../quotevote-backend/prisma/schema/user.prisma#L99-L110)); no `DeletionJob` ledger exists. | **Proposed** | Inject mid-job DB fault after 3 domains; verify job remains `in_progress`/`failed`, account stays inaccessible, and resume converges idempotently before `completed`. |
| **QA-COMP-02** | Post-completion receipt sent *only* after verified completion; email failure handled independently | `sendGridEmail` wrapper exists (`PolicyNoticeSend` in [`user.prisma`](../../quotevote-backend/prisma/schema/user.prisma#L112-L125) provides an idempotent per-member send-state precedent); no deletion receipt template or independent retry job exists. | **Proposed** | Mock SendGrid failure after verified completion: assert deletion stays `completed` (no rollback) and receipt job enters `delivery_failed`/retry; assert no receipt fires while job is `in_progress`/`failed`. |

### 4.3 Public Content, Post Closure, Chronological Chat, Quotes, and Votes (D3, D4)

| ID | Policy / Checklist Requirement | Current Evidence (`26635670`) | Status | Proposed / Follow-Up QA |
|---|---|---|---|---|
| **QA-PUB-01** | Surviving public posts/comments/quotes attributed to `"Deleted member"` without active profile link (D3) | [`toGraphQLPost`](../../quotevote-backend/app/data/utils/postPrismaMapper.ts#L165-L173) and [`attachAuthors`](../../quotevote-backend/app/data/resolvers/utils/commentsQuotes.ts#L103-L112) return `null`; [`attachMessageAuthors`](../../quotevote-backend/app/data/resolvers/utils/messages.ts#L47) returns `'Unknown User'`. | **Executed (Gap)** | Verify posts, post-chat messages, comments, and quotes by deleted account return neutral `"Deleted member"` attribution with inert/null profile link. |
| **QA-PUB-02** | Explicit post deletion leaves stable deleted-post placeholder at original permalink; chat & quotes survive (D4) | [`postsResolver.Query.post`](../../quotevote-backend/app/data/resolvers/postsResolver.ts#L415-L429) returns `null` when `post.deleted === true` (proven in baseline test). | **Executed (Gap)** | Verify permalink query returns deleted-post placeholder (source text omitted), preserving chronological chat and independent quotes. |
| **QA-PUB-03** | Chronological chat on deleted post is read-only for new messages, but authors can delete earlier messages with tombstone `"Message deleted by its author"` (D4) | [`assertPostChatOpen`](../../quotevote-backend/app/data/resolvers/utils/messageWrites.ts#L38-L44) blocks `createMessage` (`"This post's chat is read-only"`); [`deleteMessage`](../../quotevote-backend/app/data/resolvers/chatResolver.ts#L431-L457) lets author delete earlier messages with [`DELETED_MESSAGE_TEXT`](../../quotevote-backend/app/data/resolvers/utils/messageWrites.ts#L14) (proven in baseline test). | **Executed (Verified)** | Extend to real-Mongo `test:prisma` & frontend E2E to confirm `createPostMessageRoom`, `addComment`, `addQuote`, and WS typing/subscriptions also respect post deletion. |
| **QA-PUB-04** | Independent `Quote` artifacts survive source post deletion; no extra quote-removal workflow (D4) | `quoteResolver.Query.latestQuotes` returns quotes referencing a deleted post including legacy rows lacking `quoted` (proven in baseline test). | **Executed (Verified)** | Verify post-permalink page still renders surviving respondent quotes when source post is `deleted: true`. |
| **QA-VOTE-01** | Closed/deleted post blocks new votes & direction changes; explicit withdrawal reduces displayed counts (D3/D4) | [`voteResolver.Mutation.addVote`](../../quotevote-backend/app/data/resolvers/voteResolver.ts#L304-L308) rejects `post.deleted === true`; [`deleteVote`](../../quotevote-backend/app/data/resolvers/voteResolver.ts#L476-L534) decrements `Post.upvotes`/`downvotes` and updates `votedBy` (proven in baseline test). | **Executed (Verified)** | Verify UI/voting-history control lets a voter withdraw a vote on a deleted post. |
| **QA-VOTE-02** | Account deletion keeps unwithdrawn aggregate totals, does not resurrect withdrawn votes, and severs voter-to-account attribution across APIs/arrays (D3) | `Vote.userId` is required `@db.ObjectId`; `Post.votedBy`, `approvedBy`, `rejectedBy`, `bookmarkedBy` store raw user IDs; `VoteLog` retains `userId`. | **Proposed (Gap)** | Verify post `upvotes`/`downvotes` unchanged after voter deletion; `withdrawnVote` stays `deleted: true`; zero voter `userId` remains in `Vote`, `Post.votedBy`/`approvedBy`/`rejectedBy`, `Activity`, or `VoteLog` (per O2), with no stable deleted-voter pseudonym. |

### 4.4 Direct Messages (D5), Social Graph, Reputation & Invites (D6)

| ID | Policy / Checklist Requirement | Current Evidence (`26635670`) | Status | Proposed / Follow-Up QA |
|---|---|---|---|---|
| **QA-DM-01** | No ordinary DM unsend, per-message deletion, or inbox hide (D5) | [`chatResolver.Mutation.deleteMessage`](../../quotevote-backend/app/data/resolvers/chatResolver.ts#L440) throws `FORBIDDEN` (`"Direct messages can't be deleted"`) (proven in baseline test). | **Executed (Verified)** | Add E2E assertion confirming DM UI exposes no delete/unsend/hide action. |
| **QA-DM-02** | Survivor retains 1:1 DM history (including legacy `isDirect: false` rooms) with `"Deleted member"` and no cached name leak; room becomes read-only (D5) | Legacy room reads work; however `loadRoomViews` returns `'Unknown User'` title and leaks cached `Message.userName` ([`chatRooms.ts`](../../quotevote-backend/app/data/resolvers/utils/chatRooms.ts#L95), [`L264`](../../quotevote-backend/app/data/resolvers/utils/chatRooms.ts#L264)), and [`findOrCreateDirectRoom`](../../quotevote-backend/app/data/resolvers/utils/messageWrites.ts#L82-L86) does not check `accountStatus` (proven in baseline test). | **Executed (Gap)** | Verify `createMessage`, `sendTyping`, and WS subscriptions reject writes to deleted-member DM rooms; verify `Message.userName` cleared/ignored and room title renders `"Deleted member"`; verify survivor can still submit abuse report on retained DM. |
| **QA-SOC-01** | Remove all Buddy, Follow, and UserBlock edges + pending Buddy requests; update counts/notifications; DM rooms & votes unaffected (D6) | `BuddyRelationship`, `UserBlock`, legacy `Roster`, `User.followingIds`/`followerIds`/`blockedUserIds`, and `FOLLOW` notifications are independent stores with no deletion cleanup. | **Proposed (Gap)** | Verify both directions of `BuddyRelationship`, `UserBlock`, `Roster` (legacy), `followingIds`/`followerIds`/`blockedUserIds`, and obsolete follow/buddy notifications are removed, while shared DM rooms and aggregate vote totals remain intact. |
| **QA-REP-01** | Erase closed account's stored/embedded reputation, disassociate/cancel invites (incl. legacy `_userId`/`_inviterId`/`_invitedUserId`), and refresh inviters' scores without altering votes (D6 / #944) | [`reputationErasure.ts`](../../quotevote-backend/app/data/utils/reputationErasure.ts) and [`erase-account-reputation.ts`](../../quotevote-backend/scripts/erase-account-reputation.ts) (`pnpm users:erase-reputation`, `#959`) implement idempotent dry-run/write erasure, covered by [`reputationErasure.test.ts`](../../quotevote-backend/__tests__/unit/reputationErasure.test.ts) and [`prisma-account-reputation-erasure.test.ts`](../../quotevote-backend/__tests__/integration/prisma-account-reputation-erasure.test.ts). | **Partly Covered (CLI + Unit/Prisma Tests) / Proposed Wiring** | Run `test:prisma` against replica-set MongoDB; in Stage B, verify `eraseAccountReputation` is invoked automatically by the deletion ledger and re-applied on backup restore. |

### 4.5 Moderation Evidence, 2026-12-16 D7 Timeline, and Conditional Quarantine Gate (D7)

| ID | Scenario (Per #576 / #821 D7 Amendment) | Expected Target Behavior | Status |
|---|---|---|---|
| **QA-D7-01** | Pending report at valid deletion authorization; unreviewed at day 14 | Only reported item + minimum context isolated; ordinary deletion proceeds immediately. At `authAt + 14 × 24h` UTC (exact event time, not midnight), unreviewed/unqualified copy auto-purges. | **Clock Math Executed / Runtime Proposed** |
| **QA-D7-02** | Moderator qualification & 30-day inclusive cap (days 0, 8, 14, 15, 29, 30) | Designated reviewer records identity, timestamp, and credible serious/safety justification; expires early when purpose ends or automatically at `authAt + 30 × 24h` UTC (inclusive of screening). No renewed 14-day hold if reported on day 15+. | **Clock Math Executed / Runtime Proposed** |
| **QA-D7-03** | Late report with surviving DM after deletion | Survivor reports retained DM on day 20; evaluated against surviving DM without restoring deleted account, erased posts, or expired holds. | **Proposed** |
| **QA-D7-04** | Outage / backlog / retry & backup-restore deadline invariance | Delayed deletion retries, moderation queue backlog, or backup restore never extend 14/30-day deadlines and never resurrect purged evidence. | **Proposed** |
| **QA-D7-05** | Reviewer permissions, audit log, & lawful exception | Non-moderator denied evidence access; every qualification/read/exception logged with actor, purpose, and independent termination rule. | **Proposed** |
| **QA-D7-Q01** | **Quarantine feature flag disabled until legal & engineering approval** | `CONDITIONAL_QUARANTINE_APPROVED === false`: zero author-deleted public text retained in any quarantine store. | **Gate Invariant Executed / Quarantine Implementation BLOCKED** |
| **QA-D7-Q02** | *(BLOCKED)* Author-deleted public text reported at days 0, 8, 15, 29, 30 | Item-level clock starts at content-deletion UTC timestamp (`deletedAt + 30 × 24h`); subsequent account deletion, new report, or investigation does not reset clock; invisible to feeds/search/APIs/analytics. | **BLOCKED (Pending Legal & Eng Approval)** |
| **QA-D7-Q03** | *(BLOCKED)* Account deletion after content deletion / overlapping windows / legal early erasure | Apply `earliestOrdinaryExpiry(authCap, itemCap)` — never pool windows into >30 days; honor GDPR erasure/objection early purge case by case. | **BLOCKED (Pending Legal & Eng Approval)** |

### 4.6 Identifiers, Legacy Records, Infrastructure & Rights (D9, Infrastructure)

| ID | Policy / Checklist Requirement | Current Evidence (`26635670`) | Status | Proposed / Follow-Up QA |
|---|---|---|---|---|
| **QA-ID-01** | Former usernames reserved (even against same-person reuse); email reusable with fresh internal ID and zero inherited data; old URLs/mentions inert (D9) | [`findUsernameOwner`](../../quotevote-backend/app/data/utils/usernames.ts#L24-L35) queries live `User` rows only (proven in baseline test). | **Executed (Gap)** | Verify reserved-username table rejects prior handle (case-insensitive); verify same-email re-registration creates new `_id` with empty posts/votes/DMs/social edges; verify old `/profile/<handle>` resolves inertly and never redirects to a new account. |
| **QA-LEG-01** | Legacy-shaped records (`User` missing `accountStatus`, `Post` missing `deleted`, `votedBy` objects, `Quote` missing `quoted`, `MessageRoom` `isDirect: false`, `UserReputation._userId`, `UserInvite._inviterId`/`_invitedUserId`, `directmessages`, `rosters`, `SolidConnection`) | `User` missing `accountStatus`, `Post.votedBy` objects, `Quote` missing `quoted`, and `isDirect: false` DM rooms verified in baseline tests; `UserReputation._userId` & legacy invite fields covered in `#959`; `directmessages` and `SolidConnection` production presence remains unverified. | **Partially Executed / Inventory Pending** | Run disposable `test:prisma` suite (including `prisma-account-reputation-erasure.test.ts` and new legacy-deletion tests) verifying deletion sweep handles missing `createdAt`/`updatedAt`/`deleted` without Prisma `P2032` errors. |
| **QA-INF-01** | Backup restore target guard & post-restore deletion replay | [`checkRestoreTarget`](../../quotevote-backend/app/data/utils/databaseBackup.ts#L39-L56) blocks restoring into source/live/non-empty DBs (proven in baseline test); no automated deletion-tombstone replay on restore exists yet (`reputationErasure.ts` is safely re-runnable after restore). | **Preflight Executed / Replay Proposed** | In isolated sandbox DB: take `db:backup`, complete synthetic account deletion + D7 expiry, run `db:restore` into clean target DB, execute deletion/expiry replay **before** app exposure, and verify zero resurrected accounts, PII, or expired evidence. |
| **QA-INF-02** | Caches, search, logs, notifications, SendGrid retention, and rights-request workflow | No search index/cache store in v2; SendGrid log retention & exact prod backup schedules unverified (#817/#820). | **Unverified / Proposed** | Verify no email/PII written to Winston logs during deletion/receipt flows; test export/erasure rights workflow independently of Terms reacceptance gate. |

---

## 5. Identified Gaps & Focused Follow-Up Issue Candidates

*(Filed separately only after Stage A review; does not duplicate #851–#855, #892, or already-landed #959/#978.)*

1. **Follow-up A — D1/D2/D8 Core State Machine, Token Flow, Settings Flow & Ledger:** Add `deletion_in_progress` / `deleted` `AccountStatus` values, `DeletionJob` verification ledger, fresh-password initiation, 30-min single-use atomic token issuance/resend/cancel, `enableUser` guard, active fail-closed WS teardown + write fencing, wire up the disabled Settings `Delete account` button (`SettingsPageClient.tsx:180-198`) with consequence disclosure, and add independent receipt retry job.
2. **Follow-up B — D3/D4 Attribution & Deleted-Post Permalink Placeholder:** Update `Query.post` to return a stable placeholder (omitting source text) instead of `null` on `deleted: true`; replace `null`/`'Unknown User'` with `"Deleted member"` across posts, comments, quotes, and post-chat; sever voter attribution across `Vote`, `Post.votedBy`/`approvedBy`/`rejectedBy`/`bookmarkedBy`, `Activity`, and `VoteLog` without creating a stable deleted-voter pseudonym.
3. **Follow-up C — D5/D6 DM Read-Only Enforcement, Social Graph Cleanup & Reputation/Invite Wiring:** Reject `createMessage`/typing/subscriptions targeting `deletion_in_progress`/`deleted`/`disabled` accounts; clear/override cached `Message.userName`; purge bidirectional `BuddyRelationship`, `UserBlock`, legacy `Roster`, denormalized `User` social arrays, and relationship notifications; invoke `eraseAccountReputation` (`reputationErasure.ts`) automatically inside the deletion ledger.
4. **Follow-up D — D9 Username Reservation & Inert Profile Resolution:** Add minimal `ReservedUsername` store checked by `findUsernameOwner`; ensure inert resolution for departed `/profile/<handle>` and `@mention` links.
5. **Follow-up E — D7 Incident Evidence Isolation, 14/30-Day Expiry & Backup Replay:** Build incident-scoped evidence isolation, exact UTC `14 × 24h` / `30 × 24h` auto-purge workers, role-restricted audit trail, and mandatory deletion/expiry replay step in `db:restore` before restored DB activation.
6. **Follow-up F — Email Verification Lifecycle & Legacy Data Verification:** Reconcile `emailVerified` provenance on existing/legacy accounts (and reset/re-verify if self-service email change is re-enabled), address legacy `directmessages` / `rosters` / `SolidConnection` cleanup once #817 production inventory questions are answered, and keep D7 content quarantine **gated off** until legal/engineering approval.

---

## 6. #576 Verification Checklist Self-Review

* [x] **Distinguishes verified/executed behavior, proposed behavior, and unresolved gaps** across Sections 2, 4, and 5.
* [x] **Covers D1–D9, 2026-12-16 D7 amendment (days 0/8/14/15/29/30, overlapping clocks, late DM reports, legal early erasure, outage/retry, backup restore, permissions/audit, disabled quarantine flag), `#959`/`#978` baseline updates, and legacy-shaped records.**
* [x] **Preserves all #576 authority boundaries & approval gates:** zero runtime mutation, zero production commands, zero real PII, quarantine explicitly blocked.
