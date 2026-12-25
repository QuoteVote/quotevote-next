# Stage A — Evidence-Linked Data Inventory

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576) — Stage A workstream deliverable 1
**Sub-issue:** [#817 Audit Account Data Inventory and Existing Deletion Behavior](https://github.com/QuoteVote/quotevote-next/issues/817) (Stage A split, November 2026)
**Branch:** `issue-817-account-data-inventory` (forked from `issue-576-account-deletion-audit`)
**Date:** 2026-11-05 (revised 2026-11-24 — PO review corrections and runtime verification; revised 2026-11-30 — #817 per-model fields, infrastructure findings, processor inventory; **revalidated 2026-12-01 against current `main`** — see the revalidation note below)
**Status:** In Progress — Stage A (no production mutation)

**Revalidation note (2026-12-01):** the #817 review found this branch's baseline was ~260 commits behind `main`; the branch was merged with `main` (`dc1fe1f`, including #834 security remediation, #835 disabled-account enforcement, #836 Terms reacceptance, #845 email/password authorization, #846 reporter-visibility gating) and **every affected finding was re-verified against the updated tree**. Corrected items: **voting is implemented** (`voteResolver.ts`) — the 2026-11-30 "no vote write path" conclusion was true of the old baseline only; **`accountStatus: 'disabled'` is now enforced** on HTTP and subscriptions, with `disableUser`/`enableUser` staff paths; **TermsAcceptance gained a reacceptance flow and GraphQL surface**; **`Post.reportedBy` is now staff-gated**; **`followUser`, `reportUser`, `createTag`, `getUserInvites` now have resolvers**; a **new `StaffAction` model** exists; **Approve/Reject are confirmed as intended member-facing post-level voting actions** (reviewer note on #817); and **D9 already establishes username reservation and email-reuse policy** — remaining gaps are implementation, not policy. All revalidation evidence cites the post-merge tree.

**Per-model record fields (per #817 scope):** every model section records, where applicable: **owner** (whose data it is), **identifier/reference** (how the account is referenced), **provenance** (how records come to exist), **visibility** (who can read it, with GraphQL evidence), **dependencies**, **current code behavior**, **required policy outcome**, **retention basis**, and **unknowns**. Sections written before 2026-11-30 carry owner/provenance/visibility/retention in a compact **Deletion-inventory fields** block; behavior/policy/gaps/unknowns remain in their original labeled subsections.

---

## Table of Contents

1. [Schema Overview](#schema-overview)
2. [Model-by-Model Inventory](#model-by-model-inventory)
3. [Current Deletion Behavior](#current-deletion-behavior)
4. [Policy Mapping Matrix](#policy-mapping-matrix)
5. [Gaps and Unknowns](#gaps-and-unknowns)
6. [Dependencies and Cross-References](#dependencies-and-cross-references)
7. [Infrastructure and Derived Stores — Verified Findings](#infrastructure-and-derived-stores--verified-findings)
8. [Verified External Processors](#verified-external-processors)
9. [Next Steps](#next-steps)

---

## Schema Overview

**Database:** MongoDB via Prisma ORM
**Schema Files:** `quotevote-backend/prisma/schema/*.prisma`

**Counts (verified 2026-11-24; revalidated 2026-12-01):** **28 models total; 25 reference users** (StaffAction added by #835-era changes; previously 24 of 27). 3 models have no user references and are out of scope: `Content`, `Creator`, `Domain` (verified unused by executable paths — see the #500 data-access audit note at `quotevote-backend/app/data/resolvers/tagResolver.ts:3-9`).

**Evidence labels used throughout this document:**
- ✅ **Verified** — behavior confirmed in runtime code (file:line cited)
- 📋 **Schema-only** — derived from the Prisma schema; no runtime code path examined
- ⚠️ **Legacy** — model exists but is **never written** by the current backend (read paths may exist)

### Runtime classification of the 25 user-referencing models (revalidated 2026-12-01)

| Status | Models |
|--------|--------|
| ✅ Runtime-active (20) | User, TermsAcceptance, Post, Comment, Quote, Vote, Reaction, Message, MessageRoom, Notification, Activity, BuddyRelationship, UserBlock, UserInvite, UserReport, BotReport, Presence, Typing, **Tag**, **StaffAction** |
| ⚠️ Legacy — no runtime write path (5) | VoteLog, DirectMessage, Roster, UserReputation, Collection |

Revalidation history: the 2026-11-30 pass classified **Vote as legacy** ("no vote write path") — that was **true of the stale baseline** the branch then carried; `main` contains a full `voteResolver.ts` (passage voting, #542) and Vote is runtime-active. **UserReport** (`reportUser` now has a resolver, `userResolver.ts:1164-1252`) and **Tag** (`createTag` now has a resolver, `tagResolver.ts:121`) were likewise restored to runtime-active. `StaffAction` is a **new** append-only staff-action model (#835, `prisma/schema/user.prisma:99-109`). Still legacy: VoteLog, DirectMessage, Roster (script-only migration, no runtime writes), UserReputation (stored rows never written; on-the-fly calculation unchanged; `recalculateReputation` still has no resolver), Collection.

### Models with User References

| Model | Collection | User Reference | Relation Type |
|-------|-----------|----------------|---------------|
| User | users | id (PK) | Primary account |
| TermsAcceptance | terms_acceptances | userId (FK) | Required |
| Post | posts | userId (FK) | Required |
| Comment | comments | userId (FK) | Required |
| Quote | quotes | userId (FK, mapped from `quoter`) | Required |
| Vote | votes | userId (FK) | Required |
| VoteLog | votelogs | userId (FK) | Required |
| Reaction | reactions | userId (FK) | Required |
| Message | messages | userId (FK) | Required |
| DirectMessage | directmessages | userId (FK) | Required |
| MessageRoom | messagerooms | userIds[] (array) | Array of IDs |
| Notification | notifications | userId (recipient), userIdBy (sender) | Required, optional |
| Activity | activities | userId (FK) | Required |
| Roster | rosters | userId, buddyId (FKs) | Required |
| BuddyRelationship | buddyrelationships | requesterId, recipientId (FKs) | Required |
| UserBlock | userblocks | blockerId, blockedUserId (FKs) | Required |
| UserInvite | userinvites | invitedById (FK) | Optional |
| UserReport | userreports | reporterId, reportedUserId (FKs) | Required |
| BotReport | botreports | reporterId, userId (FKs) | Required |
| UserReputation | userreputations | userId (FK, unique) | Required |
| Tag | groups | creatorId (FK), adminIds[], allowedUserIds[] | Required, arrays |
| Presence | presences | userId (FK, unique) | Required |
| Typing | typings | userId (FK) | Required |
| Collection | collections | userId (FK) | Required |
| StaffAction | staff_actions | actorId (FK), targetId (FK, optional) | Required, optional |

### Embedded User References

- **Post.votedBy**: Json/legacy user references — ✅ **runtime-written again** via `voteResolver` totals maintenance (`updatePostCounts`, `voteResolver.ts`); revalidated 2026-12-01
- **Post.bookmarkedBy**: String[] array — ✅ **runtime-written** by `updatePostBookmark` (server-trusted via `assertActorMatches`, `postsResolver.ts`) and **publicly exposed** via the `Post.bookmarkedBy` field resolver (`app/data/types/Post.ts:74-77`). Reverified 2026-12-01 (unchanged).
- **Post.approvedBy/rejectedBy**: String[] arrays — ✅ runtime-written post-level voting actions, actor-checked (`assertActorMatches`); **intended member-facing behavior**, not admin-gated (reviewer-confirmed on #817; the SDL comments saying "admin only" are stale); still publicly readable raw IDs
- **Post.reportedBy**: String[] array — ✅ runtime-written by `reportPost`; **no longer publicly exposed**: `visibleReporters` gates it to moderators/admins, others see only themselves (`postsResolver.ts:220-228`, #748/#846); a non-staff `reportCount` field exposes only the count
- **MessageRoom.userIds**: String[] array of participant ObjectIds
- **Message.readBy**: String[] array of ObjectIds who have read the message
- **Message.deliveredTo**: Composite type array with userId fields
- **User.followingIds/followerIds**: String[] arrays (denormalized social graph)
- **User.blockedUserIds**: String[] array (denormalized blocks)
- **Tag.adminIds/allowedUserIds**: String[] arrays

---

## Model-by-Model Inventory

### User Model

**File:** `prisma/schema/user.prisma`
**Collection:** `users`

**Fields with privacy implications:**
- `email` (unique, verified)
- `username` (unique, public)
- `name`, `bio`, `location`, `website`, `companyName` (profile data)
- `avatar` (Json, public)
- `password` (mapped to `hash_password` for legacy compatibility)
- `accountStatus` (AccountStatus enum: active, disabled, suspended, pending)
- `followingIds`, `followerIds`, `blockedUserIds` (denormalized social graph)

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01):**
- **Owner:** the account holder (identity, credentials, profile); other members appear only inside the denormalized social arrays
- **Identifier/reference:** `users._id` (PK) — referenced directly by 24 other models and by every embedded user-ID array; `username`/`email` are unique secondary identifiers
- **Provenance:** ✅ runtime — REST `/auth/register` (`authentication.ts`) and invite completion; social arrays written by buddy/block **and follow** resolvers (`followUser` now has a resolver, `userResolver.ts:1059-1162`); staff role flags (`admin`/`isModerator`/`isInviteApprover`) live on this record
- **Visibility:** ✅ public profile via `user`/`searchUser`/`getUserFollowInfo` (sanitized `PUBLIC_USER_SELECT` — no email); ✅ raw `followingIds`/`followerIds` arrays included in the public select; role-gated lists: `users` (admin, `userResolver.ts:445`), `getBotReportedUsers` (**moderator-or-admin, includes email**, `userResolver.ts:414-437`); `User.isModerator`/`isInviteApprover` visible only to self and admins (`staffResolver.ts:79-92,255-259`); no `password` GraphQL field anywhere; ⚠️ `getRoster` still returns buddies' full user documents including email (see Roster section)
- **Retention basis:** none defined — the record persists until deleted. **D9 policy is already established in #576** (former usernames reserved against reuse, including by the same person; verified email may register a new account with a new internal ID) — the remaining item is **implementation**, not policy: `usernames.ts` provides normalization + case-insensitive uniqueness only, with **no reservation of former usernames** (`usernames.ts:18-29`)

**Current deletion behavior:**
- ❌ **No deletion mechanism exists**
- `accountStatus` field supports: active, disabled, suspended, pending — no "deleted"/"permanently_deleted" state
- ✅ **(revalidated 2026-12-01)** `disabled` is now a real, enforced moderation state: `Mutation.disableUser`/`enableUser` exist, moderator-gated with staff-protection guards and `StaffAction` audit logging (`userResolver.ts:1254-1321`); disabled users are treated as signed out immediately on HTTP (`context.ts:124-126`) and refused/killed on subscriptions (≤60 s, `subscriptions.ts:96-103`, `wsSession.ts`)

**Policy requirement (D1):**
- Account states: **active** or **permanently deleted** (no hibernation/pause)
- Deletion is irreversible; no reactivation
- Security/moderation suspensions are separate administrative controls — ✅ this now matches the implemented `disabled` state

**Gaps:**
1. Missing `deleted` status in AccountStatus enum (D1's permanent-deletion state has no representation)
2. No deletion mutation or workflow
3. No email verification link flow (D2)
4. No session revocation mechanism for a *deleted* account (disabled accounts are now handled; deletion-specific revocation remains unimplemented)
5. No deletion receipt email (D8)
6. **(D9, revalidated)** No reservation of former usernames — decided policy, unimplemented (`usernames.ts` checks only current owners)

**Unknowns:**
- Whether to hard-delete or soft-delete the User record (founder O3, user-record tombstone design)
- Backup retention and processor obligations

---

### TermsAcceptance Model — ✅ verified (retention analysis added 2026-11-24)

**File:** `prisma/schema/user.prisma`
**Collection:** `terms_acceptances`

**Purpose:** Append-only proof of which Terms of Service version a member accepted

**Verified runtime behavior:**
- ✅ Written at registration/invite completion, nested atomically with user creation (server-derived values only; `userId` from the authenticated/invited identity, version/hash from server constants)
- ✅ **Reacceptance flow added (#836, revalidated 2026-12-01):** `Mutation.acceptTerms(termsVersion)` upserts with `source: 'reacceptance'` (idempotent on duplicates; client sends only the version, which must match the current one — `termsResolver.ts:51-98`); `Query.termsStatus` exposes the member's own acceptance state. Signup (`completeSignup`) requires the current version and records `source: 'invite_completion'` (`userInviteResolver.ts:848-852,922-927`)
- ✅ **Usage gating:** while a material reacceptance is in force (`TERMS_REACCEPTANCE`, currently `null`), a signed-in member who hasn't accepted may call only `termsStatus`/`acceptTerms` — enforced on every HTTP request (`context.ts:143`) and subscription (`subscriptions.ts:107-112`); `accountStatus` itself does **not** depend on terms acceptance
- ✅ Unique per `(userId, termsVersion)`; a new Terms version creates a new row; **now GraphQL-exposed** (previously not) — own-status only, no acceptance list is exposed

**What is retained:** `userId`, `termsVersion`, SHA-256 `termsHash`, `acceptedAt`, `source` (`direct_registration` | `invite_completion`). **No IP address, no user-agent, no device data.**

**Why it exists:** to prove, in a dispute or regulatory request, which Terms version a specific member accepted and when. Without it, terms enforcement is unverifiable.

**Actual legal/financial purpose:** candidate **contractual-obligation record** (GDPR Art. 6(1)(c) — proof of contract / compliance with a legal obligation). It is **not** a financial record. It is minimal: one row per accepted version, no behavioral data.

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01):**
- **Owner:** the platform (contractual proof record *about* the member); no member-facing surface beyond own-status
- **Identifier/reference:** `userId` FK (one row per accepted terms version; unique `(userId, termsVersion)`)
- **Provenance:** ✅ runtime — signup, invite completion, **and reacceptance** (`acceptTerms`); never updated, upsert-idempotent
- **Visibility:** ✅ **now GraphQL-exposed for own status only** — `Query.termsStatus` / `Mutation.acceptTerms` (`termsResolver.ts:51-98`); no list of members' acceptances is exposed
- **Retention basis:** none defined (persists indefinitely). Candidate: Art. 6(1)(c) contractual proof — founder/legal O1; disassociated form TBD

**Current deletion behavior:**
- ❌ No deletion mechanism; records persist indefinitely

**Gaps:**
- Retention policy after account deletion is undecided (pending legal review)
- If retained post-deletion, the `userId` link must be handled (e.g., replaced with an unlinkable one-way digest) — TBD by legal

**Recommendation for legal review:**
- If legal confirms Art. 6(1)(c) basis: retain **minimally and disassociated** (keep `termsVersion`/`termsHash`/`acceptedAt`/`source`; replace `userId` with an unlinkable digest). If no basis is confirmed: delete with the account. Decision reserved for legal review per PO (2026-11-24).

---

### Post Model

**File:** `prisma/schema/post.prisma`
**Collection:** `posts`

**Fields:**
- `userId` (FK, required) — author
- `title`, `text`, `url`, `citationUrl`, `attribution` (content)
- `upvotes`, `downvotes` (aggregate counts)
- `votedBy` (Json) — legacy voted user references
- `approvedBy`, `rejectedBy`, `reportedBy`, `bookmarkedBy` (String[] arrays)
- `deleted` (Boolean, default false) — soft-delete flag
- `messageRoomId` — linked chat room

**Current deletion behavior:**
- ✅ `deletePost` mutation exists (soft-delete via `deleted: true`)
- ✅ Soft-deleted posts return null in queries
- ✅ Post deletion is author-only (authorization check present)

**Verified interaction references on other members' posts (2026-11-30):**
- ✅ `updatePostBookmark` writes the requesting member's ID into `Post.bookmarkedBy` on **any** (undeleted) post — including posts authored by others (`postsResolver.ts:515-565`; `assertActorMatches` binds the array entry to the authenticated actor)
- ✅ Bookmarking also increments the post's derived `dayPoints` and triggers a trending recomputation (`postsResolver.ts:560-562`) — a **derived ranking** fed by per-member interaction
- ✅ `Post.bookmarkedBy` is **publicly readable** through the GraphQL Post type (`app/data/types/Post.ts:74-76`) — a deleted member's ID remains exposed in other members' post payloads until cleaned

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01):**
- **Owner:** the author (content); other members own their entries in `bookmarkedBy`/`reportedBy`/`votedBy`/`approvedBy`/`rejectedBy`
- **Identifier/reference:** `userId` FK + five raw user-ID arrays/Json fields (see Embedded User References)
- **Provenance:** ✅ runtime — `addPost` (authenticated; spoofed-author check `postsResolver.ts:324-328`); arrays via `updatePostBookmark` (`:515-565`), `reportPost` (`:655-726`), `approvePost`/`rejectPost` (`:433-513`)
- **Visibility:** ✅ public reads, **unauthenticated** — `posts`, `post`, `topPosts`, `featuredPosts` are all in `PUBLIC_QUERIES` (`requireAuth.ts:15-40`) and return title/text plus raw user-ID arrays. **Revalidated 2026-12-01:** `reportedBy` is now gated — moderators/admins see reporters, everyone else only themselves (`visibleReporters`, `postsResolver.ts:220-228`, #748/#846), with a non-staff `reportCount`; **`approvedBy`/`rejectedBy`/`votedBy`/`bookmarkedBy` remain raw and publicly readable** (`app/data/types/Post.ts:62-77`). `approvePost`/`rejectPost` are **intended member-facing post-level voting actions** (reviewer-confirmed on #817; they move the post's score per the `voteResolver` design note) — the SDL comments still saying "admin only" (`mutation_definition.ts:9-13`) are stale text, not a missing gate
- **Retention basis:** none defined; `deleted: true` hides from ordinary view only. Required outcome: D3 disassociation + D4 permalink placeholder

**Policy requirement (D3, D4):**
- **D3:** On account deletion, remaining public contributions stay visible as "Deleted member"
- **D4:** Deleting original post removes source text, leaves stable deleted-post placeholder at permalink
- **D4:** Chat becomes read-only after post deletion
- **D3 (by analogy, proposed):** bookmark references are the member's own interaction records: strip the deleted member's IDs from all `bookmarkedBy` arrays **without decrementing `dayPoints`/trending** — mirroring the approved rule that account deletion alone does not decrement aggregate counts (votes). 🔧 proposed, not implemented

**Gaps:**
1. Account deletion does not disassociate posts from user (no "Deleted member" attribution)
2. Deleted post does not leave a stable permalink placeholder
3. Post deletion does not enforce read-only chat (no subscription/query gating)
4. Aggregate vote counts not validated against policy (D3: unwithdrawn votes remain in totals)
5. **(2026-11-30)** No cleanup step strips deleted members from `bookmarkedBy`/`approvedBy`/`rejectedBy`/`reportedBy` arrays on other members' posts; publicly exposed IDs linger indefinitely

**Unknowns:**
- Whether `votedBy` Json field is still written (legacy shape vs. new shape)
- How to handle `approvedBy`/`rejectedBy`/`reportedBy` arrays containing deleted user IDs
- Whether `dayPoints`/trending should follow the D3 no-decrement rule for bookmarks (proposed above) or be recomputed on deletion — founder/PO confirmation needed

---

### Comment Model

**File:** `prisma/schema/post.prisma`
**Collection:** `comments`

**Fields:**
- `userId` (FK, required) — author
- `postId` (FK, optional) — linked post
- `content` (text)
- `startWordIndex`, `endWordIndex` (passage-level comment span)
- `deleted` (Boolean, default false) — soft-delete flag

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the author
- **Identifier/reference:** `userId` FK
- **Provenance:** ✅ runtime — `addComment` (authenticated; `commentResolver.ts:29-107`); post-room membership side-effect via `addUserToPostRoom`
- **Visibility:** ✅ public read via public `post`/`user` queries (`Post.comments`, `User.comments`), including raw author userId and the author's public profile; edits/deletes owner-or-admin (`commentResolver.ts:147,182`)
- **Retention basis:** none defined; soft-delete flag only. Required outcome: D3 "Deleted member" disassociation + D4 in-place tombstone

**Current deletion behavior:**
- ✅ `deleteComment` mutation exists (soft-delete via `deleted: true`)
- ✅ Soft-deleted comments are not editable
- ✅ Author-only deletion (authorization check)

**Policy requirement (D3, D4):**
- **D3:** On account deletion, remaining comments stay visible as "Deleted member"
- **D4:** Deleting individual comment leaves in-place tombstone: "Message deleted by its author"

**Gaps:**
1. Account deletion does not disassociate comments (no "Deleted member" attribution)
2. No tombstone text for deleted comments (only `deleted: true` flag)
3. Tombstone constant exists (`DELETED_MESSAGE_TEXT`) but not applied to comments

**Unknowns:**
- Whether passage-level comments (startWordIndex/endWordIndex) need special handling
- How to render deleted comments in UI (tombstone vs. hidden)

---

### Quote Model

**File:** `prisma/schema/post.prisma`
**Collection:** `quotes`

**Fields:**
- `userId` (FK, mapped from `quoter`) — quote author
- `quoted` (FK, optional) — legacy post-author ID
- `postId` (FK, required) — source post
- `quote` (text) — quoted passage
- `startWordIndex`, `endWordIndex` (passage span)
- `deleted` (Boolean, default false) — soft-delete flag

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the quote's author (independently authored artifact per D4)
- **Identifier/reference:** `userId` (mapped field `quoter`) FK; legacy `quoted` post-author ID (never written by the current backend)
- **Provenance:** ✅ runtime — `addQuote` (authenticated; `quoteResolver.ts:60-111`)
- **Visibility:** ✅ public read via `Post.quotes` on public post queries; `latestQuotes` requires authentication (not in `PUBLIC_QUERIES`); deletes owner-or-admin (`quoteResolver.ts:133`)
- **Retention basis:** none defined; soft-delete flag only. Required outcome: D4 — independent quote-responses survive source deletion

**Current deletion behavior:**
- ✅ `deleteQuote` mutation exists (soft-delete via `deleted: true`)
- ✅ Author-only deletion (authorization check)
- ✅ Soft-deleted quotes filtered in queries (`deleted: { $ne: true }`)

**Policy requirement (D4):**
- **D4:** Independently authored quote-and-response survives deletion of quoted source post
- **D4:** Source author may request voluntary removal through DMs; no automated consent workflow

**Gaps:**
1. Account deletion does not disassociate quotes (no "Deleted member" attribution)

**Intentionally out of policy (confirmed by PO 2026-11-24):**
- No quotation-notification mechanism — quote authors are **not** notified when a quoted source post is deleted. Excluded from the approved policy by design; **not a missing feature.**
- No dedicated removal-request workflow — source authors may request voluntary removal through DMs (D4); no automated consent workflow. Excluded from the approved policy by design; **not a missing feature.**

**Unknowns:**
- Whether `quoted` field is still written (legacy field)
- How to handle quotes of deleted posts in UI

---

### Vote Model — ✅ runtime-active (revalidated 2026-12-01)

**File:** `prisma/schema/post.prisma`
**Collection:** `votes`

**Fields:**
- `userId` (FK, required) — voter
- `postId` (FK, required) — voted post
- `type` (VoteType: up, down)
- `startWordIndex`, `endWordIndex` (passage-level vote span)
- `tags` (String — legacy votes hold one tag, new votes a list; the field resolver joins arrays)
- `content` (the quoted passage text — server-derived from the post, never client-supplied)
- `deleted` (Boolean, default false) — soft-delete flag (withdrawal)

**Verified runtime behavior (revalidated 2026-12-01, post-merge):**
- ✅ **Voting is implemented** (`app/data/resolvers/voteResolver.ts`, passage voting per #542): Agree/Disagree, True/False and Like/Dislike are independent pairs; a member holds at most one response per pair; choosing the other side replaces it. `addVote` requires the voter to vote as themselves, rejects deleted posts, rate-limits at 30 votes/minute (repeats don't count), and writes the post's `upvotes`/`downvotes`/`votedBy` totals transactionally (write-conflict retried, #747).
- ✅ `deleteVote` is **owner-or-admin**, soft-deletes (`softDeleteVotes`), decrements the post's totals in the same transaction, and keeps `votedBy` membership in sync with the member's remaining live votes.
- ✅ **No post-deleted check in `deleteVote`** — withdrawal remains possible after the original post is closed/deleted, which matches D4's rule ("the original voter may withdraw a previously cast vote even after post closure"). New votes on a deleted post are refused (`addVote` rejects `post.deleted`).
- ❗ **Correction history (kept for auditability):** the 2026-11-30 pass concluded "no vote write path exists" — that was **true of the pre-merge baseline this branch then carried**, where `voteResolver.ts` did not exist. The #817 review flagged the stale baseline; after merging current `main`, voting is fully implemented and the earlier "broken frontend contract" finding is withdrawn.

**Deletion-inventory fields (revalidated 2026-12-01):**
- **Owner:** the voter (a vote is the member's own interaction history)
- **Identifier/reference:** `userId` FK + `Post.votedBy` denormalization (runtime-maintained by `updatePostCounts`)
- **Provenance:** ✅ runtime — `addVote`/`deleteVote` (`voteResolver.ts`), transactional with post totals
- **Visibility:** ✅ public read of raw voter userIds via `Post.votes` on public post queries and `User.votes`; mutations owner-scoped (deleteVote also allows admin)
- **Retention basis:** none defined; soft-delete withdrawal exists per vote, no bulk-by-user path. Required outcome: D3 — aggregates preserved, voter-to-account attribution removed on account deletion

**Policy requirement (D3):**
- **D3:** Previously unwithdrawn votes remain in aggregate totals after account deletion
- **D3:** Individual voter-to-account attribution/history must be removed
- **D3:** No stable "deleted voter" pseudonym that enables reconstructing voting history
- **D3:** Account deletion alone does not decrement existing counts
- **D4:** Withdrawal after post closure — ✅ already permitted by the runtime (`deleteVote` has no post-deleted check)

**Gaps:**
1. Account deletion does not sever voter-to-account link
2. Vote history reads still expose user attribution (public `Post.votes`, `User.votes`)
3. No mechanism to preserve aggregate totals while removing user attribution (no account-deletion operation exists)
4. VoteLog records still reference user

**Unknowns:**
- Whether passage-level votes need special handling in the disassociation operation
- How to handle `tags` and `content` fields after account deletion
- GDPR implications of civic posts/votes (Article 9 special-category opinions)

---

### VoteLog Model — ⚠️ legacy (retention analysis added 2026-11-24)

**File:** `prisma/schema/post.prisma`
**Collection:** `votelogs`

**Purpose (legacy):** audit log of vote actions in the legacy token economy (tokens spent, direction changes)

**Verified runtime behavior:**
- ⚠️ **Never written by the current backend.** No resolver, service, GraphQL type, or frontend usage writes or reads `votelogs` (repo-wide verification 2026-11-24; the Mongoose model at `app/data/models/VoteLog.ts` is referenced only by CRUD test scripts). All existing rows are pre-migration legacy data.

**What is retained:** `userId`, `voteId`, `postId`, `title`, `author`, `description`, `action`, `type` (up/down), `tokens`, `created` — a per-user behavioral voting history tied to a legacy internal token economy.

**Why it exists:** the legacy system logged each vote action with its token cost, apparently for an audit/history view. **No current feature consumes it.**

**Actual legal/financial purpose:** **weak.** The token economy is not a real currency; no current financial system writes or reads these records; no terms or policy references them as financial records. Calling VoteLog a "financial record" is not supportable today.

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the member (per-user behavioral voting history)
- **Identifier/reference:** `userId` FK (+ `voteId`, `postId`, legacy `author`)
- **Provenance:** ⚠️ legacy only — never written by the current backend (verified 2026-11-24)
- **Visibility:** ✅ **not exposed** — no GraphQL type or read path exists; the Mongoose model is referenced only by CRUD test scripts
- **Retention basis:** none defined. Recommendation: deletable personal data — delete with account (legal review, O2)

**Current deletion behavior:**
- ❌ No deletion mechanism; legacy records persist indefinitely

**Gaps:**
- Retention policy undecided (pending legal review)

**Recommendation for legal review:**
- Treat as **deletable personal data** — a per-user behavioral history with no active legal or financial purpose. Recommended: delete with the account. If legal insists on retention, disassociate `userId`. Decision reserved for legal review per PO (2026-11-24).

---

### Reaction Model

**File:** `prisma/schema/post.prisma`
**Collection:** `reactions`

**Fields:**
- `userId` (FK, required) — reactor
- `actionId`, `messageId` (FKs, optional) — reacted entity
- `emoji` (text)

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the reactor
- **Identifier/reference:** `userId` FK
- **Provenance:** ✅ runtime — `addMessageReaction` (`chatResolver.ts:406-431`), `addActionReaction` (`reactionResolver.ts:74-89`); both authenticated, with room `assertCanWrite` gating for message reactions
- **Visibility:** ✅ **public read of raw reactor userIds, unauthenticated** — `messageReactions` and `actionReactions` are both in `PUBLIC_QUERIES` (`requireAuth.ts:15-40`); deletes owner-only (`reactionResolver.ts:141`)
- **Retention basis:** none defined; a hard-delete mutation exists per reaction but no bulk-by-user path. Required outcome: D3-adjacent — member interaction records removed/disassociated on account deletion

**Current deletion behavior:**
- ✅ `deleteActionReaction` mutation exists (hard-delete)
- ✅ Author-only deletion (authorization check)

**Policy requirement:**
- Reactions are user-authored contributions; follow D3/D4

**Gaps:**
1. Account deletion does not remove or disassociate reactions
2. No clear policy on whether reactions are "contributions" or "metadata"

**Unknowns:**
- Whether reactions should be deleted, disassociated, or retained
- How to handle reactions on messages after account deletion

---

### Message Model

**File:** `prisma/schema/messaging.prisma`
**Collection:** `messages`

**Fields:**
- `userId` (FK, required) — author
- `messageRoomId` (FK, required) — chat room
- `userName` (optional) — cached author name
- `title`, `text` (content)
- `readBy`, `readByDetailed`, `deliveredTo` (read receipts)
- `deleted` (Boolean, default false) — soft-delete flag

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the author for post-chat messages; **both participants for DMs** (shared correspondence, D5)
- **Identifier/reference:** `userId` FK + `readBy`/`readByDetailed`/`deliveredTo` arrays (other members' read state referencing themselves) + cached `userName`
- **Provenance:** ✅ runtime — `createMessage` (authenticated + `assertCanWrite` room gating, `messageWrites.ts:53-133`; DM rooms auto-created with block check); read state via `updateMessageReadBy` (membership, `chatResolver.ts:342-404`)
- **Visibility:** ✅ **post-chat history is publicly readable unauthenticated, including every member's read receipts** — `messages` is a PUBLIC query and post rooms are readable by anyone (`roomAccess.ts:8-11`); DM rooms membership-gated; deletes author-only, DMs excluded (`chatResolver.ts:321-322`)
- **Retention basis:** none defined; soft-delete tombstone for post-chat only. Required outcome: D4 tombstones / D5 read-only room with "Deleted member" attribution

**Current deletion behavior:**
- ✅ `deleteMessage` mutation exists (soft-delete via `deleted: true`)
- ✅ Only post-chat messages can be deleted (USER messageType forbidden)
- ✅ Deleted messages show tombstone: "Message deleted by its author"
- ✅ Author-only deletion (authorization check)

**Policy requirement (D4, D5):**
- **D4:** Deleting individual chat message leaves in-place tombstone
- **D5:** Direct messages cannot be deleted, unsent, or hidden
- **D5:** After account deletion, DM recipient retains history; sender becomes "Deleted member"

**Gaps:**
1. Account deletion does not disassociate messages (no "Deleted member" attribution)
2. No mechanism to make DM rooms read-only after account deletion
3. ~~No subscription gating~~ **(revalidated 2026-12-01)** subscription gating now exists: room membership is asserted (`assertRoomSubscriptionAccess`), disabled accounts are refused at subscribe and killed on live sockets (≤60 s, #835/#793) — the remaining gap is that no *deleted-account* state exists for these gates to key on (D1)

**Unknowns:**
- How to handle `readBy`/`readByDetailed`/`deliveredTo` arrays containing deleted user IDs
- Whether `userName` cache needs invalidation

---

### DirectMessage Model — ⚠️ dead (verified 2026-11-24)

**File:** `prisma/schema/messaging.prisma`
**Collection:** `directmessages`

**Verified classification: dead model — not in use anywhere in the current stack.**
- No Mongoose model exists (`app/data/models/` has `Message.ts` and `MessageRoom.ts`, no DirectMessage)
- No GraphQL type, resolver, or subscription references it
- No frontend usage — `ChatList.tsx`'s `isDirectMessage` is an unrelated local helper over `ChatRoom`, not this model
- Referenced only by the Prisma schema (including the `User.directMessages` relation, `prisma/schema/user.prisma:48`) and CRUD test scripts
- Current 1:1 chats use `MessageRoom` with `messageType: USER`

**Deletion-inventory fields (2026-11-30):** Owner: N/A (dead model); identifier: `userId` FK in schema only; provenance: pre-migration legacy at most; visibility: ✅ **not exposed** — zero references in `app/` beyond the Prisma relation; retention basis: none — legacy rows unmanaged, production-existence question pending with founder/infra.

**Current deletion behavior:** N/A in runtime; any legacy production rows persist unmanaged.

**Policy relevance (D5):** none for the live system — the DM policy applies to `Message`/`MessageRoom`.

**Follow-up (filed separately after Stage A review):**
1. Confirm whether the production `directmessages` collection holds legacy documents
2. If empty: drop the model from the schema; if not: decide migration to `MessageRoom(messageType: USER)` or archival

---

### MessageRoom Model

**File:** `prisma/schema/messaging.prisma`
**Collection:** `messagerooms`

**Fields:**
- `userIds` (String[] array) — participant IDs
- `postId` (FK, optional) — linked post (for post-chat rooms)
- `messageType` (MessageType: USER, POST, SYSTEM)
- `isDirect` (Boolean) — legacy flag
- `lastSeenMessages` (Json) — per-user read state
- `unreadMessages` (Int)

**Deletion-inventory fields (2026-11-30):**
- **Owner:** participants jointly for DM rooms (D5 shared correspondence); derived from the post for post-chat rooms (D4)
- **Identifier/reference:** `userIds` String[] + `lastSeenMessages` per-user read state (Json)
- **Provenance:** ✅ runtime — created/extended by `addPost`/`addComment`/`createMessage` via `addUserToPostRoom` (`resolvers/utils/messages.ts:93-139`); no user-removal path exists
- **Visibility:** ✅ **post-room membership IDs are public** — `post { messageRoom { users } }` on the public post query returns raw `userIds` (`resolvers/utils/posts.ts:193-241`); room lists (`messageRooms`) owner-scoped; DM rooms membership-only (`roomAccess.ts:8-19`)
- **Retention basis:** none defined; no room deletion or user-removal mechanism. Required outcome: D4/D5 — read-only room, surviving DM history, read-state cleanup

**Current deletion behavior:**
- ❌ No deletion mechanism
- ❌ No mechanism to remove user from `userIds` array
- ❌ No mechanism to make room read-only

**Policy requirement (D4, D5):**
- **D4:** Post-chat room becomes read-only after post deletion
- **D5:** DM room becomes read-only after participant account deletion
- **D5:** Shared DM rooms survive independently of Buddy status (D6)

**Gaps:**
1. No mechanism to remove deleted user from `userIds`
2. No read-only flag or enforcement (post-deletion or post-participant-deletion)
3. ~~No subscription/query gating for deleted users~~ **(revalidated 2026-12-01)** subscription authorization now exists (room-membership asserted; disabled accounts refused and killed ≤60 s, `subscriptions.ts:96-126`, `wsSession.ts`) — remaining gap is the missing D1 deleted-account state
4. `lastSeenMessages` contains deleted user IDs

**Unknowns:**
- How to handle room queries when participant is deleted
- Whether to keep deleted user in `userIds` for history or remove them

---

### Notification Model

**File:** `prisma/schema/messaging.prisma`
**Collection:** `notifications`

**Fields:**
- `userId` (FK, required) — recipient
- `userIdBy` (FK, optional) — sender/actor
- `label`, `status`, `notificationType`, `postId` (metadata)

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the recipient (`userId`); `userIdBy` references the acting member
- **Identifier/reference:** `userId` (required) and `userIdBy` (optional) FKs
- **Provenance:** ✅ runtime — internal `addNotification` (`notifications.ts:126-148`) fired from comment creation and other events
- **Visibility:** ✅ owner-only reads — the `notifications` query returns the caller's own, status `new`, limit-capped (`notificationResolver.ts:37-54`); own-only subscription (`subscriptionResolver.ts:129-133`); sender identity via sanitized public user select
- **Retention basis:** none defined; recipient-side soft removal only. Required outcome: D6 — cancel/clear relationship-derived notifications; disassociate actor references

**Current deletion behavior:**
- ✅ `removeNotification` mutation exists (soft-delete via `status: 'deleted'`)
- ✅ Recipient-only removal (authorization check)

**Policy requirement:**
- Notifications are derived records; follow D3/D6

**Gaps:**
1. Account deletion does not remove or disassociate notifications
2. No mechanism to handle notifications from deleted users
3. `userIdBy` may reference deleted accounts

**Unknowns:**
- Whether notifications should be deleted, disassociated, or retained
- How to render notifications from deleted users in UI

---

### Activity Model

**File:** `prisma/schema/activity.prisma`
**Collection:** `activities`

**Purpose:** Activity feed events (posted, voted, commented, etc.)

**Fields:**
- `userId` (FK, required) — actor
- `postId`, `voteId`, `commentId`, `quoteId` (FKs, optional) — related entities
- `activityType`, `content` (metadata)

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the acting member (derived record of public actions)
- **Identifier/reference:** `userId` FK + optional post/vote/comment/quote IDs
- **Provenance:** ✅ runtime — internal `logActivity` (`activities.ts:52-67`) from `addPost`/`addComment`/`addQuote`
- **Visibility:** ✅ **public per-user feed** — `activities(user_id:)` is in `PUBLIC_QUERIES` and serves a member's action history **unauthenticated** (`activityResolver.ts:57-139`); the following-feed (no arg) requires a session
- **Retention basis:** none defined. Required outcome: D6 — participation-derived records reviewed separately; account deletion must remove the per-user activity feed (otherwise it reconstructs a departed member's history)

**Current deletion behavior:**
- ❌ No deletion mechanism; records persist indefinitely

**Policy requirement:**
- Activity is a derived record; follow D3/D6

**Gaps:**
- Account deletion does not remove or disassociate activity records
- No clear policy on activity retention

**Unknowns:**
- Whether Activity records should be deleted or disassociated
- How to handle activity feed for deleted users

---

### Roster Model — ⚠️ read-only legacy, UI-active (verified 2026-11-24)

**File:** `prisma/schema/social.prisma`
**Collection:** `rosters`

**Verified classification: legacy with an active read path.**
- ❗ **Zero runtime write paths** — no mutation anywhere creates, updates, or deletes rosters; writes exist only in local fixture/test scripts
- ✅ GraphQL-exposed read: `getRoster` query (`app/data/resolvers/rosterResolver.ts:12-52`, read-only). ~~`User.rosters` and `Tag.rosters` field resolvers~~ — **corrected 2026-11-30:** those field resolvers live in `app/data/types/` and are **dropped when the schema is built** (#842: `domainTypeDefs` prints the types to SDL, discarding `resolve` functions), so `user { rosters }` and `tag { rosters }` resolve `null` — broken fields, **not** public leaks
- ❗ **Re-verified 2026-11-30 — `getRoster` returns buddies' email addresses to the roster owner:** the resolver hydrates each entry's `buddy` from a full Mongoose `User.find(...).lean()` document with no field selection (`rosterResolver.ts:27,46`). Serialized through default field resolution (the type-level resolvers are dropped, #842), so any authenticated member querying `getRoster { buddy { email } }` receives their buddies' real email addresses. Follow-up candidate (privacy exposure independent of deletion, but deletion must also not leave this path dangling)
- ✅ **(revalidated 2026-12-01)** **The frontend no longer reads rosters** — zero matches for `GET_ROSTER`/`getRoster` in `quotevote-frontend/`; the buddy UI now uses `GET_BUDDY_LIST` (`src/graphql/queries.ts:6`), served by `getBuddyList` with a sanitized `{id, name, username, avatar}` select ("Never select email", `buddyResolver.ts:18-19`). The remaining exposure is **backend-only** (direct GraphQL `getRoster` / `User.rosters`), and `rosterMigration.ts` is **script-only** (operator-run audit/backfill; no runtime migration touches rosters)
- ✅ `BuddyRelationship`/`UserBlock` fully replaced Roster in runtime writes (`buddyResolver.ts:154-209`, `userBlockResolver.ts:42-44`); no code path writes both collections
- ✅ One-time idempotent backfill exists: `scripts/roster-backfill.ts` (reads rosters, writes BuddyRelationship/UserBlock, never mutates rosters; `pnpm roster:audit` / `roster:backfill` / `roster:seed-fixtures`)
- ✅ **(revalidated 2026-12-01)** ~~Frontend buddy write mutations still send legacy Roster-shaped arguments (#582)~~ — resolved: neither `frontendContract.ts` nor the frontend mutation documents reference Roster anymore; the frontend reads `GET_BUDDY_LIST` and writes via the buddy/block mutations

**Deletion-inventory fields (2026-11-30):**
- **Owner:** both pair members (`userId`, `buddyId`)
- **Identifier/reference:** `userId`/`buddyId` FKs + `initiatedBy`
- **Provenance:** ⚠️ legacy — zero runtime writes (verified 2026-11-24)
- **Visibility:** ✅ authenticated, owner-scoped via `getRoster` — but see the ❗ email finding above; `User.rosters`/`Tag.rosters` resolve `null` (#842)
- **Retention basis:** none defined; legacy rows persist indefinitely. Founder decision O4 (backfill prerequisite vs. retire)

**Policy relevance (D6):** ~~because the UI reads rosters, deletion cleanup must remove the deleted user's roster rows~~ **(revalidated 2026-12-01)** with the frontend weaned onto `GET_BUDDY_LIST`, the remaining D6 obligations are: (a) the backend `getRoster`/`User.rosters` read paths still serve legacy rows to any authenticated member who queries them directly — remove or gate them; (b) `getRoster`'s full-document-with-email exposure remains a live backend finding.

**Current deletion behavior:**
- ❌ No runtime deletion path for individual users' roster rows (backfill scripts are operator-run, not part of any workflow)

**Gaps:**
1. No deletion-workflow step covers rosters today
2. Retirement plan (post-backfill hard-drop) undecided

**Decision for founder (O4, simplified 2026-12-01):** with the UI already weaned, the remaining choice is narrower — retire the `getRoster`/`User.rosters` backend paths and hard-drop the legacy collection after an audit, or keep them read-only until a final migration sweep. The "run backfill as deletion-workflow prerequisite" option is no longer required by the UI.

---

### BuddyRelationship Model

**File:** `prisma/schema/social.prisma`
**Collection:** `buddyrelationships`

**Purpose:** Mutual buddy relationships (replaces Roster)

**Fields:**
- `requesterId`, `recipientId` (FKs, required) — participants
- `pairKey` (unique) — "<smallerId>:<largerId>"
- `status` (BuddyStatus: pending, accepted)

**Deletion-inventory fields (2026-11-30):**
- **Owner:** both participants (mutual relationship)
- **Identifier/reference:** `requesterId`/`recipientId` FKs + unique `pairKey`
- **Provenance:** ✅ runtime — `addBuddy`/`acceptBuddy`/`declineBuddy`/`removeBuddy` (`buddyResolver.ts:143-212`), authenticated with block checks
- **Visibility:** ✅ participant-scoped reads (`getBuddyList`, `buddyRequests` — own only); user fields sanitized (`USER_SELECT` "Never select email", `buddyResolver.ts:18-19`); no public exposure
- **Retention basis:** none defined. Required outcome: D6 — remove all edges and pending requests on deletion

**Current deletion behavior:**
- ❌ No deletion mechanism

**Policy requirement (D6):**
- **D6:** Remove all incoming/outgoing Buddy relationships
- **D6:** Cancel pending Buddy requests

**Gaps:**
1. Account deletion does not remove BuddyRelationship records
2. No bulk deletion by requesterId or recipientId

**Unknowns:**
- How to handle pending vs. accepted relationships
- Whether to notify other party of relationship removal

---

### UserBlock Model

**File:** `prisma/schema/social.prisma`
**Collection:** `userblocks`

**Purpose:** User-to-user blocking

**Fields:**
- `blockerId`, `blockedUserId` (FKs, required) — participants

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the blocker (directional record)
- **Identifier/reference:** `blockerId`/`blockedUserId` FKs
- **Provenance:** ✅ runtime — `blockUser`/`unblockUser` (`userBlockResolver.ts:29-65`); blocking also deletes pending buddy requests
- **Visibility:** ✅ authenticated, pairwise booleans only (`userBlockStatus`); block lists are never exposed to other members
- **Retention basis:** none defined. Required outcome: D6 — remove both directions on deletion

**Current deletion behavior:**
- ❌ No deletion mechanism

**Policy requirement (D6):**
- **D6:** Remove all incoming/outgoing UserBlock relationships

**Gaps:**
1. Account deletion does not remove UserBlock records
2. No bulk deletion by blockerId or blockedUserId

**Unknowns:**
- How to handle blocks after account deletion
- Whether blocked user should be notified

---

### UserInvite Model

**File:** `prisma/schema/social.prisma`
**Collection:** `userinvites`

**Purpose:** Invitation system

**Fields:**
- `email`, `code`, `status` (invite data)
- `invitedById` (FK, optional) — inviter

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01):**
- **Owner:** the inviter (`invitedById`) + the platform (administrative record of the invited email address)
- **Identifier/reference:** `invitedById` optional FK + the invited **email address** — the identifier of a not-yet-member; invite completion also creates a placeholder `User` row carrying that email
- **Provenance:** ✅ runtime — **any active member may now invite** (`sendUserInvite` requires `accountStatus === 'active'`, rate-limited 10/hour, capped at 20 pending unexpired invites, `userInviteResolver.ts:450-515`); admin approval flow creates admin-originated invites
- **Visibility:** ✅ `userInviteRequests` returns request emails, now gated by **`inviteApprover`-or-admin** (`userInviteResolver.ts:320`); `getUserInvites` shows members only their own invites (`:347-395`); `verifyInviteSignupToken` is token-gated public; invite links/tokens are never returned in production (`:756-757`)
- **Retention basis:** none defined. Required outcome: D2/D9-adjacent — invites are pre-account records of email addresses; retention after inviter deletion is a founder/legal question

**Current deletion behavior:**
- ❌ No deletion mechanism

**Policy requirement:**
- UserInvite is an administrative record
- Retention basis may differ from account data

**Gaps:**
- Account deletion does not remove or disassociate invites
- No clear policy on invite retention

**Unknowns:**
- Whether UserInvite records should be deleted or retained
- How to handle pending invites from deleted accounts

---

### UserReport Model

**File:** `prisma/schema/social.prisma`
**Collection:** `userreports`

**Purpose:** User-to-user reports (harassment, spam, etc.)

**Fields:**
- `reportedUserId`, `reporterId` (FKs, required) — participants
- `reason`, `description`, `status`, `severity`, `adminNotes` (report data)

**Verified runtime behavior (revalidated 2026-12-01):** ✅ **`reportUser` now has a resolver** (`userResolver.ts:1164-1252`) — writes `prisma.userReport.create` (`:1228`) with an actor-bound reporter, and reputation is recalculated as a side effect (`:1241-1246`). The 2026-11-24 "no runtime write path" finding was true of the old baseline; the moderation-hold workflow's core model is writable again. **D7 relevance:** the hold/screening/purge workflow itself still does not exist — the write path is no longer the blocker; the retention workflow is.

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01):**
- **Owner:** the reporter; the record is *about* the reported member
- **Identifier/reference:** `reporterId`/`reportedUserId` FKs
- **Provenance:** ✅ runtime — `reportUser` (`userResolver.ts:1164-1252`)
- **Visibility:** ✅ **moderator-or-admin-gated** read (`getUserReports`, `requireRole(context, 'moderator')`, `userResolver.ts:359`, take ≤100)
- **Retention basis:** none defined. Required outcome: D7 (2026-12-16 amendment) — preliminary incident-specific screening hold max **14 elapsed days (14 × 24h)** from valid deletion authorization (trusted server UTC `authorizedAt`); qualified evidence max **30 elapsed days (30 × 24h)** from the same authorization inclusive of screening; ordinary deletion runs in parallel; quarantine is blocked/not implemented

**Current deletion behavior:**
- ❌ No deletion mechanism; records persist indefinitely

**Policy requirement (D7, 2026-12-16 amendment):**
- **D7:** When an unresolved report exists at valid deletion authorization, only the reported incident and minimum necessary context may enter a preliminary screening hold for at most **14 elapsed days (14 × 24h)** from trusted server UTC `authorizedAt`
- **D7:** Only incident-specific/qualified evidence is eligible; a report alone is an allegation and does not qualify the record for the remaining period
- **D7:** Qualified credible safety or serious/material Terms evidence may be retained for at most **30 elapsed days (30 × 24h)** from the same valid deletion authorization, inclusive of screening; erase earlier when purpose ends; longer only under a separate documented lawful exception
- **D7:** Clocks never reset from retries, delayed completion, partial failures, late reports, moderator reopening, or backup restore; ordinary deletion continues in parallel with no account-wide hold
- **D7:** Reports after departure remain possible but cannot revive expired evidence or renew an automatic 14-day hold
- **D7:** Author-deleted public-text quarantine is conditionally approved direction only — **DO NOT IMPLEMENT** pending legal, engineering, disclosure and separate production approval

**Gaps:**
1. No mechanism to trigger the preliminary screening hold on account deletion
2. No 14-elapsed-day screening workflow anchored to `authorizedAt`
3. No 30-elapsed-day automatic purge or early-erasure control
4. No evidence isolation mechanism
5. No audit trail for reviewer qualification
6. No quarantine (blocked/not implemented by policy)

**Unknowns:**
- How to handle pending reports when an account is deleted (implementation design; policy timing is resolved by the 2026-12-16 amendment)
- Whether reporter identity should be protected
- Exact implementation of qualified-evidence scope, lawful exceptions and restore replay (Stage B / legal review)

---

### BotReport Model

**File:** `prisma/schema/social.prisma`
**Collection:** `botreports`

**Purpose:** Bot/spam reports

**Fields:**
- `userId`, `reporterId` (FKs, required) — participants

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the reporter; the record is *about* the reported member
- **Identifier/reference:** `reporterId`/`userId` FKs + denormalized `User.botReports` counter and `lastBotReportDate` on the reported user (`userResolver.ts:937-945`)
- **Provenance:** ✅ runtime — `reportBot` (`userResolver.ts:862-951`), authenticated and actor-bound
- **Visibility:** ✅ per-report rows never exposed via GraphQL; aggregate read only via `getBotReportedUsers` — **moderator-or-admin gated** (`requireRole(context, 'moderator')`, `userResolver.ts:414`) and **still includes email** (`BOT_REPORTED_USER_SELECT`, `:222-233`)
- **Retention basis:** none defined. Required outcome: D7-aligned retention under the 2026-12-16 amendment (max 14 elapsed days preliminary screening / max 30 elapsed days qualified evidence from valid deletion authorization; quarantine blocked/not implemented); the member's `botReports` counters must be removed on deletion

**Current deletion behavior:**
- ❌ No deletion mechanism; records persist indefinitely

**Policy requirement (D7):** Bot reports follow the same amended D7 retention policy as UserReports (14-elapsed-day preliminary screening / 30-elapsed-day qualified evidence from valid deletion authorization; quarantine blocked)

**Gaps:**
- Same as UserReport model

**Unknowns:**
- Whether BotReport follows D7 policy
- How to handle if bot reports are separate from user reports

---

### UserReputation Model — ⚠️ persistent-reputation concern (analysis added 2026-11-24)

**File:** `prisma/schema/social.prisma`
**Collection:** `userreputations`

**Verified runtime behavior:**
- ⚠️ **Never written by the current backend** (writes exist only in tests/scripts)
- ✅ Read path: `loadUserReputation` (`app/data/resolvers/utils/reputation.ts:340-361`) reads a stored legacy row **raw**; if none exists it **calculates a fresh score on the fly and does not save it**
- ✅ **(revalidated 2026-12-01)** reputation is also recalculated as a side effect of `reportUser` (`userResolver.ts:1241-1246`); the root `getUserReputation` query and `recalculateReputation` mutation still have **no resolvers** (part of #841's dead set)
- ✅ Exposed on profiles via the `User.reputation` field resolver (`userResolver.ts:954-961`), consumed by frontend Profile components
- ❗ `getUserReputation(userId: String!): UserReputation` is **declared in the GraphQL SDL (`query_definition.ts:55`) but has no resolver** — a dead declaration
- ⚠️ `inviteNetworkScore` is a stub that always returns 0; report metrics are hardcoded 0 (TODOs at `reputation.ts:209-215`)

**What `conductScore` actually is (verified, `reputation.ts:141-159`):**
- A 0–500 behavioral score: neutral baseline 300, up to +100 for a favorable up/down-vote ratio, up to +50 for post count, up to +50 for comment count
- Weighted at **40% of `overallScore`** (`reputation.ts:32-36`)
- Derived entirely from public activity — **not** from reports (report metrics are unimplemented stubs)

**Persistent-reputation analysis (PO concern, 2026-11-24):**
- The **stored rows** are legacy data; the current backend does not perpetuate them
- However, the **on-the-fly calculation keeps the concept alive**: a user with no stored row still gets a computed, publicly displayed score. Removing stored rows alone does not stop reputation scoring — the calculation path itself (`User.reputation` resolver + frontend consumers) is a separate decision
- The score is per-user profiling (behavioral history reduced to a number, publicly displayed) — squarely the persistent-reputation tracking the founder flagged

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the scored member (behavioral profiling)
- **Identifier/reference:** `userId` FK + an embedded `User.reputation` copy on the Prisma User (`prisma/schema/user.prisma:38`)
- **Provenance:** ⚠️ stored rows are legacy; the current backend computes the score on the fly and does not save it
- **Visibility:** ✅ **public** — `User.reputation` (incl. `conductScore` and `history`) is part of `PUBLIC_USER_SELECT` (`userPrismaMapper.ts:42`) and the `user` query is public: scores are readable **unauthenticated** (`userResolver.ts:953-962`, `reputation.ts:340-361`)
- **Retention basis:** none defined. Founder decision O5 (delete stored rows + retire the on-the-fly calculation, or keep)

**Current deletion behavior:**
- ❌ No deletion mechanism; stored legacy rows persist indefinitely

**Gaps:**
1. No deletion mechanism for stored rows
2. No policy on whether the on-the-fly calculation should exist at all

**Decision for founder (per PO 2026-11-24):** delete stored rows with the account **and** retire the on-the-fly `User.reputation` calculation, or keep the concept. This decision affects D3 (what "Deleted member" profiles expose) and the Stage B implementation scope.

---

### Tag Model

**File:** `prisma/schema/tag.prisma`
**Collection:** `groups`

**Purpose:** Content tags/groups (legacy "groups")

**Verified runtime behavior (revalidated 2026-12-01):** ✅ **`createTag` now has a resolver** (`tagResolver.ts:121`, also used by instance setup) — the 2026-11-24 "read-only, no resolver" finding was true of the old baseline. Tag creation is runtime-writable again.

**Fields:**
- `creatorId` (FK, required) — creator
- `adminIds`, `allowedUserIds` (String[] arrays) — participants
- `privacy`, `title`, `description` (metadata)

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the creator; `adminIds`/`allowedUserIds` reference other members
- **Identifier/reference:** `creatorId` FK + `adminIds`/`allowedUserIds` String[] arrays
- **Provenance:** ✅ runtime — `createTag` now has a resolver (`tagResolver.ts:121`, revalidated 2026-12-01; previously read-only)
- **Visibility:** ✅ fully public reads, **unauthenticated** — `tag`/`tags` are in `PUBLIC_QUERIES` and return raw member/admin/creator IDs verbatim; ⚠️ the `privacy` field is not enforced on backend reads (#837, filed)
- **Retention basis:** none defined; legacy rows persist indefinitely. Required outcome: D6-adjacent — strip deleted members from the arrays

**Current deletion behavior:**
- ❌ No deletion mechanism

**Policy requirement:**
- Tag creator/admin/allowed lists may contain deleted user IDs
- Follow D6 (social graph removal)

**Gaps:**
1. Account deletion does not remove user from Tag arrays
2. Tag creator may be deleted; no ownership transfer

**Unknowns:**
- How to handle Tag when creator is deleted
- Whether to remove deleted users from adminIds/allowedUserIds

---

### Presence Model

**File:** `prisma/schema/realtime.prisma`
**Collection:** `presences`

**Purpose:** Real-time presence/availability status

**Fields:**
- `userId` (FK, required, unique) — user
- `status`, `statusMessage`, `lastHeartbeat`, `lastSeen` (status data)

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the member (ephemeral session state)
- **Identifier/reference:** `userId` FK (unique)
- **Provenance:** ✅ runtime — `updatePresence`/`heartbeat` (`heartbeatResolver.ts:106-235`), authenticated and session-scoped
- **Visibility:** ✅ authenticated reads — ⚠️ **any authenticated member can read any other member's full presence row** (`getPresence` incl. `preferredStatus`/`lastSeen`, `heartbeatResolver.ts:70-102`) and subscribe to anyone's presence updates (no buddy check, `subscriptionResolver.ts:106-121`)
- **Retention basis:** none defined; rows persist beyond sessions (no auto-cleanup; `clearPresence` is declared in the SDL with no resolver). Required outcome: remove on account deletion; verify cleanup on logout

**Current deletion behavior:**
- ❌ No deletion mechanism

**Policy requirement:**
- Presence is ephemeral session data
- Should be removed on account deletion

**Gaps:**
1. Account deletion does not remove Presence records
2. No automatic cleanup on session end

**Unknowns:**
- Whether Presence records should be hard-deleted
- How to handle if user deletes account while online

---

### Typing Model

**File:** `prisma/schema/realtime.prisma`
**Collection:** `typings`

**Purpose:** Real-time typing indicators

**Fields:**
- `userId` (FK, required) — user
- `messageRoomId` (FK, required) — chat room
- `isTyping`, `timestamp`, `expiresAt` (status data)

**Deletion-inventory fields (2026-11-30):**
- **Owner:** the member (ephemeral state)
- **Identifier/reference:** `userId` FK + `messageRoomId`
- **Provenance:** ✅ runtime — `updateTyping` upserts/deletes (`typingResolver.ts:68-111`); rows also erased on message send (`chatResolver.ts:286`) and room exit
- **Visibility:** ✅ authenticated + room-access reads (post rooms open to any authenticated member, `roomAccess.ts:8-19`); exposes the typing member's userId to room viewers
- **Retention basis:** ephemeral by design (`expiresAt`); no account-deletion path exists. Required outcome: remove on deletion (trivial)

**Current deletion behavior:**
- ✅ Typing indicators are cleaned up on room exit (in chatResolver)
- ❌ No deletion mechanism for account deletion

**Policy requirement:**
- Typing is ephemeral session data
- Should be removed on account deletion

**Gaps:**
1. Account deletion does not remove Typing records
2. No bulk deletion by userId

**Unknowns:**
- Whether Typing records should be hard-deleted
- How to handle if user deletes account while typing

---

### StaffAction Model — ✅ new in the revalidated baseline (added 2026-12-01)

**File:** `prisma/schema/user.prisma:99-109`
**Collection:** `staff_actions`

**Fields:**
- `actorId` (FK, required) — the staff member who acted
- `targetId` (FK, optional) — the member acted on
- `action` (StaffActionKind), `detail` (context such as the role granted/revoked), `createdAt`

**Deletion-inventory fields (2026-12-01):**
- **Owner:** the platform (append-only staff audit log); rows are *about* the actor and target
- **Identifier/reference:** `actorId` required FK, `targetId` optional FK
- **Provenance:** ✅ runtime — `recordStaffAction` writes append-only rows from staff operations (`staffActions.ts:15-36`): role changes (`setUserRoles`), `disableUser`/`enableUser` (`userResolver.ts:1287,1319`)
- **Visibility:** ✅ admin-only read (`Query.staffActions`, `staffResolver.ts:96-145`); actor/target hydrated with sanitized `PUBLIC_USER_SELECT` — no email
- **Retention basis:** none defined — **an audit-log retention question the founder must answer**: it references deleted accounts by design (moderation provenance), so D7's evidence-retention analysis should decide whether rows survive account deletion disassociated or are purged on a schedule

**Policy requirement (D7):** staff actions on a member (disable, role change) are moderation provenance — candidates for the same incident-scoped retention analysis as reports; not blanket-erased automatically.

---

### Collection Model

**File:** `prisma/schema/content.prisma`
**Collection:** `collections`

**Purpose:** User-curated post collections

**Verified classification (2026-11-24):** ⚠️ **dead** — Mongoose and Prisma models exist but there are **no executable GraphQL query or mutation resolver paths** on current main; Solid Pods portable state uses its own embedded schema (`app/solid/`). See the #500 data-access audit note at `tagResolver.ts:5-9`. Any production rows are legacy.

**Fields:**
- `userId` (FK, required) — owner
- `name`, `description`, `postIds` (collection data)

**Deletion-inventory fields (2026-11-30):** Owner: the member (dead model); identifier: `userId` FK; provenance: pre-migration legacy at most; visibility: ✅ **not exposed** — zero GraphQL paths (`tagResolver.ts:4-13` audit note); retention basis: none — legacy rows unmanaged, production-existence question pending with founder/infra.

**Current deletion behavior:**
- ❌ No deletion mechanism

**Policy requirement:**
- Collection is user-authored content; follow D3

**Gaps:**
1. Account deletion does not remove Collections
2. No clear policy on collection retention

**Unknowns:**
- Whether Collections should be deleted or retained
- How to handle `postIds` array after account deletion

---

### Domain, Creator, Content Models

**File:** `prisma/schema/content.prisma`
**Collections:** `domains`, `creators`, `contents`

**Purpose:** External content references (Solid pods, etc.)

**Current deletion behavior:**
- ❌ No user references; not affected by account deletion

**Policy requirement:**
- These models do not reference User; not in scope

**Gaps:**
- None

**Unknowns:**
- None

---

## Current Deletion Behavior

### What Exists

1. **Soft-delete flags:**
   - Post: `deleted: Boolean`
   - Comment: `deleted: Boolean`
   - Quote: `deleted: Boolean`
   - Vote: `deleted: Boolean` (withdrawal)
   - Message: `deleted: Boolean`
   - Notification: `status: 'deleted'`

2. **Hard-delete mutations:**
   - Reaction: `deleteActionReaction`

3. **Tombstone text:**
   - Message: `DELETED_MESSAGE_TEXT = 'Message deleted by its author'`

4. **Authorization checks:**
   - Author-only deletion for Post, Comment, Quote, Vote, Message, Reaction
   - Recipient-only removal for Notification

### What Does NOT Exist

1. ❌ **No account deletion workflow**
2. ❌ **No "Deleted member" disassociation**
3. ❌ **No email verification link flow**
4. ❌ **No session revocation mechanism**
5. ❌ **No deletion receipt email**
6. ❌ **No bulk deletion by userId**
7. ❌ **No read-only enforcement for deleted post chats**
8. ❌ **No DM room read-only enforcement**
9. ❌ **No social graph cleanup**
10. ❌ **No moderation evidence hold workflow**
11. ❌ **No D9 identifier lifecycle** — former usernames are not reserved, and freshly verified email reuse must create a new internal identity with no inherited history
12. ✅ **(resolved on current `main`, 2026-12-01)** ~~No write path sets `accountStatus: 'disabled'`~~ — `disableUser`/`enableUser` now exist, moderator-gated with staff protections and `StaffAction` audit logging; enforcement covers HTTP (immediate) and subscriptions (≤60 s). What still does **not** exist: any `deleted`/permanently-deleted state (D1) and any member-initiated deletion path
13. ❌ **No cleanup of a deleted member's IDs from interaction arrays on other members' content** — `Post.bookmarkedBy` is runtime-written and publicly exposed; no bulk strip by userId exists anywhere (verified 2026-11-30; unchanged on 2026-12-01)
14. ❌ **No reservation of former usernames** — D9 policy is decided (#576), but `usernames.ts` implements only normalization + case-insensitive uniqueness against *current* accounts; a renamed or deleted account's former username becomes reusable immediately (revalidated 2026-12-01)

### GraphQL Visibility — Cross-Cutting Findings (verified 2026-11-30)

Method: SDL/resolver/auth-gate mapping of all 24 user-referencing models against `PUBLIC_QUERIES` (`requireAuth.ts:15-40`), the per-resolver auth helpers, and the schema build path (`schema.ts:25-57`). Per-model results are recorded in each section above.

**1. Raw user-ID arrays readable without authentication** (revalidated 2026-12-01). The following expose member IDs (current or, after a deletion, stale) to unauthenticated clients through public queries:

- `Post.userId`, `Post.approvedBy/rejectedBy/votedBy/bookmarkedBy` (all public post queries; `app/data/types/Post.ts:62-77`) — ❗ **`Post.reportedBy` was removed from this list by #846**: it is now moderator-gated, others see only themselves (`postsResolver.ts:220-228`)
- `Comment.userId`, `Quote.quoter` (via public `post`/`user` queries)
- `Reaction.userId` (`messageReactions`, `actionReactions`)
- `Message.readBy/readByDetailed` (post-room history — everyone's read receipts)
- `MessageRoom.users` (post-room membership via `post { messageRoom { users } }`)
- `Activity.userId` (`activities(user_id:)` public per-user feed)
- `Tag.creatorId/adminIds/allowedUserIds` (`tag`/`tags`)
- `User._followersId/_followingId` (included in `PUBLIC_USER_SELECT`)

**2. Email-address exposure paths** (revalidated 2026-12-01 — note the role system now has three staff roles via `requireRole`).

| Path | Gate | Evidence |
|---|---|---|
| `getBotReportedUsers` | **moderator-or-admin** (was admin-only) | select includes `email` (`BOT_REPORTED_USER_SELECT`, `userResolver.ts:222-233,414-437`) |
| `userInviteRequests` | **inviteApprover-or-admin** | returns request emails (`userInviteResolver.ts:320,331-340`) |
| `getUserInvites` | own invites (admins: anyone's) | returns invite emails (`userInviteResolver.ts:347-395`) |
| `getRoster { buddy { email } }` | ❗ any authenticated member (their own roster) — **backend-only now: the frontend no longer calls it** | full Mongoose user docs, no select (`rosterResolver.ts:27-46`) — follow-up candidate |
| `verifyInviteSignupToken`, `verifyUserPasswordResetToken` | public, single-use token | token holder sees the invited/reset account's email/username |
| Public `user`/`searchUser` queries | public | ✅ sanitized — `PUBLIC_USER_SELECT` omits email |

Note on the nested Mongoose "fallback" field resolvers in `app/data/types/*.ts`: they are **dropped when the schema is built** (#842 — `domainTypeDefs` prints to SDL, discarding `resolve`), so chains like `post { votes { user { email } } }` resolve `null`, **not** a leak. The only live full-document path found is the `getRoster` root resolver above.

**3. Dead SDL operations (declared, no resolver → null)** (revalidated 2026-12-01). Still dead — exactly #841's six: `postMessageRoom`, `getUserReputation`, `searchContent`, `searchCreator`, `recalculateReputation`, `clearPresence`. The 2026-11-30 "additionally dead" list (`addVote`/`deleteVote`, `followUser`, `disableUser`/`enableUser`, `createTag`, `reportUser`, `getUserInvites`) is **fully resolved** on current `main` — all have resolvers now. (#834 additionally removed the Solid resolvers/SDL entirely.)

**4. Approve/Reject framing (reviewer-corrected 2026-12-01).** ~~`approvePost`/`rejectPost` lack `requireAdmin`~~ — **intended behavior, not a gap:** Approve/Reject are member-facing post-level voting actions (they move the post's score; passage votes do not). The code correctly enforces authenticated + actor-match (`assertActorMatches`). Residual nit: the SDL comments still say "admin only" (`mutation_definition.ts:9-13`) — stale text, minor doc fix.

**5. Staff/role system (new, 2026-12-01).** Three roles as **User flags** (`admin`, `isModerator`, `isInviteApprover`), enforced via `requireRole`/`hasRole` with admin passing every check (`requireRole.ts:11-46`); staff actions are append-only audited (`StaffAction`); staff identity (`isModerator`/`isInviteApprover`) is visible only to self and admins. Every former "admin-gated" claim in this document is now role-gated as noted per model.

**Password:** no GraphQL field exposes it anywhere; only the REST auth handlers read it. ✅ **(#845)** email and password changes via `updateUser` now require the current password, rate-limited 10/hour on wrong attempts (`userResolver.ts:153-183,816-828`).

---

## Policy Mapping Matrix

| Model | D1 Lifecycle | D2 Authorization | D3 Contributions | D4 Post/Chat | D5 DMs | D6 Social | D7 Moderation | D8 Fulfillment | D9 Identifiers |
|-------|--------------|------------------|------------------|--------------|--------|-----------|---------------|----------------|----------------|
| User | ❌ No deleted status (disable ✅ exists, moderation-only) | ❌ No workflow | N/A | N/A | N/A | N/A | N/A | ❌ No receipt | ❌ No reservation **implementation** (D9 policy decided) |
| TermsAcceptance | ❓ Retention? | N/A | N/A | N/A | N/A | N/A | ❓ Legal hold? | ❌ No verification | N/A |
| Post | ❌ No disassociation | ❌ No bulk delete | ❌ No "Deleted member" | ❌ No permalink | N/A | N/A | ❌ Evidence hold? | ❌ No verification | N/A |
| Comment | ❌ No disassociation | ❌ No bulk delete | ❌ No "Deleted member" | ❌ No tombstone | N/A | N/A | ❌ Evidence hold? | ❌ No verification | N/A |
| Quote | ❌ No disassociation | ❌ No bulk delete | ❌ No "Deleted member" | ❌ No source check | N/A | N/A | ❌ Evidence hold? | ❌ No verification | N/A |
| Vote | ❌ No disassociation | ✅ addVote/deleteVote exist (no bulk-by-user) | ❌ Attribution remains (public reads); withdrawal ✅ implemented | ✅ Withdrawal after post closure permitted | N/A | N/A | ❌ Evidence hold? | ❌ No verification | N/A |
| VoteLog | ❓ Retention? (⚠️ legacy, never written) | N/A | N/A | N/A | N/A | N/A | ❓ Financial? (claim is weak) | ❌ No verification | N/A |
| Reaction | ❌ No disassociation | ❌ No bulk delete | ❌ Attribution remains | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Message | ❌ No disassociation | ❌ No bulk delete | ❌ No "Deleted member" | ✅ Tombstone exists | ❌ No read-only | N/A | ❌ Evidence hold? | ❌ No verification | N/A |
| DirectMessage | ⚠️ Dead (not in runtime) | N/A | N/A | N/A | N/A (dead) | N/A | N/A | N/A | N/A |
| MessageRoom | ❌ No user removal | N/A | N/A | ❌ No read-only | ❌ No read-only | ❌ DM survives | N/A | ❌ No verification | N/A |
| Notification | ❌ No disassociation | N/A | ❌ Attribution remains | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Activity | ❌ No disassociation | N/A | ❌ Attribution remains | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Roster | ❌ No removal (⚠️ UI reads it) | N/A | N/A | N/A | N/A | ❌ No cleanup | N/A | ❌ No verification | N/A |
| BuddyRelationship | ❌ No removal | N/A | N/A | N/A | N/A | ❌ No cleanup | N/A | ❌ No verification | N/A |
| UserBlock | ❌ No removal | N/A | N/A | N/A | N/A | ❌ No cleanup | N/A | ❌ No verification | N/A |
| UserInvite | ❓ Retention? | N/A | N/A | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| UserReport | ✅ write path restored (`reportUser`); ❌ no hold | N/A | N/A | N/A | N/A | N/A | ❌ No screening/purge workflow | ❌ No verification | N/A |
| BotReport | ❌ No hold | N/A | N/A | N/A | N/A | N/A | ❌ No workflow | ❌ No verification | N/A |
| UserReputation | ❌ No removal | N/A | N/A | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Tag | ❌ No user removal | N/A | N/A | N/A | N/A | ❌ No cleanup | N/A | ❌ No verification | N/A |
| Presence | ❌ No removal | N/A | N/A | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Typing | ❌ No removal | N/A | N/A | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| StaffAction | ❓ Audit-log retention (new model) | N/A | N/A | N/A | N/A | N/A | ❓ Retention basis with D7 | ❌ No verification | N/A |
| Collection | ❌ No removal | N/A | ❌ Attribution remains | N/A | N/A | N/A | N/A | ❌ No verification | N/A |

**Legend:**
- ✅ Implemented
- ❌ Not implemented (gap)
- ❓ Requires legal/policy decision
- N/A Not applicable

### #576 Verification Checklist — Cross-Review (added 2026-11-30, AC3; revalidated 2026-12-01)

The #576 verification checklist is written for **synthetic-account testing**; per the Stage A split that execution belongs to **#821**. This inventory's role is to establish the **verified current-behavior baseline** each bullet is tested against. Cross-review of every bullet:

| #576 checklist bullet | Baseline established by | Current-behavior verdict (verified) | Synthetic test |
|---|---|---|---|
| **Authorization** (fresh auth, server-trusted target, 30-min single-use link, invalidation, cancellation, access revocation) | `02-authorization-security-assessment.md` (→ #818); User/TermsAcceptance sections here | No deletion flow exists; auth is stateless JWT, but **(revalidated 2026-12-01)** disabled accounts are now revoked immediately on HTTP and ≤60 s on subscriptions (#835) — a moderation-triggered revocation precedent exists; password-reset link remains the closest single-use-link precedent; email/password changes now require the current password (#845) | #821 |
| **Completion** (idempotent retries, verified completion, receipt after verification only) | `03-deletion-state-machine.md` (→ #819) | Nothing to verify — no workflow, no ledger, no receipt exists | #821 |
| **Public content** (disassociation, tombstones, chronological chat, quote survival, closed-post engagement rules) | Post/Comment/Quote/Message/MessageRoom sections here | No "Deleted member" attribution; no permalink placeholder; no read-only enforcement on any path; message tombstone exists; quotes survive as independent documents ✅ | #821 |
| **Votes** (no new votes on closed post, withdrawal reduces totals, aggregates preserved, attribution removed) | Vote section here (revalidated 2026-12-01) | ✅ casting and withdrawal implemented (`voteResolver.ts`; withdrawal reduces totals transactionally and is permitted after post closure, D4-aligned); ❌ account-level attribution severance absent — votes remain publicly attributable to the account | #821 |
| **DMs** (no unsend/hide; read-only history with "Deleted member"; subscriptions gated; late reporting possible) | Message/MessageRoom sections here | No unsend/delete/hide for DMs ✅ matches D5 default; no read-only or "Deleted member" mechanism; **(revalidated 2026-12-01)** subscriptions are now gated (room membership asserted; disabled accounts refused and killed ≤60 s) — the remaining gap is the missing D1 deleted-account state | #821 |
| **Social graph** (edges and pending requests removed; counts/notifications corrected; no inheritance) | BuddyRelationship/UserBlock/Roster/User-array sections here | No cleanup path exists; denormalized `User` arrays complicate removal; **(revalidated 2026-12-01)** the frontend no longer reads legacy rosters, so the Roster exposure is backend-only | #821 |
| **Moderation** (incident-only hold, 14-elapsed-day preliminary screening from trusted server UTC `authorizedAt`, 30-elapsed-day qualified-evidence max inclusive, late reports, restore non-reset, quarantine blocked) | UserReport/BotReport sections here; **2026-12-16 D7 amendment** recorded in #576 and `founder-decision-requests.md` (O6 resolved at policy level) | **(revalidated 2026-12-01)** `reportUser` has a resolver again — the write path exists; still no hold, screening, purge, or evidence-retention infrastructure (the D7 workflow itself is the gap); quarantine remains blocked/not implemented | #821 |
| **Identifiers** (handles reserved, email reuse = new identity, inert old links) | User section here; D9 policy **already established** (reviewer-confirmed) | No username reservation **implementation**: `usernames.ts` checks only current owners — a renamed or deleted account's former username is reusable immediately; old profile URLs resolve to live profiles | #821 |
| **Infrastructure and exceptions** (search, caches, logs, processors, indexes, backups, restoration, legal holds inventoried; behavior validated **or explicitly marked unverified**) | "Infrastructure and Derived Stores" + "Verified External Processors" sections here | Search/caches/indexes **verified absent** (closed); logs verified winston-only; SendGrid verified sole processor; **backups and provider log retention explicitly marked unverified** (founder/infra questionnaire); restore-replay blocked on the same answers | #821 (where applicable) |
| **Rights and disclosures** (no blanket anonymization/GDPR claims; only verified outcomes public) | → #820 (retention/GDPR) and #822 (privacy notice) | Not this deliverable's scope; this inventory supplies the per-model retention-basis inputs both require | #820/#822 |

**AC3 verdict:** every checklist bullet is either mapped to a verified current-behavior baseline above or explicitly routed to its owning sub-issue. No bullet claims implementation; the two unverified items (backup schedule/retention, SendGrid log retention) are explicitly marked as such, per the checklist's own "validated or explicitly marked unverified" standard.

---

## Gaps and Unknowns

### Critical Gaps (Blocking Stage B)

1. **Account deletion workflow (D2):**
   - Fresh authentication check
   - Consequence disclosure
   - Email verification link (30-min TTL, single-use)
   - Session revocation
   - Deletion receipt email

2. **"Deleted member" disassociation (D3, D4, D5):**
   - User attribution replacement in Post, Comment, Quote, Vote, Message
   - Aggregate vote preservation
   - Voter-to-account link severance

3. **Read-only enforcement (D4, D5):**
   - Post-chat read-only after post deletion
   - DM room read-only after account deletion
   - Subscription/query gating

4. **Social graph cleanup (D6):**
   - Remove all Buddy/Follow/Block relationships
   - Cancel pending requests
   - Update counts and indexes

5. **Moderation evidence workflow (D7, 2026-12-16 amendment):**
   - Preliminary incident-specific screening hold max **14 elapsed days (14 × 24h)** from valid deletion authorization (trusted server UTC `authorizedAt`)
   - Qualified evidence retention max **30 elapsed days (30 × 24h)** from the same authorization, inclusive of screening; earlier when purpose ends
   - Automatic purge mandatory; clocks never reset on retries, delayed completion, partial failures, late reports, moderator reopening or restore
   - Evidence isolation and audit trail; ordinary deletion runs in parallel with no account-wide hold
   - Author-deleted public-text quarantine **DO NOT IMPLEMENT** — blocked pending legal, engineering, disclosure and separate production approval

6. **Username reservation and verified email reuse (D9):**
   - Reserve old usernames (smallest justifiable identifier)
   - Allow freshly verified email reuse with new internal ID
   - Prevent profile URL rebinding

### Legal/Policy Unknowns

1. **TermsAcceptance retention:**
   - Is this a contractual obligation record or personal data?
   - What is the lawful basis for retention?

2. **VoteLog retention:**
   - Is this a financial record (tokens spent)?
   - What is the lawful basis for retention?

3. **GDPR Article 9 implications:**
   - Civic posts/votes may disclose special-category opinions
   - What is the lawful basis for processing?

4. **Backup retention:**
   - What are the current backup schedules?
   - What is the justified retention period?

5. **"Deleted member" anonymization:**
   - Is disassociation sufficient for GDPR anonymization?
   - What about third-party copies and text content?

### Technical Unknowns

1. **Legacy model usage — ANSWERED (verified 2026-11-24):**
   - `DirectMessage`: dead — no model/resolver/exposure/frontend usage
   - `Roster`: read-only legacy — exposed and read by 4 frontend components; zero runtime writes; idempotent backfill exists
   - `UserReport`: write path restored (`reportUser` resolver; revalidated 2026-12-01) — D7 screening/qualification/purge workflow still must be implemented; quarantine blocked/not implemented
   - `VoteLog` / `UserReputation` / `Tag` / `Collection`: never written by the current backend (legacy data)
   - Remaining: whether legacy documents exist in the production collections (founder/infra to confirm)

2. **Json field shapes:**
   - What is the current shape of `Post.votedBy`?
   - Is legacy shape still written?

3. **Denormalized arrays:**
   - How to handle `User.followingIds/followerIds/blockedUserIds`?
   - How to handle `MessageRoom.userIds`?
   - How to handle `Message.readBy/readByDetailed/deliveredTo`?

4. **Subscription gating:**
   - How to prevent sending messages to deleted account?
   - How to prevent notifications to/from deleted account?

5. **Search and indexes — ANSWERED (verified 2026-11-30, #817):**
   - ~~How to handle search indexes after account deletion?~~ **No search index or cache store exists in the runtime** (verified absent; see "Infrastructure and Derived Stores — Verified Findings"). Nothing to purge or reindex.
   - ~~How to handle cached names and profile data?~~ **No persistent client cache** (Apollo `InMemoryCache` only, no cache-persist/service worker). Cached names re-fetch after reload. Denormalized *database* copies (`Message.userName`, `User` arrays) persist until updated — covered in their model sections. Logs: winston-only local files; no per-user operation logging in practice; recipient emails appear in `combined.log` at debug level (see verified findings).

---

## Dependencies and Cross-References

### Models with Circular Dependencies

- **User ↔ User:** followingIds, followerIds, blockedUserIds (denormalized)
- **MessageRoom ↔ User:** userIds array (participants)
- **Message ↔ Message:** readBy, deliveredTo arrays (read receipts)

### Models with Hard Foreign Keys (Prisma Relations)

All models with `userId` FK have Prisma relations that will fail if User is hard-deleted:
- Post, Comment, Quote, Vote, VoteLog, Reaction
- Message, DirectMessage, Notification, Activity
- Roster, BuddyRelationship, UserBlock, UserInvite
- UserReport, BotReport, UserReputation
- Tag, Presence, Typing, Collection

### Models with Soft References (Json/Arrays)

These models contain user IDs but no Prisma relations:
- Post.votedBy (Json)
- Post.approvedBy/rejectedBy/reportedBy/bookmarkedBy (String[])
- MessageRoom.userIds (String[])
- Message.readBy/readByDetailed/deliveredTo (String[]/composite)
- User.followingIds/followerIds/blockedUserIds (String[])
- Tag.adminIds/allowedUserIds (String[])
- Post.bookmarkedBy/approvedBy/rejectedBy/reportedBy (String[] — see Post model section, verified 2026-11-30)

---

## Infrastructure and Derived Stores — Verified Findings

Added 2026-11-30 (issue #817 scope: "caches/indexes/logs/backups"). Method: repo-wide grep of `quotevote-backend/` and `quotevote-frontend/` for cache, search-index, log-transport, and backup infrastructure; every finding below is **verified absent/present in code**, replacing the former open questions in "Technical Unknowns" item 5.

### Search indexes — ✅ verified absent

No search-index infrastructure exists in the runtime: no Elasticsearch, Meilisearch, Solr, Algolia, or Mongo text-search integration is imported or configured anywhere in `quotevote-backend/app/`. The only matches for "Redis/search/cache" are an **env stub** (`app/types/environment.ts:39-41`, `REDIS_URL/HOST/PORT` — read by nothing) and a code comment in `app/data/resolvers/solidResolvers.ts:77` ("in production, use Redis or similar" — the Solid OIDC state store is in-memory). **Policy outcome:** there is no search index to purge or reindex after account deletion; D4's "notification previews, search/indexes" concern is **not applicable to the current stack** — re-verify before Stage B if a search feature lands.

### Cache stores — ✅ verified absent (server); in-memory only (client)

- **Server:** no server-side cache layer exists (no Redis client, no in-memory LRU, no CDN cache configuration in-repo).
- **Client:** Apollo Client uses an `InMemoryCache` only (`quotevote-frontend/src/lib/apollo/apollo-client.ts:354`); **no** `apollo3-cache-persist`, no service worker/workbox (repo-wide grep of `package.json` and `src/lib/apollo/`). Cached profile/DM names live only until page reload, then re-fetched from the server. Access/refresh tokens are held in `localStorage` (auth link, `apollo-client.ts:53-60`) — **credential remnants on the deleted member's own device**, covered by the D8 receipt wording rather than a server operation.
- **Derived view-layer caches (`Message.userName`, `User` denormalized arrays):** these are *database* denormalizations, not cache stores — they persist until explicitly updated and are covered in their model sections.

### Logs — ✅ verified winston-only; two concrete PII findings

- **Morgan is NOT wired.** The umbrella docs (and this repo's CLAUDE.md) describe "Winston + Morgan", but `morgan` is **neither in `package.json` nor referenced anywhere in `app/`** — HTTP requests are not logged. The Morgan `stream` export (`app/data/utils/logger.ts:84-89`) is dead code.
- **Winston writes two local files** — `error.log` and `combined.log` (`logger.ts:53-58`) — with **no rotation, retention, or shipper configured in-repo**. Log retention on the host is an ops unknown (see the infra questionnaire).
- **No GraphQL operation logging in practice:** the structured helpers (`logGraphQLOperation`, `logGraphQLError`, `logGraphQLContext`, `logger.ts:112-178`) are **defined but never called** anywhere in `app/` — so user IDs, GraphQL variables, and IPs are not routinely written to logs.
- ❗ **Verified PII-in-log finding:** `sendGridEmail` debug-logs the **recipient's email address** (`send-grid-mail.ts:170-175`, `to`/`from`/`subject` at debug level). Invite and password-reset flows therefore place member email addresses into `combined.log`.
- Resolver-level `logger.warn/error` calls carry error metadata only (spot-checked `activityResolver.ts:28`, `commentResolver.ts:79`, `userInviteResolver.ts:87-89`); none were found to log message text or user IDs.
- **Policy outcome:** deletion does not require a log-purge operation for attribution (no per-user operation logs exist), **but** local log files may contain member email addresses (finding above) — record in the D8 receipt/retention analysis; host log retention is an ops question.

### MongoDB indexes — ✅ verified derived-only (revalidated 2026-12-01)

All user-referencing indexes are ordinary secondary indexes on the application collections (e.g. `@@index([userId])` on Activity, Message, MessageRoom participant/`lastActivity`, Notification `userId`/`userIdBy`, `@@index([userId, created])`; plus the new `terms_acceptances (userId)` and `staff_actions (createdAt)` from `prismaOnlyIndexes.ts:13-40`). New index-management utilities (`modelIndexes.ts`, `uniqueIndexes.ts`, `prismaOnlyIndexes.ts`, `dataCheck.ts`) create/verify **ordinary field indexes and schema-declared unique keys only** — no user-derived or content-derived structures. They are **derived structures that follow document updates automatically** — there is no separate index store to clean after account deletion. Denormalized-array index entries (`userIds`) update with the documents. Note for Stage B: unique keys like `terms_acceptances (userId, termsVersion)` can reject *re-created* records if old rows referencing a removed user id are left behind — the cleanup operation must delete, not orphan, such rows.

### Backups — ✅ verified absent in-repo (questionnaire stands)

No backup mechanism exists in the repository (verified 2026-11-24; scripts/cron/`mongodump`/CI all absent). The externally hosted database is the backup surface — the founder/infra questionnaire at the end of this document remains the open item, now narrowed to: snapshot schedule/retention, restore testing, deletion-replay policy, **and SendGrid delivery-log retention** (processor section below).

---

## Verified External Processors

Added 2026-11-30 (#817 scope: "verified processors"; per #576, inspect processors **only where actual use/configuration is verified**). Exactly one external data processor is wired into the runtime.

### SendGrid (`@sendgrid/mail`) — ✅ verified in active use

- **What it is:** transactional email processor; API key from environment, dynamic templates (`app/data/utils/send-grid-mail.ts:8-19`, `121-235`).
- **Verified call sites (all three):**
  1. **User invites / access approvals** — invite emails and approval/decline notices (`app/data/resolvers/userInviteResolver.ts:393,460,490`)
  2. **Investor contact** — contact-form forwarding (`userInviteResolver.ts:267`)
  3. **Password reset** — reset link to the verified account email (`app/data/resolvers/userResolver.ts:519-525`)
- **Personal data transmitted:** the **recipient email address**; for password reset, a **single-use 1-hour JWT containing the user ID** plus the **username** in the reset URL (`userResolver.ts:512-518`). Nothing else about the account is sent — no profile data, no content.
- **D2 relevance (proposed, not implemented):** the password-reset flow (fresh single-use JWT + password-fingerprint binding + rate limit 3/hour/email, verified in Deliverable 2) is the **existing precedent for the D2 30-minute deletion-confirmation link** — same transport, same template mechanism.
- **Visibility:** the processor sees email addresses and delivery metadata only.
- **Dependencies:** D2 (confirmation link + completion receipt must go through this same path); D8 (receipt email after verified completion).
- **Retention basis:** **unknown — provider-side.** SendGrid retains delivery/activity logs (opens, bounces, recipient addresses) for a provider-defined period not controlled by this codebase. **Flagged to the founder/infra questionnaire:** confirm account tier and log-retention setting; state the limitation in the D8 receipt. No other processors are verified (Stripe surface retired per `chore/554-retire-stripe-surface`; Solid Pods are member-controlled storage, not a Quote.Vote processor).

---

## Next Steps

### Immediate (This Document)

1. ✅ Inventory all models with user references
2. ✅ Document current deletion behavior
3. ✅ Map to D1–D9 policy requirements
4. ✅ Identify gaps and unknowns
5. ✅ (2026-11-30, #817) Record per-model owner / identifier / provenance / visibility / retention basis
6. ✅ (2026-11-30, #817) Close cache/search/log/processor questions as verified findings; correct the Vote and Roster classifications
7. ✅ (2026-12-01, #817 review) Merge current `main`, revalidate every affected finding, add the StaffAction model, and apply the reviewer's corrections (Approve/Reject intent, D9 already decided)

### Focused implementation follow-ups identified (revalidated 2026-12-01, per #817 AC2)

Not filed yet — to be raised as separate issues after Stage A review, except where noted. Verified, current-behavior findings (not deletion proposals):

1. ~~Voting is non-functional~~ **RESOLVED on current `main`** (`voteResolver.ts`) — withdrawn from the candidates list after the 2026-12-01 revalidation
2. **`getRoster` exposes buddies' emails** to any authenticated member querying it directly (`rosterResolver.ts:27-46`) — now **backend-only** (the frontend uses `GET_BUDDY_LIST` with a sanitized select); retire or sanitize the legacy read paths per the O4 decision
3. **Public read-state exposure:** everyone's `readBy`/`readByDetailed` receipts in public post-chat history (`roomAccess.ts`, `Message.ts` read-receipt fields)
4. **Presence reads are unscoped:** any authenticated member can read/subscribe to any other's presence (block/invisible rules soften but do not gate it; `heartbeatResolver.ts:70-102`)
5. **Recipient email addresses written to local log files** at debug level (`send-grid-mail.ts:189-194`, reverified 2026-12-01) — pair with a rotation policy
6. **Deleted-member IDs linger in public interaction arrays** (`bookmarkedBy`, `approvedBy`, `rejectedBy`, `votedBy`) — the deletion-workflow cleanup operation itself (Stage B), plus the `dayPoints` no-decrement rule (proposed, founder/PO confirm)
7. **Stale SDL comments:** `approvePost`/`rejectPost` still documented "admin only" though they are intended member-facing voting actions (`mutation_definition.ts:9-13`) — minor doc fix
8. **StaffAction retention basis** — the new append-only staff audit log references members by design; needs a founder decision (with D7) on post-deletion disassociation vs. scheduled purge

~~`approvePost`/`rejectPost` lack `requireAdmin`~~ — **withdrawn** (reviewer-confirmed intended member-facing behavior).

Already filed and overlapping (not duplicated here): #837 (Tag privacy UI-only), #839 (moderator post removal), #841 (six dead operations), #842 (dropped field resolvers).

### Stage A Deliverables (Next)

1. **Authorization/security assessment** — Document auth patterns, identify missing checks
2. **Conditional deletion state machine/runbook** — Design workflow, mark implemented/proposed
3. **Retention and GDPR analysis** — Analyze backup/processor obligations
4. **Synthetic-data fixtures and QA plan** — Design test scenarios for D1–D9
5. **Privacy Notice readiness assessment** — Identify demonstrable vs. requiring implementation

### Questions Already Answered by Essay/Founder

1. ~~Is "Deleted member" disassociation sufficient for GDPR anonymization?~~ **Answered:** No — "'Deleted member' is disassociation, not a guarantee of GDPR anonymization." Text content remains identifying.
2. ~~D7 timing/timezone calculation~~ **Superseded by the 2026-12-16 D7 amendment:** D7 now uses elapsed 24-hour periods — max **14 elapsed days** preliminary screening and max **30 elapsed days** qualified evidence from trusted server UTC valid deletion authorization (`authorizedAt`); no timezone or holiday-calendar arithmetic applies, and clocks never reset on retries, delayed completion, partial failures, late reports, moderator reopening or restore. Quarantine is conditionally approved only and blocked/not implemented.
3. ~~What are the GDPR Article 9 implications?~~ **Answered:** Flagged — "Posts and votes may disclose Article 9 special-category opinions, requiring particular analysis." The 30-day policy does not establish GDPR compliance.

### Questions for Founder/Legal (refined 2026-11-24)

1. **TermsAcceptance retention** — retention analysis added (see model section). Is Art. 6(1)(c) contractual retention confirmed, and if so, is a disassociated form acceptable?
2. **VoteLog retention** — verified legacy-only with a weak financial claim (see model section). Delete with account, or retain disassociated?
3. **Backup schedules and retention periods** — verified NOT in the repo; infra questionnaire below.
4. ~~How should legacy models (DirectMessage, Roster) be handled?~~ **Answered by verification** — DirectMessage dead; Roster read-only legacy with UI reads. Remaining founder decision: run backfill as a deletion-workflow prerequisite vs. retire after UI weaning; confirm legacy production data.
5. **UserReputation/`conductScore`** — delete stored rows and retire the on-the-fly calculation, or keep? (see model section)

### Backup questionnaire for founder/infra (added 2026-11-24)

Verified: **no backup mechanism exists in the repository** — no scripts, no cron, no `mongodump`, no CI workflow; the database is externally hosted (replica set required for Prisma transactions, `scripts/check-replica-set.ts`). To complete Deliverable 4, the infra operator must confirm:

1. Provider and backup type (provider-automatic snapshots, PITR, external dumps?)
2. Snapshot schedule and retention period
3. Whether restores are tested, and where the restore runbook lives
4. Policy for replaying a deletion against restored backups (the issue requires: "verify restored-backup deletion replay before restored data becomes available to ordinary application use")
5. Log/processor retention — SendGrid delivery/activity logs (verified sole processor; search/cache stores verified absent 2026-11-30, so no longer asked)

---

## Appendix: File References

**Schema files:**
- `quotevote-backend/prisma/schema/user.prisma`
- `quotevote-backend/prisma/schema/post.prisma`
- `quotevote-backend/prisma/schema/messaging.prisma`
- `quotevote-backend/prisma/schema/social.prisma`
- `quotevote-backend/prisma/schema/realtime.prisma`
- `quotevote-backend/prisma/schema/activity.prisma`
- `quotevote-backend/prisma/schema/content.prisma`
- `quotevote-backend/prisma/schema/tag.prisma`
- `quotevote-backend/prisma/schema/enums.prisma`

**Resolver files:**
- `quotevote-backend/app/data/resolvers/userResolver.ts`
- `quotevote-backend/app/data/resolvers/postsResolver.ts`
- `quotevote-backend/app/data/resolvers/commentResolver.ts`
- `quotevote-backend/app/data/resolvers/quoteResolver.ts`
- `quotevote-backend/app/data/resolvers/chatResolver.ts`
- `quotevote-backend/app/data/resolvers/buddyResolver.ts`
- `quotevote-backend/app/data/resolvers/userBlockResolver.ts`
- `quotevote-backend/app/data/resolvers/notificationResolver.ts`

**Constants:**
- `DELETED_MESSAGE_TEXT = 'Message deleted by its author'` (in `utils/messageWrites.ts`)

---

## Appendix: Verification Log (2026-11-24)

Runtime verification performed per PO review. Method: repo-wide grep + resolver/schema/type-definition reads; every reclassification cites file:line. Schema reads alone are labeled 📋; runtime-confirmed behavior is labeled ✅/⚠️.

**Answered:**
1. **Model count** — 24 of 27 user-referencing (executive summary previously said 22)
2. **`DirectMessage`** — dead: no Mongoose model, no GraphQL exposure, no resolver, no frontend usage; schema + CRUD-test scripts only
3. **`Roster`** — read-only legacy: 4 frontend components read `GET_ROSTER`; zero runtime writes; idempotent backfill (`scripts/roster-backfill.ts`) writes BuddyRelationship/UserBlock only; frontend buddy writes are a known broken contract (#582, `frontendContract.ts:30-36`)
4. **`UserReputation`** — never written by the current backend; legacy rows read raw (`reputation.ts:340-361`) or computed on the fly (unsaved); `conductScore` exposed on profiles (`userResolver.ts:954-961`); `getUserReputation` declared without resolver (`query_definition.ts:55`)
5. **`VoteLog`** — never written by the current backend; no GraphQL exposure; no frontend usage (frontend "matches" were `QuoteVoteLogo.png` substrings)
6. **`UserReport`** — `reportUser` declared without resolver (`mutation_definition.ts:127`); only `reportBot` (`userResolver.ts:862-922`) and `reportPost` (`postsResolver.ts:655`) write report data
7. **`Tag`, `Collection`, `Domain`, `Creator`, `Content`** — no executable write paths (#500 data-access audit note, `tagResolver.ts:3-9`)
8. **Backups** — none in-repo; founder/infra questionnaire issued (see above)
9. **`accountStatus`** — read at login/refresh/invite flows; **not checked in GraphQL context** (≤15-min residual access window); no write path sets `disabled`
10. **TermsAcceptance** — written atomically at signup/invite completion with server-derived values (`authentication.ts:236-242`, `userInviteResolver.ts:598-604`)

**Runtime-active writes confirmed for:** Post, Comment, Quote, Reaction, Message, MessageRoom (`messageWrites.ts:93`), Notification (`notifications.ts:132`), Activity (`activities.ts:58`), BuddyRelationship (`buddyResolver.ts:154-209`), UserBlock (`userBlockResolver.ts:42-44`), UserInvite (`userInviteResolver.ts:227`), BotReport (`userResolver.ts:922`), Presence (`heartbeatResolver.ts:131,150,203`), Typing (`typingResolver.ts:93`), TermsAcceptance (nested). *(Vote removed from this list 2026-11-30 — see the Vote section correction.)*

---

## Appendix: Verification Log (2026-11-30 — issue #817)

Method: per-model GraphQL visibility mapping (SDL + resolver + auth-gate reads, cross-checked against the schema build path `schema.ts:25-57` and `PUBLIC_QUERIES`), plus repo-wide greps for cache/search/log/processor infrastructure. All entries cite file:line in the sections above.

**Corrected:**
1. **Vote reclassification** — `addVote`/`deleteVote` declared with no resolvers; no vote write path exists anywhere (this corrects this document's earlier "deleteVote exists" claim); frontend still calls both — broken contract; runtime-active count 17 → **16**, legacy count 7 → **8**
2. **Roster nested reads** — `User.rosters`/`Tag.rosters` field resolvers are dropped at schema build (#842) and resolve `null`; they are broken fields, not public leaks (corrects the 2026-11-24 phrasing "GraphQL-exposed … field resolvers")

**Newly verified:**
3. **`getRoster` email exposure** — full Mongoose buddy docs returned to the roster owner (`rosterResolver.ts:27,46`) — follow-up candidate
4. **`approvePost`/`rejectPost` enforcement mismatch** — SDL says "admin only", code enforces only authenticated + actor-match (`postsResolver.ts:450,491`) — follow-up candidate
5. **Raw user-ID arrays publicly readable** — full list in "GraphQL Visibility — Cross-Cutting Findings"; includes everyone's `readBy` receipts in public post-chat history
6. **Presence reads** — any authenticated member can read/subscribe to any other member's presence (no buddy check)
7. **Infrastructure closures** — no search index, no cache store, no Morgan; winston-only local `error.log`/`combined.log` with no rotation; GraphQL logging helpers defined but never called; `sendGridEmail` debug-logs recipient email addresses
8. **SendGrid is the sole verified external processor** (invites, investor contact, password reset); provider-side log retention unknown → infra questionnaire
9. **`updatePostBookmark`** — runtime-written, publicly exposed member-interaction array feeding `dayPoints`/trending (`postsResolver.ts:515-565`)

---

## Appendix: Verification Log (2026-12-01 — #817 review revalidation)

Method: the #817 review flagged this branch's baseline as ~260 commits behind `main`; the branch was merged with `main` at `dc1fe1f` (including #834, #835, #836, #845, #846) and every affected finding was re-verified against the post-merge tree, including a full per-item sweep (resolver maps, auth gates, subscriptions, new utilities). Reviewer corrections (Approve/Reject intent; D9 already decided) applied.

**Corrected against the post-merge tree:**
1. **Voting is implemented** (`voteResolver.ts`, passage voting #542; rate-limited, transactional; `deleteVote` owner-or-admin soft-delete with total decrement and no post-deleted check, permitting post-closure withdrawal per D4) — the 2026-11-30 items 1/4 above were true only of the stale pre-merge baseline; the "broken frontend contract" finding is withdrawn
2. **Disabled-account enforcement closed (#835)** — HTTP: disabled ⇒ treated as signed out (`context.ts:124-126`); subscriptions: refused at subscribe, live sockets killed ≤60 s (`subscriptions.ts:96-126`, `wsSession.ts`); `disableUser`/`enableUser` exist, moderator-gated, admin/staff protections, `StaffAction` audit rows — the 2026-11-24 "≤15-min residual access" and "no disabled write path" findings are resolved
3. **`Post.reportedBy` staff-gated (#846)** — `visibleReporters` (`postsResolver.ts:220-228`); the raw-arrays finding now covers `approvedBy/rejectedBy/votedBy/bookmarkedBy` only
4. **Approve/Reject** — confirmed **intended member-facing post-level voting actions** (reviewer note); remaining nit is the stale SDL comment (`mutation_definition.ts:9-13`)
5. **`followUser`, `reportUser`, `createTag`, `getUserInvites` now have resolvers** — UserReport and Tag restored to runtime-active; dead-SDL set is now exactly #841's six
6. **Roster** — frontend weaned onto `GET_BUDDY_LIST` (sanitized select); `rosterMigration.ts` is script-only; the `getRoster` full-document email exposure remains a backend-only finding; O4 decision narrowed to retire/sanitize
7. **D9** — policy already established in #576 (reviewer note); verified: `usernames.ts` implements normalization + case-insensitive uniqueness with **no reservation of former usernames** — an implementation gap, not an open policy question

**Newly verified on the post-merge tree:**
8. **Staff/role system** — `admin`/`isModerator`/`isInviteApprover` User flags, `requireRole`/`hasRole` (`requireRole.ts:11-46`), `StaffAction` append-only audit model (new, inventoried), staff identity visible only to self/admins; all former "admin-gated" claims updated per model
9. **TermsAcceptance** — reacceptance flow (`acceptTerms`/`termsStatus`, `termsResolver.ts:51-98`) with usage gating while a material reacceptance is in force; own-status GraphQL surface added
10. **Member invites** — any active member may invite (rate-limited, capped); email exposure via `userInviteRequests` now `inviteApprover`-or-admin-gated
11. **#845** — email/password changes require the current password (rate-limited); reset-link path unchanged
12. **Subscriptions** — fully gated (room membership asserted; disabled refused/killed; terms gate) — the "ungated subscriptions" premise of the D5 gap list no longer holds; the gap is now only the missing D1 deleted-account state
13. **Counts** — 25 user-referencing models of 28 total (StaffAction added); 20 runtime-active / 5 legacy
