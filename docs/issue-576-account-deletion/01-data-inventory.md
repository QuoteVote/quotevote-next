# Stage A — Evidence-Linked Data Inventory

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576) — Stage A workstream deliverable 1
**Sub-issue:** [#817 Audit Account Data Inventory and Existing Deletion Behavior](https://github.com/QuoteVote/quotevote-next/issues/817) (Stage A split, November 2026)
**Branch:** `issue-817-account-data-inventory` (forked from `issue-576-account-deletion-audit`)
**Date:** 2026-11-05 (revised 2026-11-24 — PO review corrections and runtime verification; revised 2026-11-30 — #817 per-model fields, infrastructure findings, processor inventory; revalidated 2026-12-01 against current `main`; **revalidated 2026-12-29 against `main` `620de10a`** — see the revalidation notes below)
**Status:** In Progress — Stage A (no production mutation)

**Revalidation note (2026-12-01):** the #817 review found this branch's baseline was ~260 commits behind `main`; the branch was merged with `main` (`dc1fe1f`, including #834 security remediation, #835 disabled-account enforcement, #836 Terms reacceptance, #845 email/password authorization, #846 reporter-visibility gating) and **every affected finding was re-verified against the updated tree**. Corrected items: **voting is implemented** (`voteResolver.ts`) — the 2026-11-30 "no vote write path" conclusion was true of the old baseline only; **`accountStatus: 'disabled'` is now enforced** on HTTP and subscriptions, with `disableUser`/`enableUser` staff paths; **TermsAcceptance gained a reacceptance flow and GraphQL surface**; **`Post.reportedBy` is now staff-gated**; **`followUser`, `reportUser`, `createTag`, `getUserInvites` now have resolvers**; a **new `StaffAction` model** exists; **Approve/Reject are confirmed as intended member-facing post-level voting actions** (reviewer note on #817); and **D9 already establishes username reservation and email-reuse policy** — remaining gaps are implementation, not policy. All revalidation evidence cites the post-merge tree.

**Revalidation note (2026-12-29, `main` `620de10a`):** the #984 review found that the 2026-12-01 pass had left several early-December findings written as live. They were fixed **before** the `a1b917e7` baseline this PR names, so the write-ups were stale, not the baseline new. Corrected in this pass, each re-verified against `main` `620de10a`: **`getRoster` no longer exists** (#900 closed #851 — the query is gone from the SDL, `User.rosters`/`Tag.rosters` are gone too, and `rosterResolver.ts` is deleted); **bookmarks are viewer-only** (`visibleBookmarks`, `postsResolver.ts:298-306`, #872 closed #855); **post-chat read receipts are private and no longer recorded** (`withoutReads`, `commentsQuotes.ts:163-169`, #876 closed #852; one position per reader per discussion, `postChatReads.ts:1-8`, #949 closed #943); **recipient addresses are redacted in the mail helper's logs** (`send-grid-mail.ts:91-125`, #858 closed #854). Newly recorded on `main` since the last pass: **`PolicyNoticeSend`** (#977) as a 26th user-referencing collection; **the live manual closure path** (Privacy Notice + `disableUser`, #978); **`addVote`'s Activity row and author notification**; **the scheduled encrypted backup job and restore command** (#870, #902, #919); **the `users:erase-reputation` operator script** (#944); **#991** hiding activities that point at deleted content. Also corrected without a review comment, because they were already wrong at the stated baseline: the six resolver-less SDL operations were **removed** by #841/#866 (2026-12-04), the domain-type field resolvers were **put back** by #842 (`fieldResolvers.ts`, 2026-12-04), direct `/auth/register` **always refuses**, and `TERMS_REACCEPTANCE` is **no longer `null`**. All five of #851–#855 are **closed**. The dated verification logs at the end of this document are kept for auditability and are superseded by the 2026-12-29 log.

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

**Counts (verified 2026-11-24; revalidated 2026-12-01; re-verified 2026-12-29 against `main` `620de10a`):** **29 models total; 26 reference users** (`PolicyNoticeSend` added by #977; `StaffAction` by #835-era changes; previously 25 of 28, and 24 of 27 before that). 3 models have no user references and are out of scope: `Content`, `Creator`, `Domain` (verified unused by executable paths — see the #500 data-access audit note at `quotevote-backend/app/data/resolvers/tagResolver.ts:4-13`; the two search operations that were their only readers were removed by #841/#866).

**Evidence labels used throughout this document:**
- ✅ **Verified** — behavior confirmed in runtime code (file:line cited)
- 📋 **Schema-only** — derived from the Prisma schema; no runtime code path examined
- ⚠️ **Legacy** — model exists but is **never written** by the current backend (read paths may exist)

### Runtime classification of the 26 user-referencing models (revalidated 2026-12-29)

| Status | Models |
|--------|--------|
| ✅ Runtime-active (21) | User, TermsAcceptance, Post, Comment, Quote, Vote, Reaction, Message, MessageRoom, Notification, Activity, BuddyRelationship, UserBlock, UserInvite, UserReport, BotReport, Presence, Typing, **Tag**, **StaffAction**, **PolicyNoticeSend** |
| ⚠️ Legacy — no runtime write path (5) | VoteLog, DirectMessage, Roster, UserReputation, Collection |

Revalidation history: the 2026-11-30 pass classified **Vote as legacy** ("no vote write path") — that was **true of the stale baseline** the branch then carried; `main` contains a full `voteResolver.ts` (passage voting, #542) and Vote is runtime-active. **UserReport** (`reportUser` now has a resolver, `userResolver.ts:1198-1286`) and **Tag** (`createTag` now has a resolver, `tagResolver.ts:187`) were likewise restored to runtime-active. `StaffAction` is an append-only staff-action model (#616, `prisma/schema/user.prisma:97-110`). **`PolicyNoticeSend`** is runtime-active as of #977: the one-time Terms/Privacy notice writes one row per member before each email (`policyNotice.ts:189-223`). Still legacy: VoteLog, DirectMessage, Roster (script-only migration, no runtime writes), UserReputation (stored rows never written by the backend; on-the-fly calculation unchanged; `recalculateReputation` has no resolver and its SDL declaration was removed by #841), Collection.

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
| UserInvite | userinvites | invitedById (FK, mapped from `invitedBy`), **acceptedById (FK, mapped from `acceptedBy`)** | Optional, optional |
| UserReport | userreports | reporterId, reportedUserId (FKs) | Required |
| BotReport | botreports | reporterId, userId (FKs) | Required |
| UserReputation | userreputations | userId (FK, unique) | Required |
| Tag | groups | creatorId (FK), adminIds[], allowedUserIds[] | Required, arrays |
| Presence | presences | userId (FK, unique) | Required |
| Typing | typings | userId (FK) | Required |
| Collection | collections | userId (FK) | Required |
| StaffAction | staff_actions | actorId (plain id), targetId (plain id, optional) | Required, optional — no Prisma `@relation` (`user.prisma:98-103`) |
| PolicyNoticeSend | policy_notice_sends | userId (plain id) | Required — no Prisma `@relation` (`user.prisma:114-125`) |

### Embedded User References

- **Post.votedBy**: Json/legacy user references — ✅ **runtime-written again** via `voteResolver` totals maintenance (`updatePostCounts`, `voteResolver.ts:195-260`; one `{ type, userId }` entry per member with a live vote); **still publicly readable** — the `Post.votedBy` field resolver returns the raw ids via `normalizeVotedBy` (`app/data/types/Post.ts:61-64`, `postPrismaMapper.ts:116-127,155`)
- **Post.bookmarkedBy**: String[] array — ✅ **runtime-written** by `updatePostBookmark` (server-trusted via `assertActorMatches`, `postsResolver.ts:704-755`). **No longer publicly exposed:** the `Post.bookmarkedBy` field resolver returns only whether the viewer bookmarked the post themselves (`visibleBookmarks`, `postsResolver.ts:298-306`, #872 closed #855). The stored array still holds every bookmarker's id, and no cleanup step strips a deleted member from it.
- **Post.approvedBy/rejectedBy**: String[] arrays — ✅ runtime-written post-level voting actions, actor-checked (`assertActorMatches`, `postsResolver.ts:622-702`); **intended member-facing behavior**, not admin-gated (reviewer-confirmed on #817; the SDL comments saying "admin only" are stale); still publicly readable raw IDs
- **Post.reportedBy**: String[] array — ✅ runtime-written by `reportPost` (`postsResolver.ts:849-930`); **no longer publicly exposed**: `visibleReporters` gates it to moderators/admins, others see only themselves (`postsResolver.ts:287-296`, #846 closed #748); a non-staff `reportCount` field exposes only the count
- **MessageRoom.userIds**: String[] array of participant ObjectIds
- **Message.readBy / readByDetailed**: String[] and composite arrays of ObjectIds who have read the message — **no longer written for post-chat messages** (#943) and **stripped from every post-chat read** (#876); see the Message section for what remains
- **Message.deliveredTo**: Composite type array with userId fields
- **User.followingIds/followerIds**: String[] arrays (denormalized social graph; mapped `_followingId`/`_followersId`)
- **User.blockedUserIds**: String[] array (denormalized blocks)
- **User.memberOfTags**: String[] array (mapped `memberOfGroups`, `user.prisma:69`) — legacy membership list, no runtime writer in `app/` today
- **User.favorited / User.settings**: Json fields (`user.prisma:21,36`) — legacy-shaped, no runtime writer in `app/` today; `favorited` is exposed in GraphQL only as a **count** (`app/data/types/User.ts:54-57`), `settings` is not exposed
- **User.reputation**: embedded `EmbeddedReputation` composite (`user.prisma:39`, type at `social.prisma`) — ✅ public, part of `PUBLIC_USER_SELECT` (`userPrismaMapper.ts:37-49`); see the UserReputation section
- **Tag.adminIds/allowedUserIds**: String[] arrays

---

## Model-by-Model Inventory

### User Model

**File:** `prisma/schema/user.prisma`
**Collection:** `users`

**Fields with privacy implications (schema `user.prisma:4-76`, re-verified 2026-12-29):**
- `email` (unique) — not in `PUBLIC_USER_SELECT`; the only paths that return it are listed in "Email-address exposure paths" below
- `username` (unique, public; stored lowercased, `usernames.ts:9-25`)
- `name`, `bio`, `location`, `website`, `companyName` (profile data)
- `avatar` (Json, public)
- `password` (mapped to `hash_password` for legacy compatibility) — no GraphQL field anywhere
- `accountStatus` (AccountStatus enum `enums.prisma:3-8`: active, disabled, suspended, pending — no "deleted" value)
- `emailVerified` (Boolean) — set by the invite/signup path only; email changes are refused outright (`userResolver.ts:834-844`)
- `plan` (String, default `personal`), `stripeCustomerId` — **legacy billing fields, no runtime writer in `app/` today**; neither is exposed in the GraphQL `User` type
- `tokens`, `votesId` (mapped `_votesId`), `wallet` (mapped `_wallet`) — legacy token-economy fields; `_wallet`/`_votesId`/`tokens` are exposed on the `User` type (`app/data/types/User.ts:38-53`) and returned to anyone who can read the profile
- `favorited` (Json) — exposed in GraphQL as a **count only** (`app/data/types/User.ts:54-57`); the stored Json array is not returned
- `status` (Int) — **runtime-written invite state** (`1` requested, `4` approved, declined; `userInviteResolver.ts:288,606,634,716,767,804`); not exposed on the `User` type, returned only by `userInviteRequests` as a string (`:335-341`)
- `contributorBadge`, `upvotes`, `downvotes` (public profile fields)
- `isAdmin`/`isModerator`/`isInviteApprover` (staff role flags, mapped `admin`; visible only to self and admins)
- `botReports` (Int), `lastBotReportDate` (DateTime) — **runtime-written** by `reportBot` (`userResolver.ts:1077-1085`); both exposed on the `User` type (`app/data/types/User.ts:74-82`) and returned by `getBotReportedUsers`
- `followingIds`, `followerIds`, `blockedUserIds` (denormalized social graph; `followingIds`/`followerIds` are in `PUBLIC_USER_SELECT`)
- `memberOfTags` (String[], mapped `memberOfGroups`, `user.prisma:69`) — legacy tag-membership list; no runtime writer in `app/` today; not exposed in GraphQL
- `settings` (Json) — legacy-shaped member preferences; no runtime writer in `app/` today; not exposed in GraphQL
- `lastLogin` (DateTime) — legacy; **no runtime writer anywhere in `app/` on `main`** (verified 2026-12-29: the only references are the Prisma schema, the Mongoose model `app/data/models/User.ts:41`, and the pass-through mapper `userPrismaMapper.ts:99,166`); not exposed in GraphQL
- `joined`, `createdAt`, `updatedAt` (timestamps); `reputation` (embedded `EmbeddedReputation`, public)

**Deletion outcome for the member-pointing fields added on 2026-12-29 (each "goes with the user record" means it disappears if the `users` document is hard-deleted, and must be explicitly cleared or disassociated if the record is kept):**
- `lastLogin`, `settings`, `favorited`, `wallet`, `stripeCustomerId`, `plan`, `memberOfTags`, `tokens`, `votesId` — legacy fields with no runtime writer: **go with the user record**; no separate cleanup path is needed if the record is deleted, and no exposure path exists today beyond `_wallet`/`_votesId`/`tokens`/`favorited`'s count on the profile
- `status` (invite state) — **goes with the user record**; a request/invite row that references the address survives in `userinvites` (see UserInvite) and is handled there
- `botReports`, `lastBotReportDate` — **must be cleared with the record**; the underlying `botreports` rows are separate and are not covered by any current path (see BotReport)
- `reputation` (embedded) — **must be removed explicitly if the record is kept**: `pnpm users:erase-reputation <accountId> --write` unsets it (`reputationErasure.ts:136-138`, #944) and deletes the stored `userreputations` rows

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01 and 2026-12-29):**
- **Owner:** the account holder (identity, credentials, profile); other members appear only inside the denormalized social arrays
- **Identifier/reference:** `users._id` (PK) — referenced by 25 of the other 26 user-referencing models: **22 through a declared Prisma `@relation`** and **3 by plain id fields or arrays with no relation** (`MessageRoom.userIds`, `StaffAction.actorId`/`targetId`, `PolicyNoticeSend.userId`) — and by every embedded user-ID array; `username`/`email` are unique secondary identifiers
- **Provenance:** ✅ runtime — **membership is invitation-only**: `/auth/register` always refuses (`server.ts:79-80`, `authentication.ts:181-188`); an account is created by `requestUserAccess` (`userInviteResolver.ts:630-646`) or by a member/admin invite (`:164-177`, `:724-731`) and activated by `completeSignup` (`:830-941`), which sets `username`, `password`, `accountStatus: 'active'` and writes the `invite_completion` TermsAcceptance (`:920-939`). Social arrays are written by the buddy/block and follow resolvers (`followUser`, `userResolver.ts:1093-1196`). `status` is written by the invite flow; `botReports`/`lastBotReportDate` by `reportBot`; staff role flags (`admin`/`isModerator`/`isInviteApprover`) by `setUserRoles` (`staffResolver.ts:150-200`). `lastLogin`, `settings`, `favorited`, `wallet`, `stripeCustomerId`, `plan`, `memberOfTags` are **not written by any current runtime path**.
- **Visibility:** ✅ public profile via `user`/`searchUser`/`getUserFollowInfo` (sanitized `PUBLIC_USER_SELECT` — no email; `userResolver.ts:268-349`); ✅ raw `followingIds`/`followerIds` arrays included in the public select; role-gated lists: `users` (admin, `userResolver.ts:480-500`), `getBotReportedUsers` (**moderator-or-admin, includes email**, `userResolver.ts:449-478`); `User.isModerator`/`isInviteApprover` visible only to self and admins (`staffResolver.ts:250-263`); no `password` GraphQL field anywhere. ~~⚠️ `getRoster` still returns buddies' full user documents including email~~ — **closed by #900 (closed #851):** `getRoster` is no longer in the SDL and `rosterResolver.ts` is deleted; `User.rosters`/`Tag.rosters` are no longer SDL fields either, so there is no roster read path at all (see the Roster section). Nested relation resolvers **do** run again — #842 was fixed by registering `fieldResolvers` first (`app/data/schema.ts:29-31`, `fieldResolvers.ts`) — and every nested user read goes through `PUBLIC_USER_SELECT`, which omits `email`.
- **Retention basis:** none defined — the record persists until deleted. **D9 policy is already established in #576** (former usernames reserved against reuse, including by the same person; verified email may register a new account with a new internal ID) — the remaining item is **implementation**, not policy: `usernames.ts` provides normalization + case-insensitive uniqueness only, with **no reservation of former usernames** (`usernames.ts:1-29`)

**Current deletion behavior (rewritten 2026-12-29 — the live 2.0 path is manual, and it is documented here as the baseline #819's runbook needs):**
- ✅ **A manual closure/deletion workflow is live.** The published Privacy Notice tells members to email `admin@quote.vote` from the address on their account and promises to "verify your request, close your account, and confirm by email what was deleted and what remains", and to respond **within 30 days** (`quotevote-frontend/src/app/privacy/page.tsx:567-592`, live since #970 on 2026-12-25). #576's 2026-12-25 launch scope update points intake and operator handling at **#819**.
- ✅ **Staff close the account with `disableUser`** (`userResolver.ts:1288-1323`): moderator-or-admin (`requireRole(context, 'moderator')`, `:1293`), refuses admin accounts (`:1309-1313`) and other staff targets (`:1314`), then **only** sets `accountStatus: 'disabled'` (`:1316-1320`) and writes a `user_disabled` `StaffAction` row (`:1321`). It changes nothing else.
- ✅ **The closed-account login reply was reworded for this in #978** (`authentication.ts:272-286`): the check runs **after** `bcrypt.compare`, so only the account's owner learns it is closed, and the message names no reason — *"This account is closed. If you think this is a mistake, email admin@quote.vote."* (`:281-286`)
- ✅ **Access really is revoked:** a `disabled` account is treated as signed out immediately on HTTP (`context.ts:124-126`) and refused at subscribe and killed on live sockets within 60 s (`subscriptions.ts:95-104,114-127`, `wsSession.ts:25`)
- ❌ **What a closed account still keeps — nothing in this list is touched by `disableUser`:** the whole `users` document (email, username, name, bio, location, website, companyName, avatar, password hash, `joined`, `lastLogin`, `settings`, `favorited`, `wallet`, `plan`, `stripeCustomerId`, `memberOfTags`, `botReports` counters, role flags); all authored posts, comments, quotes and votes; activities; notifications; messages and DM rooms; buddy/block/follow edges and the denormalized social arrays; presence and typing rows; tags the member created or belongs to; terms acceptances; invites sent and accepted; reports made and received; `policy_notice_sends` rows; the `StaffAction` rows that record the closure itself; and every backup archive taken before the closure. The one exception is the operator script below.
- ✅ **One partial erasure tool exists, operator-run and per account:** `pnpm users:erase-reputation <accountId> [--write]` (#944; `scripts/erase-account-reputation.ts`, `app/data/utils/reputationErasure.ts`). Dry run by default, counts only. It deletes the account's stored `userreputations` rows, unsets the embedded `reputation` on the `users` document, unlinks accepted invites (`acceptedBy`/`_invitedUserId`) and clears their address, expires pending invites to and from the account and clears their address, and unlinks every invite the account sent — both 2.0 (`invitedBy`/`acceptedBy`) and first-version (`_inviterId`/`_invitedUserId`) shapes. It **does not touch** profile fields, posts, comments, quotes, votes, activities, notifications, messages, social edges, presence, typing, terms acceptances, reports, `policy_notice_sends` or `StaffAction`, and the source says so: "Votes and posts are not touched: vote totals on posts stay as they are" (`reputationErasure.ts:22-23`). It is not wired to any request workflow and runs only when an operator invokes it.
- ❌ **No self-service or in-app deletion path.** The settings page shows a "Delete account" row that is **turned off** and states "Account deletion isn't available yet" (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,181-195`); there is no deletion mutation in the SDL
- ❌ **No `deleted` / permanently-deleted account state** — `accountStatus` has no such value (`enums.prisma:3-8`), so D1's permanent-deletion state has no representation, and `disabled` is now used for **both** moderation and emailed closure/deletion requests. `enableUser` (`userResolver.ts:1325-1355`) can set a closed account back to `active`, so closure as implemented is reversible.

**Policy requirement (D1):**
- Account states: **active** or **permanently deleted** (no hibernation/pause)
- Deletion is irreversible; no reactivation — ⚠️ **today's `disabled` closure is reversible via `enableUser`** (above)
- Security/moderation suspensions are separate administrative controls — ✅ the `disabled` state exists and is enforced, but since #978 it is **also** the state a deletion request produces, so it no longer cleanly separates the two

**Gaps:**
1. Missing `deleted` status in AccountStatus enum (D1's permanent-deletion state has no representation)
2. No deletion mutation or self-service workflow — only the manual email path above
3. No email verification link flow (D2) — the password-reset link remains the closest single-use-link precedent (`authentication.ts:128-178`, `userResolver.ts:594-660`)
4. No session revocation mechanism for a *deleted* account (disabled accounts are now handled; deletion-specific revocation remains unimplemented)
5. No automated deletion receipt email (D8) — the Privacy Notice promises a manual confirmation email instead
6. **(D9, revalidated)** No reservation of former usernames — decided policy, unimplemented (`usernames.ts` checks only current owners)

**Unknowns:**
- Whether to hard-delete or soft-delete the User record (founder O3, user-record tombstone design)
- Backup retention and processor obligations — the in-repo backup job and its 14-day default are now verified (see "Backups" below); the deployed schedule, the effective keep period and archive storage remain ops questions

---

### TermsAcceptance Model — ✅ verified (retention analysis added 2026-11-24)

**File:** `prisma/schema/user.prisma`
**Collection:** `terms_acceptances`

**Purpose:** Append-only proof of which Terms of Service version a member accepted

**Verified runtime behavior:**
- ✅ Written at registration/invite completion, nested atomically with user creation (server-derived values only; `userId` from the authenticated/invited identity, version/hash from server constants)
- ✅ **Reacceptance flow added (#836, revalidated 2026-12-01; re-verified 2026-12-29):** `Mutation.acceptTerms(termsVersion)` upserts with `source: 'reacceptance'` (idempotent on duplicates; client sends only the version, which must match the current one — `termsResolver.ts:73-104`); `Query.termsStatus` exposes the member's own acceptance state (`:41-65`). Signup (`completeSignup`) requires the current version and records `source: 'invite_completion'` (`userInviteResolver.ts:851-855,926-932`). **`direct_registration` is now a legacy-only value** — direct registration is closed (`authentication.ts:181-188`) and no current runtime path writes it.
- ✅ **Usage gating:** while a material reacceptance is in force, a signed-in member who hasn't accepted may call only `termsStatus`/`acceptTerms` — enforced on every HTTP request (`context.ts`, `enforceTermsAcceptance`) and subscription (`subscriptions.ts:107-113`); `accountStatus` itself does **not** depend on terms acceptance. **Corrected 2026-12-29:** `TERMS_REACCEPTANCE` is **no longer `null`** — it is set to version `2026-12-25` effective **2027-01-30 12:00 UTC** (`termsPolicy.ts:38-43`, #568/#569/#1000), so `activeTermsReacceptance()` still returns `null` today and the gate is **not yet in force**, but it will be from that instant for existing members.
- ✅ Unique per `(userId, termsVersion)`; a new Terms version creates a new row; **now GraphQL-exposed** (previously not) — own-status only, no acceptance list is exposed

**What is retained:** `userId`, `termsVersion`, SHA-256 `termsHash`, `acceptedAt`, `source` (`direct_registration` | `invite_completion` | **`reacceptance`** — the enum has three values, `enums.prisma:92-96`). **No IP address, no user-agent, no device data.**

**Why it exists:** to prove, in a dispute or regulatory request, which Terms version a specific member accepted and when. Without it, terms enforcement is unverifiable.

**Actual legal/financial purpose:** candidate **contractual-obligation record** (GDPR Art. 6(1)(c) — proof of contract / compliance with a legal obligation). It is **not** a financial record. It is minimal: one row per accepted version, no behavioral data.

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01):**
- **Owner:** the platform (contractual proof record *about* the member); no member-facing surface beyond own-status
- **Identifier/reference:** `userId` FK (one row per accepted terms version; unique `(userId, termsVersion)`)
- **Provenance:** ✅ runtime — signup, invite completion, **and reacceptance** (`acceptTerms`); never updated, upsert-idempotent
- **Visibility:** ✅ **now GraphQL-exposed for own status only** — `Query.termsStatus` / `Mutation.acceptTerms` (`termsResolver.ts:58-105`); no list of members' acceptances is exposed
- **Retention basis:** none defined in code (persists indefinitely). The **published Privacy Notice** (live since 2026-12-25) states that terms acceptance records are "retained as necessary to document which terms were accepted and when, and to address applicable legal obligations or claims, subject to legal review of their retention period" (`quotevote-frontend/src/app/privacy/page.tsx:545-549`). Candidate basis: Art. 6(1)(c) contractual proof — founder/legal O1; disassociated form TBD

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
- ✅ `deletePost` mutation exists (soft-delete via `deleted: true`, `postsResolver.ts:575-620`)
- ✅ Soft-deleted posts return null in queries
- ⚠️ **Post deletion is NOT author-only (corrected 2026-12-29).** The author may delete their own post; an **admin** may delete any post; a **moderator** may delete a post **someone else reported** whose author is not staff — the moderator's own report doesn't qualify (`mayRemoveOthersPost`, `postsResolver.ts:37-70`, applied at `:594-599`). Removing **someone else's** post writes a `content_removed` `StaffAction` naming the author as target and the post id in `detail` (`:607-616`)

**Verified interaction references on other members' posts (2026-11-30; line numbers re-verified 2026-12-29):**
- ✅ `updatePostBookmark` writes the requesting member's ID into `Post.bookmarkedBy` on **any** (undeleted) post — including posts authored by others (`postsResolver.ts:704-755`; `assertActorMatches` binds the array entry to the authenticated actor)
- ✅ Bookmarking also increments the post's derived `dayPoints` and triggers a trending recomputation (`postsResolver.ts:741,751`) — a **derived ranking** fed by per-member interaction; un-bookmarking decrements `dayPoints` (`:741`)
- ✅ ~~`Post.bookmarkedBy` is **publicly readable**~~ — **closed by #872 (closed #855):** the `Post.bookmarkedBy` field resolver now returns only whether the viewer bookmarked the post themselves (`visibleBookmarks`, `postsResolver.ts:298-306`). The stored array still holds every bookmarker's id, and a deleted member's id stays in it until a cleanup strips it.

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01 and 2026-12-29):**
- **Owner:** the author (content); other members own their entries in `bookmarkedBy`/`reportedBy`/`votedBy`/`approvedBy`/`rejectedBy`
- **Identifier/reference:** `userId` FK + five raw user-ID arrays/Json fields (see Embedded User References)
- **Provenance:** ✅ runtime — `addPost` (authenticated; spoofed-author check `postsResolver.ts:473-496`); arrays via `updatePostBookmark` (`:704-755`), `reportPost` (`:849-930`), `approvePost`/`rejectPost` (`:622-702`)
- **Visibility:** ✅ public reads, **unauthenticated** — `posts`, `post`, `topPosts`, `featuredPosts` are all in `PUBLIC_QUERIES` (`requireAuth.ts:15-40`) and return title/text plus raw user-ID arrays. **Revalidated 2026-12-01, corrected 2026-12-29:** `reportedBy` is gated — moderators/admins see reporters, everyone else only themselves (`visibleReporters`, `postsResolver.ts:287-296`, #846 closed #748), with a non-staff `reportCount`; **`bookmarkedBy` is now viewer-only** (`visibleBookmarks`, `:298-306`, #872 closed #855); **`approvedBy`/`rejectedBy`/`votedBy` remain raw and publicly readable** (`app/data/types/Post.ts:53-64`, resolved through `fieldResolvers.ts`). `approvePost`/`rejectPost` are **intended member-facing post-level voting actions** (reviewer-confirmed on #817; they move the post's score per the `voteResolver` design note) — the SDL comments still saying "admin only" (`mutation_definition.ts:10-13`) are stale text, not a missing gate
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
5. **(2026-11-30; corrected 2026-12-29)** No cleanup step strips deleted members from `bookmarkedBy`/`approvedBy`/`rejectedBy`/`reportedBy` arrays on other members' posts; the ids are **no longer publicly exposed** for `bookmarkedBy` (#872) or `reportedBy` (#846), but they are still stored and no bulk strip by userId exists anywhere

**Unknowns:**
- Whether `votedBy` Json field is still written (legacy shape vs. new shape) — **answered 2026-12-29: it is written**, by `updatePostCounts` (`voteResolver.ts:195-260`), in the `{ type, userId }` shape, and read through `normalizeVotedBy`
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
- ✅ `deleteComment` mutation exists (soft-delete via `deleted: true`, `commentResolver.ts:162-197`)
- ✅ Soft-deleted comments are not editable (`:140-145`)
- ⚠️ **Author-or-admin deletion (corrected 2026-12-29)** — `existing.userId !== userId && !isAdmin` (`commentResolver.ts:168,182`); it is not author-only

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
- **Provenance:** ✅ runtime — `addQuote` (authenticated; `quoteResolver.ts:62-135`)
- **Visibility:** ✅ public read via `Post.quotes` on public post queries; `latestQuotes` requires authentication (not in `PUBLIC_QUERIES`); deletes owner-or-admin (`quoteResolver.ts:143,157`)
- **Retention basis:** none defined; soft-delete flag only. Required outcome: D4 — independent quote-responses survive source deletion

**Current deletion behavior:**
- ✅ `deleteQuote` mutation exists (soft-delete via `deleted: true`, `quoteResolver.ts:137-172`)
- ⚠️ **Author-or-admin deletion (corrected 2026-12-29)** — `existing.userId !== userId && !isAdmin` (`quoteResolver.ts:143,157`); it is not author-only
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

### Vote Model — ✅ runtime-active (revalidated 2026-12-01, extended 2026-12-29)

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

**Verified runtime behavior (revalidated 2026-12-01 and 2026-12-29, on current `main`):**
- ✅ **Voting is implemented** (`app/data/resolvers/voteResolver.ts`, passage voting per #542): Agree/Disagree, True/False and Like/Dislike are independent pairs; a member holds at most one response per pair; choosing the other side replaces it. `addVote` requires the voter to vote as themselves, rejects deleted posts, rate-limits at 30 votes/minute (repeats don't count), and writes the post's `upvotes`/`downvotes`/`votedBy` totals transactionally (write-conflict retried, #747).
- ✅ **`addVote` also writes an Activity row and notifies the post author** (added 2026-12-29): `logActivity(..., VOTED, { userId, postId, voteId: created.id }, \`${type === 'up' ? 'Upvoted' : 'Downvoted'} '${post.title}' post.\`)` (`voteResolver.ts:439-453`), and when the voter is not the author, `addNotification` with `userId: post.userId`, **`userIdBy: userId` (the voter)**, `notificationType: 'UPVOTED' | 'DOWNVOTED'`, `label: content`, `postId` (`voteResolver.ts:454-471`). Both are best-effort: a failure is logged, never returned to the member (`:437-438`).
- ✅ `deleteVote` is **owner-or-admin** (`voteResolver.ts:476-500`, gate at `:482,496`), soft-deletes (`softDeleteVotes`), decrements the post's totals in the same transaction, and keeps `votedBy` membership in sync with the member's remaining live votes. **`deleteVote` removes neither the Activity row nor the author's notification** (verified 2026-12-29 — it touches `votes` and the `posts` totals only).
- ✅ **No post-deleted check in `deleteVote`** — withdrawal remains possible after the original post is closed/deleted, which matches D4's rule ("the original voter may withdraw a previously cast vote even after post closure"). New votes on a deleted post are refused (`addVote` rejects `post.deleted`).
- ❗ **Correction history (kept for auditability):** the 2026-11-30 pass concluded "no vote write path exists" — that was **true of the pre-merge baseline this branch then carried**, where `voteResolver.ts` did not exist. The #817 review flagged the stale baseline; after merging current `main`, voting is fully implemented and the earlier "broken frontend contract" finding is withdrawn.

**Deletion-inventory fields (revalidated 2026-12-01, extended 2026-12-29):**
- **Owner:** the voter (a vote is the member's own interaction history)
- **Identifier/reference:** `userId` FK + `Post.votedBy` denormalization (runtime-maintained by `updatePostCounts`) + the `Activity` row's `userId`/`voteId` and the `Notification`'s `userIdBy` (both added 2026-12-29)
- **Provenance:** ✅ runtime: internal `logActivity` (`activities.ts:52-67`) from `addPost`/`addComment`/`addQuote` **and `addVote`** (`voteResolver.ts:440-445`, with `voteId` and an "Upvoted/Downvoted '<title>'" content string that `deleteVote` leaves in place); author notification via `addNotification` (`notifications.ts:156-189`) at `voteResolver.ts:454-463`
- **Visibility:** ✅ public read of raw voter userIds via `Post.votes` on public post queries (`fieldResolvers.ts`, `types/Post.ts`) and `User.votes`; mutations owner-scoped (deleteVote also allows admin). **Additionally (2026-12-29):** the vote is attributed in the member's **public per-user activity feed** — `activities(user_id:)` is in `PUBLIC_QUERIES` (`requireAuth.ts:15-41`) — and the author's notification names the voter through `userIdBy` (own-only read, `notificationResolver.ts:36-65`)
- **Retention basis:** none defined; soft-delete withdrawal exists per vote, no bulk-by-user path. Required outcome: D3 — aggregates preserved, voter-to-account attribution removed on account deletion **from the vote rows, the activity rows and the notifications**

**Policy requirement (D3):**
- **D3:** Previously unwithdrawn votes remain in aggregate totals after account deletion
- **D3:** Individual voter-to-account attribution/history must be removed — ⚠️ **today it survives in three places**: the `votes` rows, the `activities` rows (public feed) and the `notifications` rows (`userIdBy`)
- **D3:** No stable "deleted voter" pseudonym that enables reconstructing voting history
- **D3:** Account deletion alone does not decrement existing counts
- **D4:** Withdrawal after post closure — ✅ already permitted by the runtime (`deleteVote` has no post-deleted check)

**Gaps:**
1. Account deletion does not sever voter-to-account link
2. Vote history reads still expose user attribution (public `Post.votes`, `User.votes`)
3. No mechanism to preserve aggregate totals while removing user attribution (no account-deletion operation exists)
4. VoteLog records still reference user
5. **(2026-12-29)** A cast vote leaves two further attribution records that neither `deleteVote` nor any deletion path removes: the `activities` row (public per-user feed — see the Activity section) and the `notifications` row with `userIdBy` = voter (see the Notification section). #991 (`hiddenActivities.ts`) hides feed entries whose post/vote/comment/quote is deleted, but it changes what is **listed**, not what is **stored**.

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
- **Provenance:** ✅ runtime — `addMessageReaction` (`chatResolver.ts:582-...`), `addActionReaction` (`reactionResolver.ts:74-...`); both authenticated, with room `assertCanWrite` gating for message reactions
- **Visibility:** ✅ **public read of raw reactor userIds, unauthenticated** — `messageReactions` and `actionReactions` are both in `PUBLIC_QUERIES` (`requireAuth.ts:15-41`); deletes owner-only (`reactionResolver.ts:141-145`, hard-delete at `:147`)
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
- **Provenance:** ✅ runtime — `createMessage` (authenticated + `assertCanWrite` room gating, `chatResolver.ts:353-429` with the helpers in `messageWrites.ts:38-145`; DM rooms auto-created with block check); read state via `updateMessageReadBy` (membership, `chatResolver.ts:470-...`) — **post rooms record no per-message reads** (#943: `markPostRoomRead` writes one forward-only position per reader in `lastSeenMessages`, `postChatReads.ts:1-8,83-131`); **DM rooms still write `readBy`/`readByDetailed`** (`chatResolver.ts:489-532`)
- **Visibility:** ✅ **post-chat history is publicly readable unauthenticated** — `messages` is a `PUBLIC_QUERIES` entry and post rooms are open to anyone who can reach them (`requireAuth.ts:15-41`, `roomAccess.ts:8-11`); DM rooms are membership-gated. ~~including every member's read receipts~~ — **closed by #876 (closed #852):** every post-chat read is passed through `withoutReads`, which empties `readBy`/`readByDetailed` (`commentsQuotes.ts:163-169`, applied at `chatResolver.ts:131-143,235` and `app/data/types/Reaction.ts:39-53`), and the room list reports `readByOther` only for `USER` rooms (`chatRooms.ts:87-105`). **What remains:** `Message.readBy`/`readByDetailed` are still SDL fields (`app/data/types/Message.ts:70-74`) that return whatever is on the stored record, so rows written **before** #943 stay readable by any path that loads a message without going through `withoutReads` until they are cleared — `pnpm chat:clear-public-reads` (dry run) / `--write` moves each reader's newest position into `lastSeenMessages` and empties the arrays (`scripts/clear-public-read-receipts.ts`, `publicReadReceipts.ts`, #949). deletes author-only, DMs excluded (`chatResolver.ts:440-441`)
- **Retention basis:** none defined; soft-delete tombstone for post-chat only. Required outcome: D4 tombstones / D5 read-only room with "Deleted member" attribution

**Current deletion behavior:**
- ✅ `deleteMessage` mutation exists (soft-delete via `deleted: true`, `chatResolver.ts:431-457`)
- ✅ Only post-chat messages can be deleted (USER messageType forbidden, `:440`)
- ✅ Deleted messages show tombstone: "Message deleted by its author" (`DELETED_MESSAGE_TEXT`, `messageWrites.ts:14`)
- ✅ Author-only deletion (authorization check, `chatResolver.ts:441`) — unlike posts, comments, quotes and votes, there is **no** staff/admin override here

**Policy requirement (D4, D5):**
- **D4:** Deleting individual chat message leaves in-place tombstone
- **D5:** Direct messages cannot be deleted, unsent, or hidden
- **D5:** After account deletion, DM recipient retains history; sender becomes "Deleted member"

**Gaps:**
1. Account deletion does not disassociate messages (no "Deleted member" attribution)
2. No mechanism to make DM rooms read-only after account deletion
3. ~~No subscription gating~~ **(revalidated 2026-12-01)** subscription gating now exists: room membership is asserted (`assertRoomSubscriptionAccess`, `subscriptionResolver.ts:37-51`), disabled accounts are refused at subscribe and killed on live sockets (≤60 s, #835/#793, `subscriptions.ts:95-127`, `wsSession.ts:25`) — the remaining gap is that no *deleted-account* state exists for these gates to key on (D1)

**Unknowns:**
- How to handle `readBy`/`readByDetailed`/`deliveredTo` arrays containing deleted user IDs — for post rooms, **answered 2026-12-29**: nothing new is written and the arrays are cleared by `pnpm chat:clear-public-reads --write`; DM rooms still hold them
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
- **Visibility:** ✅ **post-room membership IDs are public** — `post { messageRoom { users } }` on the public post query returns raw `userIds` (`resolvers/utils/posts.ts:193-241`, `users: room.userIds` at `:238`, resolved through `fieldResolvers.ts` `KEPT_FROM_TYPE_FILES.MessageRoom`); room lists (`messageRooms`) owner-scoped (`chatResolver.ts:199-214`); DM rooms membership-only (`roomAccess.ts:8-19`)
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
3. ~~No subscription/query gating for deleted users~~ **(revalidated 2026-12-01)** subscription authorization now exists (room-membership asserted; disabled accounts refused and killed ≤60 s, `subscriptions.ts:95-127`, `wsSession.ts:25`) — remaining gap is the missing D1 deleted-account state
4. `lastSeenMessages` contains deleted user IDs — and, since #943, it is where post-chat read positions live (`postChatReads.ts:1-8`)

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
- **Provenance:** ✅ runtime — internal `addNotification` (`notifications.ts:156-189`) fired from comment creation, post-chat messages (`notifyPostAuthorOfMessage`, `messageWrites.ts:151`) and other events — **including `addVote`** (added 2026-12-29): `voteResolver.ts:454-471` notifies the post author with **`userIdBy` = the voter**, `notificationType` `UPVOTED`/`DOWNVOTED`, `label` = the quoted passage, `postId` set. Nothing is created while either member blocks the other (`notifications.ts:161-170`, #749).
- **Visibility:** ✅ owner-only reads — the `notifications` query returns the caller's own, statuses `new`/`read`, limit-capped at 100 (`notificationResolver.ts:36-65`); `notificationHistory` returns the caller's cleared ones (`:70-77`); own-only subscription (`subscriptionResolver.ts:161-181`, gate at `:166-172`); sender identity via sanitized public user select (`notifications.ts:101-112`)
- **Retention basis:** none defined; recipient-side soft removal only. Required outcome: D6 — cancel/clear relationship-derived notifications; disassociate actor references. The published Privacy Notice's "Notifications" line places this with the account record (`privacy/page.tsx:499-501`) — wording to reconcile with the storage facts above

**Current deletion behavior:**
- ✅ `removeNotification` mutation exists (soft-delete via `status: 'deleted'`, `notificationResolver.ts:84-124`)
- ✅ Recipient-only removal (authorization check, `:107-111`)

**Policy requirement:**
- Notifications are derived records; follow D3/D6

**Gaps:**
1. Account deletion does not remove or disassociate notifications
2. No mechanism to handle notifications from deleted users
3. `userIdBy` may reference deleted accounts
4. **(2026-12-29)** Vote notifications are a **D3 voter-attribution path**: the author's notification keeps `userIdBy` = voter after the vote is withdrawn (`deleteVote` removes neither this nor the activity row) and after the voter's account is closed. Soft-deleting it is the recipient's choice only.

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
- **Provenance:** ✅ runtime: internal `logActivity` (`activities.ts:52-67`) from `addPost` (`postsResolver.ts:565-…`), `addComment` (`commentResolver.ts:86`), `addQuote` (`quoteResolver.ts:105`) and `addVote` (`voteResolver.ts:440-445`, with `voteId` and an "Upvoted/Downvoted '<title>'" content string that `deleteVote` leaves in place)
- **Visibility:** ✅ **public per-user feed** — `activities(user_id:)` is in `PUBLIC_QUERIES` (`requireAuth.ts:15-41`) and serves a member's action history **unauthenticated** (`activityResolver.ts:63-146`; the resolver comment says so at `:57-62`); the following-feed (no arg) requires a session (`:68-73`). **Since #991** the feed and its total leave out activities whose post, vote, comment or quote is deleted or missing (`findHiddenActivityIds`, `hiddenActivities.ts:30-66`, applied at `activityResolver.ts:114-130`) — **the rows stay in the database**, and a withdrawn vote's activity is only hidden when the vote itself is soft-deleted, not anonymised
- **Retention basis:** none defined. Required outcome: D6 — participation-derived records reviewed separately; account deletion must remove the per-user activity feed (otherwise it reconstructs a departed member's history)

**Current deletion behavior:**
- ❌ No deletion mechanism; records persist indefinitely (verified 2026-12-29: neither `deleteVote`, `disableUser` nor `pnpm users:erase-reputation` touches `activities`)

**Policy requirement:**
- Activity is a derived record; follow D3/D6

**Gaps:**
- Account deletion does not remove or disassociate activity records
- No clear policy on activity retention
- **(2026-12-29) D3 voter-attribution path:** every vote writes an `activities` row naming the voter, the post and the direction in its `content` string; `deleteVote` leaves it, `activities(user_id:)` publishes it, and account closure does not remove it. #991 hides such entries from the profile feed but the row remains stored and queryable by id.
- The feed also carries the member's posted/commented/quoted history under their own id, so it is the single richest reconstruction of a departed member's participation

**Unknowns:**
- Whether Activity records should be deleted or disassociated
- How to handle activity feed for deleted users

---

### Roster Model — ⚠️ legacy, no GraphQL surface (rewritten 2026-12-29)

**File:** `prisma/schema/social.prisma`
**Collection:** `rosters`

**Verified classification: legacy, no read path and no write path in the API.**
- ❗ **Zero runtime write paths** — no mutation anywhere creates, updates, or deletes rosters; writes exist only in local fixture/test scripts
- ✅ **The `getRoster` query no longer exists** — **closed by #900 (closed #851).** There is no `getRoster` in the SDL (`app/data/type_definition/query_definition.ts`) and `rosterResolver.ts` has been deleted; the regression test `__tests__/unit/getRosterRemoved.test.ts` keeps it that way. ~~`User.rosters` and `Tag.rosters` field resolvers~~ — **also gone:** neither field is declared on the `User` or `Tag` type any more (`app/data/types/User.ts`, `app/data/types/Tag.ts`), so there is no roster field to resolve. *(Historical: those resolvers were dropped at schema build by the old #842 defect and resolved `null`; #842 itself was fixed on 2026-12-04 by registering `fieldResolvers` first, `app/data/schema.ts:29-31` — but the roster fields were removed, not restored.)*
- ✅ **The email exposure finding is closed** — it was #851, closed by #900. ~~`getRoster` returned buddies' full Mongoose user documents including email to any authenticated member querying it directly~~ — that query no longer exists. The frontend had already stopped reading rosters after #582 (merged 2026-11-09): zero matches for `GET_ROSTER`/`getRoster`/`rosters` in `quotevote-frontend/src` (re-verified 2026-12-29); the buddy UI uses `GET_BUDDY_LIST` (`src/graphql/queries.ts:6`), served by `getBuddyList` with a sanitized `{id, name, username, avatar}` select ("Never select email", `buddyResolver.ts:22-23`)
- ✅ `BuddyRelationship`/`UserBlock` fully replaced Roster in runtime writes (`buddyResolver.ts:143-212`, `userBlockResolver.ts:29-65`); no code path writes both collections
- ✅ One-time idempotent backfill and rollback scripts exist: `scripts/roster-backfill.ts`, `scripts/roster-rollback.ts`, `scripts/roster-audit.ts` (`pnpm roster:audit` / `roster:backfill` / `roster:rollback` / `roster:seed-fixtures`) — operator-run, never invoked by any runtime path; `app/data/utils/rosterMigration.ts` is script-only
- ⚠️ **What remains on `main` (2026-12-29):** the `Roster` Prisma model and Mongoose model still exist, the `rosters` collection is still listed in `modelIndexRun.ts`'s model set (its indexes still exist for the current API), and **legacy rows persist**. They are unreachable through GraphQL but still personal data in the database.

**Deletion-inventory fields (2026-11-30; corrected 2026-12-29):**
- **Owner:** both pair members (`userId`, `buddyId`)
- **Identifier/reference:** `userId`/`buddyId` FKs + `initiatedBy`
- **Provenance:** ⚠️ legacy — zero runtime writes (verified 2026-11-24, unchanged 2026-12-29)
- **Visibility:** ✅ **not exposed** — no GraphQL query or field reaches `rosters` on `main` (#900). Previously: authenticated, owner-scoped via `getRoster`, which leaked email — **closed**
- **Retention basis:** none defined; legacy rows persist indefinitely. The published Privacy Notice's social-record wording covers relationship data generally (`privacy/page.tsx:499-501`); no schedule names `rosters`

**Policy relevance (D6):** ~~because the UI reads rosters, deletion cleanup must remove the deleted user's roster rows~~ and ~~the backend `getRoster`/`User.rosters` read paths still serve legacy rows~~ — **both resolved**: the UI was weaned in #582 and the backend paths were removed in #900. What remains: (a) **legacy `rosters` rows referencing a deleted member are not removed by any path**, including `disableUser` and `pnpm users:erase-reputation`; (b) the collection's retirement (hard-drop after an audit) is still undecided.

**Current deletion behavior:**
- ❌ No runtime deletion path for individual users' roster rows (the backfill/rollback scripts are operator-run, not part of any workflow)

**Gaps:**
1. No deletion-workflow step covers rosters today
2. Retirement plan (hard-drop after audit) undecided

**Decision for founder (O4, narrowed 2026-12-29):** the API paths are gone, so the only remaining choice is **whether to drop the legacy `rosters` rows** (after `pnpm roster:audit`) or leave the collection in place. The earlier options — "retire the `getRoster`/`User.rosters` paths" and "run backfill as a deletion-workflow prerequisite" — are already done or no longer applicable.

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
- **Visibility:** ✅ participant-scoped reads (`getBuddyList`, `buddyRequests` — own only, `buddyResolver.ts:88-140`); user fields sanitized (`USER_SELECT` "Never select email", `buddyResolver.ts:22-23`); pairs across a block are filtered out (`:102-103,132-139`) and Invisible members read offline (#853, `:116-117`); no public exposure
- **Retention basis:** none defined. Required outcome: D6 — remove all edges and pending requests on deletion

**Current deletion behavior (corrected 2026-12-29):**
- ✅ **Member-initiated edge removal already exists and hard-deletes rows:** `removeBuddy` deletes the relationship for the caller's pair (`buddyResolver.ts:201-212`, `deleteMany` at `:207`) and `declineBuddy` hard-deletes a pending request addressed to the caller (`:189-200`, `deleteMany` at `:195`). Both are scoped to the signed-in member and their counterpart.
- ❌ **No account-deletion mechanism** — nothing removes a departing account's edges in bulk, and neither `disableUser` nor `pnpm users:erase-reputation` touches `buddyrelationships`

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
- **Provenance:** ✅ runtime — `blockUser`/`unblockUser` (`userBlockResolver.ts:29-65`); blocking also deletes pending buddy requests for the pair (`:42-44`)
- **Visibility:** ✅ authenticated, pairwise booleans only (`userBlockStatus`, `:19-27`); block lists are never exposed to other members
- **Retention basis:** none defined. Required outcome: D6 — remove both directions on deletion

**Current deletion behavior (corrected 2026-12-29):**
- ✅ **Member-initiated edge removal already exists and hard-deletes the row:** `unblockUser` runs `userBlock.deleteMany({ blockerId: me, blockedUserId: userId })` (`userBlockResolver.ts:55-65`, delete at `:61`) — blocker-scoped only
- ❌ **No account-deletion mechanism** — nothing removes a departing account's blocks in either direction, and neither `disableUser` nor `pnpm users:erase-reputation` touches `userblocks`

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
- `email`, `code`, `status` (InviteStatus `enums.prisma:63-68`: pending, accepted, declined, expired — invite data)
- `invitedById` (FK, optional, mapped from `invitedBy`) — inviter
- **`acceptedById`** (FK, optional, **stored as `acceptedBy`**, `social.prisma:61-63`) — **the account that finished signup with this invite, recorded at that moment** (#944). Invites accepted before that was recorded have none and are not linked to any account. Written by `completeSignup` in one conditional write with `status: 'accepted'` (`userInviteResolver.ts:910-917`), and released back to `pending`/`null` if signup fails (`:942-954`).

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01 and 2026-12-29):**
- **Owner:** the inviter (`invitedById`), the accepting member (`acceptedById`) and the platform (administrative record of the invited email address)
- **Identifier/reference:** `invitedById` optional FK, **`acceptedById` optional FK**, and the invited **email address** — the identifier of a not-yet-member; invite completion also creates a placeholder `User` row carrying that email (`userInviteResolver.ts:164-167`)
- **Provenance:** ✅ runtime — **any active member may invite** (`sendUserInvite` requires `accountStatus === 'active'`, `userInviteResolver.ts:463-467`; rate limit `:469`; cap on unused pending invites `:472-480`; TTL `:482`); an access request creates the account and sends the confirmation (`:557-671`); the admin/invite-approver decision creates an admin-originated invite (`:673-788`, invite row at `:724-731`); `completeSignup` records `acceptedById` (`:913-916`)
- **Visibility:** ✅ `userInviteRequests` returns request emails, gated by **`inviteApprover`** (`userInviteResolver.ts:316-342`, gate at `:321`, email selected at `:332` and returned at `:336`); `getUserInvites` shows members only their own invites, admins anyone's (`:348-396`, gate at `:364`, emails returned at `:390`); `verifyInviteSignupToken` is token-gated public (`:398-…`); invite links/tokens are never returned outside `NODE_ENV === 'test'` (`:760`)
- **Retention basis:** none defined in code. The **published Privacy Notice** says invitation records are "retained as needed to administer invitations, resolve requests and prevent abuse, subject to a documented retention schedule" (`quotevote-frontend/src/app/privacy/page.tsx:534-536`). Required outcome: D2/D9-adjacent — invites are pre-account records of email addresses; retention after inviter deletion is a founder/legal question

**Current deletion behavior (updated 2026-12-29):**
- ✅ **An operator erasure path exists** — `pnpm users:erase-reputation <accountId> [--write]` (#944) unlinks the member's invites: accepted invites lose `acceptedBy`/`_invitedUserId` **and their address** (the invite stays `accepted`, so the sender keeps the count with nothing tying it to a person); older accepted invites with no account link, matched only by address, lose that address too; pending invites addressed to the member and pending invites they sent are set to `expired` with the address cleared; every invite the member sent loses the `invitedBy`/`_inviterId` link; and members who invited them get a fresh stored score (`app/data/utils/reputationErasure.ts:88-215`). Both 2.0 and first-version invite shapes are handled. Dry run by default; counts only; safe to repeat.
- ❌ **Not part of any request workflow** — it runs only when an operator invokes it per account. `disableUser` does not touch `userinvites`.

**Policy requirement:**
- UserInvite is an administrative record
- Retention basis may differ from account data

**Gaps:**
- Account deletion does not remove or disassociate invites automatically — only the manual operator script above does, and only for invites, not for the placeholder `User` rows an invite created
- No documented retention schedule for invites (the published notice says one should exist)

**Unknowns:**
- Whether UserInvite records should be deleted or retained (the published notice says retained for administration and abuse prevention)
- How to handle pending invites from deleted accounts

---

### UserReport Model

**File:** `prisma/schema/social.prisma`
**Collection:** `userreports`

**Purpose:** User-to-user reports (harassment, spam, etc.)

**Fields:**
- `reportedUserId`, `reporterId` (FKs, required) — participants
- `reason`, `description`, `status`, `severity`, `adminNotes` (report data)

**Verified runtime behavior (revalidated 2026-12-01; line numbers re-verified 2026-12-29):** ✅ **`reportUser` has a resolver** (`userResolver.ts:1198-1286`) — writes `prisma.userReport.create` (`:1262-1272`) with an actor-bound reporter, and reputation is recalculated as a fire-and-forget side effect (`:1274-1280`). The 2026-11-24 "no runtime write path" finding was true of the old baseline; the moderation-hold workflow's core model is writable again. **D7 relevance:** the hold/screening/purge workflow itself still does not exist — the write path is no longer the blocker; the retention workflow is.

**Deletion-inventory fields (2026-11-30; revalidated 2026-12-01, D7 wording updated 2026-12-29):**
- **Owner:** the reporter; the record is *about* the reported member
- **Identifier/reference:** `reporterId`/`reportedUserId` FKs
- **Provenance:** ✅ runtime — `reportUser` (`userResolver.ts:1198-1286`)
- **Visibility:** ✅ **moderator-or-admin-gated** read (`getUserReports`, `requireRole(context, 'moderator')`, `userResolver.ts:394-448`, gate at `:399`, take at `:417`); both parties hydrated with `PUBLIC_USER_SELECT`, and a report whose account is gone resolves to `null` rather than failing the list (`:420-429`)
- **Retention basis:** none defined in code; rows persist indefinitely. Required outcome: **D7 as narrowed by #576's 2026-12-25 launch scope update** — see the policy requirement below

**Current deletion behavior:**
- ❌ No deletion mechanism; records persist indefinitely. `disableUser` does not touch `userreports`, and neither does `pnpm users:erase-reputation`

**Policy requirement (D7 — #576 launch scope update, 2026-12-25):**
> **Scope note (2026-12-29):** this section follows the **December 25 launch scope update at the top of #576**, not the 2026-12-16 amendment text. The update governs where the two differ. The decision is recorded here so the other Stage A documents can cite one wording.

- **D7 (current scope):** v2.0 handles closure and eligible deletion requests **manually, by email** (#819, and the published Privacy Notice). **No report-triggered hold is part of the current implementation, and none exists in code.** Nothing about an unresolved report delays closing an account today.
- **D7 (future incident-evidence design):** the preliminary **14-day screening window** and the **30-day ordinary maximum** apply **only to credible reports of serious misconduct or safety issues** — not to every unresolved report. Where they apply: retain only the specific reported item and the necessary context, restrict access, and **remove the evidence when the review ends**, subject to any applicable legal requirement. These limits are **design criteria until they are enforceable and verified**.
- **D7:** Only incident-specific/qualified evidence is eligible; a report alone is an allegation and does not qualify the record for the remaining period. Qualified credible evidence may be retained for at most **30 days** from valid deletion authorization, inclusive of screening; erase earlier when purpose ends; longer only under a separate documented lawful exception.
- **D7:** Clocks never reset from retries, delayed completion, partial failures, late reports, moderator reopening, or backup restore; ordinary deletion/closure continues in parallel with no account-wide hold.
- **D7:** Reports after departure remain possible but cannot revive expired evidence or renew an automatic hold.
- **D7:** **Author-deleted public-text quarantine is out of release and current implementation scope.** The earlier conditionally-approved proposal is **historical context only** — it does not authorize implementation and does not change live retention. ⚠️ **DO NOT IMPLEMENT.**

**Gaps:**
1. No mechanism to trigger any screening hold on account deletion — and, per the launch scope update, none is required for v2.0's manual process
2. No 14-day screening workflow anchored to `authorizedAt` (future design criterion only)
3. No 30-day automatic purge or early-erasure control
4. No evidence isolation or access-restriction mechanism
5. No audit trail for reviewer qualification
6. No quarantine — **out of scope by the 2026-12-25 update**, not merely blocked

**Unknowns:**
- How to handle pending reports when an account is closed under the manual process (implementation design; the timing rules are settled at policy level by the launch scope update)
- Whether reporter identity should be protected
- Exact implementation of qualified-evidence scope, lawful exceptions and restore replay (Stage B / legal review)

---

### BotReport Model

**File:** `prisma/schema/social.prisma`
**Collection:** `botreports`

**Purpose:** Bot/spam reports

**Fields:**
- `userId`, `reporterId` (FKs, required) — participants

**Deletion-inventory fields (2026-11-30; line numbers re-verified 2026-12-29):**
- **Owner:** the reporter; the record is *about* the reported member
- **Identifier/reference:** `reporterId`/`userId` FKs + denormalized `User.botReports` counter and `lastBotReportDate` on the reported user (`userResolver.ts:1077-1085`)
- **Provenance:** ✅ runtime — `reportBot` (`userResolver.ts:999-1091`), authenticated and actor-bound (`:1022-1027`); a repeat report returns `ALREADY_REPORTED` instead of throwing (`:1045-1060`) and a raced duplicate is caught by the unique index (`:1069-1073`)
- **Visibility:** ✅ per-report rows never exposed via GraphQL; aggregate read only via `getBotReportedUsers` — **moderator-or-admin gated** (`requireRole(context, 'moderator')`, `userResolver.ts:449-478`, gate at `:454`) and **still includes email** (`BOT_REPORTED_USER_SELECT`, `:227-238`, `email: true` at `:231`)
- **Retention basis:** none defined in code. Required outcome: D7 under #576's **2026-12-25 launch scope update** — the 14-day screening / 30-day maximum apply only to credible reports of serious misconduct or safety issues, and quarantine is out of scope (historical context only). The member's `botReports`/`lastBotReportDate` counters go with the user record (see the User section)

**Current deletion behavior:**
- ❌ No deletion mechanism for the `botreports` rows; records persist indefinitely (neither `disableUser` nor `pnpm users:erase-reputation` touches them)

**Policy requirement (D7, 2026-12-25 launch scope update):** Bot reports follow the same narrowed D7 scope as UserReports — manual email closure in v2.0, with the 14-day screening / 30-day maximum applying only to credible reports of serious misconduct or safety issues, evidence removed when review ends, and quarantine out of release and implementation scope

**Gaps:**
- Same as UserReport model

**Unknowns:**
- Whether BotReport follows D7 policy
- How to handle if bot reports are separate from user reports

---

### UserReputation Model — ⚠️ persistent-reputation concern (analysis added 2026-11-24)

**File:** `prisma/schema/social.prisma`
**Collection:** `userreputations`

**Verified runtime behavior (re-verified 2026-12-29):**
- ⚠️ **Never written by the current backend** (writes exist only in tests/scripts)
- ✅ Read path: `loadUserReputation` (`app/data/resolvers/utils/reputation.ts:422-443`) reads a stored legacy row **raw** (matching both `_userId` and `userId` shapes); if none exists it **calculates a fresh score on the fly and does not save it**
- ✅ **(revalidated 2026-12-01)** reputation is also recalculated as a side effect of `reportUser` (`userResolver.ts:1274-1280`); the root `recalculateReputation` mutation has **no resolver**. ~~`getUserReputation(userId: String!): UserReputation` is declared in the SDL but has no resolver~~ — **removed by #841/#866 on 2026-12-04**: neither `getUserReputation` nor `recalculateReputation` is declared in the SDL any more (`query_definition.ts`, `mutation_definition.ts`), and `schema.test.ts:172` keeps resolver-less root fields out.
- ✅ Exposed on profiles via the `User.reputation` field resolver (`userResolver.ts:1357-1366`): the **embedded** `User.reputation` if present, otherwise `loadUserReputation`; consumed by frontend Profile components
- ✅ `inviteNetworkScore` is **no longer a stub** (corrected 2026-12-29): `calculateInviteNetworkScore` was ported from the first version and is computed from the invites the member sent (#884, `reputation.ts:142-217`). The **report metrics** remain hardcoded zeros — `totalInvitesSent`/`Accepted`/`Declined`, `averageInviteeReputation`, `totalReportsReceived`/`Resolved` are all `0 // TODO` (`reputation.ts:291-296`)

**What `conductScore` actually is (verified):**
- A 0–500 behavioral score: based on reports received, voting behavior and content quality (`calculateConductScore`, `reputation.ts:219-…`)
- Weighted at **40% of `overallScore`** (`WEIGHTS`, `reputation.ts:36-40`: invite network 0.4, conduct 0.4, activity 0.2)
- Derived entirely from public activity — the report-derived metrics are unimplemented stubs, so a report changes the score only indirectly through the recalculation trigger

**Persistent-reputation analysis (PO concern, 2026-11-24):**
- The **stored rows** are legacy data; the current backend does not perpetuate them
- However, the **on-the-fly calculation keeps the concept alive**: a user with no stored row still gets a computed, publicly displayed score. Removing stored rows alone does not stop reputation scoring — the calculation path itself (`User.reputation` resolver + frontend consumers) is a separate decision
- The score is per-user profiling (behavioral history reduced to a number, publicly displayed) — squarely the persistent-reputation tracking the founder flagged

**Deletion-inventory fields (2026-11-30; updated 2026-12-29):**
- **Owner:** the scored member (behavioral profiling)
- **Identifier/reference:** `userId` FK on stored rows + an embedded `User.reputation` copy on the Prisma User (`prisma/schema/user.prisma:39`)
- **Provenance:** ⚠️ stored rows are legacy; the current backend computes the score on the fly and does not save it
- **Visibility:** ✅ **public** — `reputation` is part of `PUBLIC_USER_SELECT` (`userPrismaMapper.ts:37-49`) and the `user` query is public: scores are readable **unauthenticated** (`userResolver.ts:268-292,1357-1366`, `reputation.ts:422-443`)
- **Retention basis:** none defined. Founder decision O5 (delete stored rows + retire the on-the-fly calculation, or keep)

**Current deletion behavior (updated 2026-12-29):**
- ✅ **An operator erasure path now exists** — `pnpm users:erase-reputation <accountId> --write` (#944) **deletes** the stored `userreputations` rows for the account (both `_userId` and `userId` shapes) and **`$unset`s the embedded `reputation` on the `users` document**, so neither can be returned or rebuilt from those sources (`app/data/utils/reputationErasure.ts:112-113,136-138,170-176`). It also recalculates the stored score of members who invited the departing account, without it (`:194-214`). Dry run by default, counts only, safe to repeat.
- ⚠️ **It does not retire the on-the-fly calculation.** The `User.reputation` resolver still computes a score for any account that has no stored row and no embedded value, so a member whose record is kept would get a fresh score again on the next profile read unless the calculation path is disabled. The script's own header says it handles "their stored score … and any score embedded on their own record", not the calculation itself.
- ❌ `disableUser` does not touch reputation at all.

**Gaps:**
1. No automatic deletion mechanism for stored rows — only the manual operator script above
2. No policy on whether the on-the-fly calculation should exist at all; the script does not stop it
3. The score is public and unauthenticated, so a departed member's computed score remains visible on their profile for as long as the record and the calculation path exist

**Decision for founder (per PO 2026-11-24):** delete stored rows with the account **and** retire the on-the-fly `User.reputation` calculation, or keep the concept. The first half is now implementable with an existing script (#944); the second half is still open. This decision affects D3 (what "Deleted member" profiles expose) and the Stage B implementation scope.

---

### Tag Model

**File:** `prisma/schema/tag.prisma`
**Collection:** `groups`

**Purpose:** Content tags/groups (legacy "groups")

**Verified runtime behavior (revalidated 2026-12-01; re-verified 2026-12-29):** ✅ **`createTag` has a resolver** (`tagResolver.ts:187`, rate-limited at `:257`, also used by instance setup) — the 2026-11-24 "read-only, no resolver" finding was true of the old baseline. **Tag creation is runtime-writable**, so `Tag` is runtime-active, not ⚠️ legacy — every "never written" claim about `Tag` in this document is corrected accordingly.

**Fields:**
- `creatorId` (FK, required) — creator
- `adminIds`, `allowedUserIds` (String[] arrays) — participants
- `privacy`, `title`, `url`, `description` (metadata)

**Deletion-inventory fields (2026-11-30; re-verified 2026-12-29):**
- **Owner:** the creator; `adminIds`/`allowedUserIds` reference other members
- **Identifier/reference:** `creatorId` FK + `adminIds`/`allowedUserIds` String[] arrays
- **Provenance:** ✅ runtime — `createTag` (`tagResolver.ts:187`; previously read-only)
- **Visibility:** ✅ fully public reads, **unauthenticated** — `tag`/`tags`/`popularTags` are in `PUBLIC_QUERIES` (`requireAuth.ts:15-41`) and return raw member/admin/creator IDs verbatim; ⚠️ the `privacy` field is not enforced on backend reads (#837, filed)
- **Retention basis:** none defined; rows persist indefinitely. Required outcome: D6-adjacent — strip deleted members from the arrays

**Current deletion behavior:**
- ❌ No deletion mechanism — neither `disableUser` nor `pnpm users:erase-reputation` touches `groups`
- ⚠️ There is **no tag deletion mutation at all**; `createTag` is the only write path, so a tag a closed member created stays public and attributed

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

**Deletion-inventory fields (2026-11-30; corrected 2026-12-29):**
- **Owner:** the member (ephemeral session state)
- **Identifier/reference:** `userId` FK (unique)
- **Provenance:** ✅ runtime — `heartbeat` (`heartbeatResolver.ts:129-200`), `updatePresence` (`:202-…`); both authenticated and session-scoped, upserting the member's own row (`:177-183,237`)
- **Visibility:** ✅ **authenticated reads only** — `getPresence` is **not** in `PUBLIC_QUERIES` (`requireAuth.ts:15-41`), so unauthenticated HTTP requests are refused; the `User.presence` field resolver returns `null` without a session (`fieldResolvers.ts:192-199`, `User.presence`). ⚠️ **Any authenticated member can still read any other member's presence row and subscribe to presence updates without a buddy check**, but it is **narrower than the 2026-11-30 finding**: blocks hide presence in both directions (`heartbeatResolver.ts:104-108`, `subscriptionResolver.ts:64-83`, re-checked per event so a block made after subscribing applies at once), **Invisible members read as offline to everyone else with no status message** (#853, `heartbeatResolver.ts:68-89,119-123`, `subscriptionResolver.ts:85-93`), and a heartbeat older than 120 s reads as offline (`:20-21,116-123`). `preferredStatus`/`preferredStatusMessage` are selected from the record but `toPublicPresence` does not return them (`:50-66`).
- **Retention basis:** none defined; rows persist beyond sessions. `startPresenceCleanup` runs every 60 s from `server.ts:49` (`cleanupStalePresence.ts:88-102`) and **marks stale rows offline — it never deletes them**. ~~`clearPresence` is declared in the SDL with no resolver~~ — **removed from the SDL by #841/#866 (2026-12-04)**. Required outcome: remove on account deletion; verify cleanup on logout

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
- **Provenance:** ✅ runtime — `updateTyping` upserts/deletes (`typingResolver.ts:69-…`, upsert at `:101`); rows also erased on message send (`chatResolver.ts:391`) and room exit
- **Visibility:** ✅ authenticated + room-access reads (post rooms open to any authenticated member, `roomAccess.ts:8-19`); exposes the typing member's userId to room viewers
- **Retention basis:** intended to be ephemeral (`expiresAt`), but **the records never expired in practice** — the existing `typings.expiresAt_1` index was built **without its TTL**, because the model declared `expiresAt` twice and the plain index won (`docs/backend/model-indexes.md`). `pnpm db:model-indexes --apply` adds the TTL with `collMod` (#971, `modelIndexRun.ts:1-17,96-110`). No account-deletion path exists. Required outcome: remove on deletion (trivial) and confirm the TTL is in place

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

**File:** `prisma/schema/user.prisma:97-110`
**Collection:** `staff_actions`

**Fields:**
- `actorId` (plain id, required) — the staff member who acted. **No Prisma `@relation` to User**, deliberately: "No relation to User, so the user model and its existing records are untouched" (`user.prisma:97-98`)
- `targetId` (plain id, optional) — the member acted on; likewise no `@relation`
- `action` (StaffActionKind, `enums.prisma:99-108`: `role_granted`, `role_revoked`, `invite_approved`, `invite_declined`, `invite_reset`, **`user_disabled`**, **`user_enabled`**, **`content_removed`**), `detail` (context such as the role granted/revoked, or `post <id>`), `createdAt`

**Deletion-inventory fields (2026-12-01; corrected 2026-12-29):**
- **Owner:** the platform (append-only staff audit log); rows are *about* the actor and target
- **Identifier/reference:** `actorId` required plain id, `targetId` optional plain id — **soft references, not foreign keys** (they will not block a hard delete, and they will not be cascaded by one)
- **Provenance:** ✅ runtime — `recordStaffAction` writes append-only rows from staff operations (`staffActions.ts:15-36`; recording never fails the mutation, a write error is only logged). Call sites (re-verified 2026-12-29):
  - role changes — `setUserRoles` (`staffResolver.ts:150-200`)
  - `disableUser` → **`user_disabled`** (`userResolver.ts:1321`) and `enableUser` → **`user_enabled`** (`:1353`)
  - invite decisions — `invite_approved` (`userInviteResolver.ts:754`), `invite_declined` (`:770`), and the reset path
  - **`content_removed`** — `deletePost` when a staff member removes **someone else's** post (`postsResolver.ts:607-616`, detail `post <id>`, target = the post's author). *(Added 2026-12-29; previously missing from this list.)*
- **Visibility:** ✅ admin-only read (`Query.staffActions`, `requireRole(context, 'admin')`, `staffResolver.ts:98-…`, gate at `:103`); actor/target hydrated with sanitized `PUBLIC_USER_SELECT` — no email
- **Retention basis:** none defined — **an audit-log retention question the founder must answer**: it references deleted accounts by design (moderation provenance), so D7's evidence-retention analysis should decide whether rows survive account deletion disassociated or are purged on a schedule

**Current deletion behavior (2026-12-29):**
- ❌ No deletion mechanism — rows are append-only and survive account closure by design. Every account closed through the manual process leaves a permanent `user_disabled` row naming the acting staff member and the closed member (`userResolver.ts:1321`).

**Policy requirement (D7):** staff actions on a member (disable, role change, content removal) are moderation provenance — candidates for the same incident-scoped retention analysis as reports; not blanket-erased automatically. Under #576's **2026-12-25 launch scope update** that analysis applies the 14/30-day limits only to credible serious-misconduct or safety reports, so an ordinary closure's `user_disabled` row is **not** covered by those limits and its retention basis is an open question.

---

### Collection Model

**File:** `prisma/schema/content.prisma`
**Collection:** `collections`

**Purpose:** User-curated post collections

**Verified classification (2026-11-24):** ⚠️ **dead** — Mongoose and Prisma models exist but there are **no executable GraphQL query or mutation resolver paths** on current main; ~~Solid Pods portable state uses its own embedded schema (`app/solid/`)~~ — **corrected 2026-12-29: there is no `app/solid/` directory and no Solid resolver on `main`**; the Solid surface was removed (`solidOperationsRemoved.test.ts`, and #834 removed the Solid resolvers/SDL earlier). See the #500 data-access audit note at `tagResolver.ts:4-13`. Any production rows are legacy.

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

### PolicyNoticeSend Model — ✅ runtime-active (added 2026-12-29, #977)

**File:** `prisma/schema/user.prisma:112-125`
**Collection:** `policy_notice_sends`

**Purpose:** record that the one-time email about the new Terms of Service and Privacy Notice has been sent to a member. Added by #977 (merged 2026-12-24) and used by `pnpm policy:notice` (`scripts/policy-notice.ts`).

**Fields:**
- `noticeId` (String) — names the notice; this one is `terms-privacy-2026-12-25` (`policyNotice.ts:27`). A later notice gets its own id
- `userId` (plain id, required) — **the member. No Prisma `@relation` to User**
- `status` (`PolicyNoticeSendStatus`, `enums.prisma:110-114`: `pending` | `sent` | `failed`, default `pending`)
- `error` (String?) — the failure reason, already passed through `redactEmailAddresses` and trimmed to one short line (`policyNotice.ts:179-187`)
- `createdAt`, `updatedAt`
- `@@unique([noticeId, userId])`, mapped `policy_notice_sends`

**Deletion-inventory fields (2026-12-29):**
- **Owner:** the platform (proof that a legal notice was delivered to a member); each row is *about* a member
- **Identifier/reference:** `userId` — a plain id, **one row per member per notice**, unique on `(noticeId, userId)`. **No email address is stored**: the schema comment says "The row is written before the email goes out, so a rerun never emails anyone twice. No address is stored." (`user.prisma:112-113`) and the recipient list is held in memory only (`types/policyNotice.ts:7-10`)
- **Provenance:** ✅ runtime — `runPolicyNotice` writes the audience's rows before and after each send (`policyNotice.ts:231-…`). Audience: every **finished, non-disabled account with a valid address, once per address**; members who joined under the new Terms are left out, as are disabled accounts, and a second account sharing an address gets no second copy (`:150-177`). A row left `pending` means a send started and never finished — reported, **not retried**, so nobody can get a second copy (`:5-9`). Senders go through `policyNoticeSender` (`:189-223`, the `sgMail.send` at `:210-218`, reply-to `admin@quote.vote`). Members are read **raw** so a null legacy email doesn't stop the run (#980).
- **Visibility:** ✅ **not exposed through GraphQL at all** — no query, mutation or field returns `policy_notice_sends`; reports carry counts and account ids only, never addresses (`policyNotice.ts:11`, `types/policyNotice.ts:40-54`). Operator-only, via `pnpm policy:notice`.
- **Retention basis:** none defined — **no expiry and no purge path exist.** One row per member per notice persists indefinitely and is **not** covered by `disableUser` or by `pnpm users:erase-reputation`. Required outcome: decide whether these rows survive account deletion (they are evidence of notice delivery, which is itself a candidate lawful basis) and, if so, whether they are disassociated from the account id.

**Current deletion behavior:**
- ❌ No deletion mechanism — rows persist indefinitely, including for accounts closed by `disableUser`
- ✅ `userId` is a plain id with no `@relation`, so a hard delete of the `users` document is **not blocked** and the row simply keeps a dangling id

**Policy requirement:**
- D8/D7-adjacent: this is a delivery record for a published legal notice, not member content — a candidate for minimal retention, disassociated if retained
- The published Privacy Notice does not mention `policy_notice_sends` explicitly

**Gaps:**
1. No expiry, no purge, no deletion path
2. No decision on whether notice-delivery proof survives account deletion, and if so whether it stays keyed by `userId`

**Unknowns:**
- How long proof of notice delivery must be kept (legal review)
- Whether a future notice's rows should be handled the same way

---

### Domain, Creator, Content Models

**File:** `prisma/schema/content.prisma`
**Collections:** `domains`, `creators`, `contents`

**Purpose:** External content references (legacy; ~~Solid pods, etc.~~ — the Solid integration has been removed from the repository)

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

2. **Hard-delete mutations and edge removals (corrected 2026-12-29):**
   - Reaction: `deleteActionReaction` — owner-only, hard-deletes the row (`reactionResolver.ts:130-149`)
   - Buddy edge: `removeBuddy` — hard-deletes the relationship for the caller's pair (`buddyResolver.ts:201-212`, delete at `:207`); `declineBuddy` — hard-deletes a pending request addressed to the caller (`:189-200`, delete at `:195`)
   - Block edge: `unblockUser` — hard-deletes the caller's block row (`userBlockResolver.ts:55-65`, delete at `:61`); `blockUser` also deletes the pair's **pending buddy requests** (`:42-44`)
   - Ephemeral rows: typing indicators cleared on message send (`chatResolver.ts:391`) and room exit (`typingResolver.ts:107`); `createRoomOnce` deletes a duplicate room it just created (`messages.ts:79-82`)

3. **Operator-run erasure scripts (added 2026-12-29 — these are the only things on `main` that erase anything about a member beyond a single interaction):**
   - `pnpm users:erase-reputation <accountId> [--write]` (#944) — deletes the account's stored `userreputations` rows, unsets the embedded `reputation`, and unlinks/clears addresses on invites (`scripts/erase-account-reputation.ts`, `app/data/utils/reputationErasure.ts`)
   - `pnpm chat:clear-public-reads [--write]` (#949, for #943) — empties `readBy`/`readByDetailed` on post-chat messages after saving each reader's position (`scripts/clear-public-read-receipts.ts`, `app/data/utils/publicReadReceipts.ts`)

4. **Tombstone text:**
   - Message: `DELETED_MESSAGE_TEXT = 'Message deleted by its author'` (`messageWrites.ts:14`) — applied to post-chat messages only

5. **Authorization checks (corrected 2026-12-29 — most of these are *not* author-only):**
   - **Author-only:** `deleteMessage` (post-chat only; DMs refused — `chatResolver.ts:440-441`), `deleteActionReaction` (`reactionResolver.ts:141-145`), `removeNotification` (recipient-only, `notificationResolver.ts:107-111`), `removeBuddy`/`declineBuddy` and `unblockUser` (caller-scoped edge removals, above)
   - **Author-or-admin:** `deleteComment` (`commentResolver.ts:168,182`), `deleteQuote` (`quoteResolver.ts:143,157`), `deleteVote` (`voteResolver.ts:482,496`)
   - **Author, admin, or moderator-on-a-reported-post:** `deletePost` (`postsResolver.ts:37-70,594-599`), which also writes a `content_removed` `StaffAction` when the post is someone else's (`:607-616`)

6. **Account closure (live in 2.0 — added 2026-12-29):**
   - Member emails `admin@quote.vote` from the address on the account, per the published Privacy Notice, which promises a manual process, a confirmation email stating what was deleted and what remains, and a reply **within 30 days** (`quotevote-frontend/src/app/privacy/page.tsx:567-592`, live since #970)
   - Staff call `disableUser` (`userResolver.ts:1288-1323`), which **only** sets `accountStatus: 'disabled'` and writes a `user_disabled` `StaffAction` row (`:1316-1321`)
   - #978 reworded the sign-in reply for exactly this case, and moved the check **after** the password match so only the owner learns it is closed (`authentication.ts:272-286`)
   - Access is revoked immediately on HTTP (`context.ts:124-126`) and within 60 s on subscriptions (`subscriptions.ts:95-127`)
   - **Nothing else is removed** — see the User model section for the full list of what a closed account still keeps

### What Does NOT Exist

1. ❌ **No self-service or in-app account deletion workflow** — there is no deletion mutation in the SDL, and the settings "Delete account" row is shown but turned off (`SettingsPageClient.tsx:37,181-195`). A **manual** email workflow *is* live (above, item 6); what does not exist is an automated or member-initiated one, and any path that removes more than the `disabled` status
2. ❌ **No "Deleted member" disassociation**
3. ❌ **No email verification link flow**
4. ❌ **No deletion-specific session revocation** (a *disabled* account is revoked, but no `deleted` state exists to revoke for)
5. ❌ **No automated deletion receipt email** (the Privacy Notice promises a manual confirmation email instead)
6. ❌ **No bulk deletion by userId** for the member's own content — the two operator scripts above cover reputation/invites and post-chat read receipts only
7. ❌ **No read-only enforcement for deleted post chats** — partly addressed: a deleted post's chat is closed to **new** messages (`assertPostChatOpen`, `messageWrites.ts:38-…`), but there is no read-only *flag* and no rule keyed on a deleted account
8. ❌ **No DM room read-only enforcement**
9. ❌ **No automated social graph cleanup** (member-initiated edge removal exists per relationship — above, item 2 — but nothing removes a departing account's edges)
10. ❌ **No moderation evidence hold workflow** — and, per #576's 2026-12-25 launch scope update, none is required for v2.0's manual process; the 14/30-day limits are future design criteria for credible serious-misconduct/safety reports only
11. ❌ **No D9 identifier lifecycle** — former usernames are not reserved, and freshly verified email reuse must create a new internal identity with no inherited history
12. ✅ **(resolved on current `main`)** ~~No write path sets `accountStatus: 'disabled'`~~ — `disableUser`/`enableUser` exist, moderator-or-admin gated with staff protections and `StaffAction` audit logging (`userResolver.ts:1288-1355`); enforcement covers HTTP (immediate) and subscriptions (≤60 s). **`disabled` is no longer moderation-only:** since #978 it is also the state a member's emailed closure/deletion request produces. What still does **not** exist: any `deleted`/permanently-deleted state (D1) and any member-initiated deletion path
13. ❌ **No cleanup of a deleted member's IDs from interaction arrays on other members' content** — `Post.bookmarkedBy` is runtime-written but **no longer publicly exposed** (#872) and `Post.reportedBy` is staff-gated (#846); `approvedBy`/`rejectedBy`/`votedBy` remain public; in every case no bulk strip by userId exists anywhere. The `activities` rows and vote notifications that attribute a member's votes also survive (see the Vote, Activity and Notification sections)
14. ❌ **No reservation of former usernames** — D9 policy is decided (#576), but `usernames.ts` implements only normalization + case-insensitive uniqueness against *current* accounts; a renamed or deleted account's former username becomes reusable immediately (re-verified 2026-12-29, `usernames.ts:1-29`)

### GraphQL Visibility — Cross-Cutting Findings (verified 2026-11-30; corrected 2026-12-29)

Method: SDL/resolver/auth-gate mapping of all **26** user-referencing models against `PUBLIC_QUERIES` (`requireAuth.ts:15-41`), the per-resolver auth helpers, and the schema build path (`schema.ts:27-61` — the domain-type field resolvers are registered first, `:29-31`). Per-model results are recorded in each section above.

**1. Raw user-ID arrays readable without authentication** (revalidated 2026-12-01; corrected 2026-12-29). The following expose member IDs (current or, after a deletion, stale) to unauthenticated clients through public queries:

- `Post.userId`, `Post.approvedBy/rejectedBy/votedBy` (all public post queries; `app/data/types/Post.ts:30,53-64`) — ❗ **`Post.reportedBy` was removed from this list by #846** (moderator-gated, others see only themselves, `postsResolver.ts:287-296`) and ❗ **`Post.bookmarkedBy` was removed from this list by #872** (viewer-only, `postsResolver.ts:298-306`). Both arrays still store the ids; they are no longer *readable* by other members.
- `Comment.userId`, `Quote.quoter` (via public `post`/`user` queries)
- `Reaction.userId` (`messageReactions`, `actionReactions`)
- `Message.readBy/readByDetailed` — ❗ **removed from this list by #876 (closed #852):** every post-chat read goes through `withoutReads`, which empties both fields (`commentsQuotes.ts:163-169`). **Residual:** rows written before #943 are still stored, the SDL fields still return whatever is on the record (`app/data/types/Message.ts:70-74`), and `pnpm chat:clear-public-reads --write` is the tool that empties them. **DM rooms** still write and return read receipts, but they are membership-gated, not public.
- `MessageRoom.users` (post-room membership via `post { messageRoom { users } }`, `resolvers/utils/posts.ts:238`)
- `Activity.userId` (`activities(user_id:)` public per-user feed, `activityResolver.ts:63-146`) — and, through `content`, the direction and post title of each vote (see the Activity section)
- `Tag.creatorId/adminIds/allowedUserIds` (`tag`/`tags`)
- `User._followersId/_followingId` (included in `PUBLIC_USER_SELECT`)

**2. Email-address exposure paths** (revalidated 2026-12-29 — the role system has three staff roles, `admin`/`isModerator`/`isInviteApprover`, enforced via `requireRole`).

| Path | Gate | Evidence |
|---|---|---|
| `getBotReportedUsers` | **moderator-or-admin** | select includes `email` (`BOT_REPORTED_USER_SELECT`, `userResolver.ts:227-238,449-478`) |
| `userInviteRequests` | **inviteApprover** (admin passes every role check) | returns request emails (`userInviteResolver.ts:316-342`) |
| `getUserInvites` | own invites (admins: anyone's) | returns invite emails (`userInviteResolver.ts:348-396`) |
| `verifyInviteSignupToken`, `verifyUserPasswordResetToken` | public, single-use token | token holder sees the invited/reset account's email/username |
| Public `user`/`searchUser` queries | public | ✅ sanitized — `PUBLIC_USER_SELECT` omits email |

❗ **`getRoster { buddy { email } }` has been removed from this table** — the query no longer exists (#900 closed #851; `rosterResolver.ts` deleted, no `getRoster` in the SDL, `__tests__/unit/getRosterRemoved.test.ts`).

Note on nested relation resolution — **corrected 2026-12-29:** ~~the nested Mongoose "fallback" field resolvers in `app/data/types/*.ts` are dropped when the schema is built (#842)~~ — **that defect was fixed on 2026-12-04.** `domainTypeDefs` is still printed to SDL, but `app/data/schema.ts:29-31` now registers `fieldResolvers` first (`app/data/resolvers/fieldResolvers.ts`), which puts back the resolvers the schema needs: type-file resolvers that don't touch the database or already read through Prisma (`KEPT_FROM_TYPE_FILES`), plus relations rewritten against Prisma (`PRISMA_FIELD_RESOLVERS`). So `post { creator { … } }`, `post { votes { user { … } } }`, `message { user { … } }`, `vote { user { … } }` and `user { posts { … } }` **do** resolve. They read users through `PUBLIC_USER_SELECT` (`fieldResolvers.ts:94-103`), which **omits `email`**, so chains like `post { votes { user { email } } }` resolve `null` because the select has no email — **not** because the resolver is missing. `User.rosters`/`Tag.rosters` are not SDL fields at all any more, and there is no full-document user read left in the API.

**3. ~~Dead SDL operations (declared, no resolver → null)~~ — resolved 2026-12-29.** The six resolver-less operations were **removed from the SDL by #841/#866 on 2026-12-04**: `postMessageRoom`, `getUserReputation`, `searchContent`, `searchCreator`, `recalculateReputation`, `clearPresence` (plus the now-unused `Content`/`Creator` types, and `clearPresence`'s declaration). `getRoster` was removed separately by #900. A schema test now **fails when a root field has no resolver** (`__tests__/unit/schema.test.ts:149-175`), so the class of defect is closed. The 2026-11-30 "additionally dead" list (`addVote`/`deleteVote`, `followUser`, `disableUser`/`enableUser`, `createTag`, `reportUser`, `getUserInvites`) had already been resolved on 2026-12-01 — all have resolvers now. (#834 additionally removed the Solid resolvers/SDL entirely.)

**4. Approve/Reject framing (reviewer-corrected 2026-12-01).** ~~`approvePost`/`rejectPost` lack `requireAdmin`~~ — **intended behavior, not a gap:** Approve/Reject are member-facing post-level voting actions (they move the post's score; passage votes do not). The code correctly enforces authenticated + actor-match (`assertActorMatches`, `postsResolver.ts:639,680`). Residual nit: the SDL comments still say "admin only" (`mutation_definition.ts:10-13`) — stale text, minor doc fix.

**5. Staff/role system (2026-12-01; re-verified 2026-12-29).** Three roles as **User flags** (`admin`, `isModerator`, `isInviteApprover`), enforced via `requireRole`/`hasRole` with admin passing every check (`requireRole.ts`); staff actions are append-only audited (`StaffAction`, now including `content_removed`); staff identity (`isModerator`/`isInviteApprover`) is visible only to self and admins (`staffResolver.ts:250-263`). Role changes go through `setUserRoles` (`staffResolver.ts:150-200`). Every former "admin-gated" claim in this document is now role-gated as noted per model.

**Password:** no GraphQL field exposes it anywhere; only the REST auth handlers read it. ✅ **(#845)** password changes via `updateUser` require the current password, rate-limited per member (`confirmCurrentPassword`, `userResolver.ts:165-188`); ~~email changes~~ are **refused outright** since #957 (`userResolver.ts:834-844`) — corrected 2026-12-29.

---

## Policy Mapping Matrix

| Model | D1 Lifecycle | D2 Authorization | D3 Contributions | D4 Post/Chat | D5 DMs | D6 Social | D7 Moderation | D8 Fulfillment | D9 Identifiers |
|-------|--------------|------------------|------------------|--------------|--------|-----------|---------------|----------------|----------------|
| User | ❌ No deleted status; closure is `disabled` — used for moderation **and**, since #978, for emailed closure/deletion requests (manual path, reversible via `enableUser`) | ❌ No self-service workflow; ✅ manual email process live (Privacy Notice, 30-day reply) | N/A | N/A | N/A | N/A | N/A | ❌ No automated receipt (manual confirmation email promised) | ❌ No reservation **implementation** (D9 policy decided) |
| TermsAcceptance | ❓ Retention? (published notice says retained to document acceptance) | N/A | N/A | N/A | N/A | N/A | ❓ Legal hold? | ❌ No verification | N/A |
| Post | ❌ No disassociation | ❌ No bulk delete (staff can remove a reported post) | ❌ No "Deleted member" | ❌ No permalink | N/A | N/A | ❓ Evidence limits only for credible serious-misconduct/safety reports; no hold workflow | ❌ No verification | N/A |
| Comment | ❌ No disassociation | ❌ No bulk delete (admin delete exists) | ❌ No "Deleted member" | ❌ No tombstone | N/A | N/A | ❓ As Post | ❌ No verification | N/A |
| Quote | ❌ No disassociation | ❌ No bulk delete (admin delete exists) | ❌ No "Deleted member" | ❌ No source check | N/A | N/A | ❓ As Post | ❌ No verification | N/A |
| Vote | ❌ No disassociation | ✅ addVote/deleteVote exist (no bulk-by-user) | ❌ Attribution remains in votes, **activities** (public feed) and **notifications** (`userIdBy`); withdrawal ✅ implemented but removes neither | ✅ Withdrawal after post closure permitted | N/A | N/A | ❓ As Post | ❌ No verification | N/A |
| VoteLog | ❓ Retention? (⚠️ legacy, never written) | N/A | N/A | N/A | N/A | N/A | ❓ Financial? (claim is weak) | ❌ No verification | N/A |
| Reaction | ❌ No disassociation | ❌ No bulk delete (owner hard-delete exists) | ❌ Attribution remains | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Message | ❌ No disassociation | ❌ No bulk delete | ❌ No "Deleted member" | ✅ Tombstone exists | ❌ No read-only | N/A | ❓ As Post | ❌ No verification | N/A |
| DirectMessage | ⚠️ Dead (not in runtime) | N/A | N/A | N/A | N/A (dead) | N/A | N/A | N/A | N/A |
| MessageRoom | ❌ No user removal | N/A | N/A | ❌ No read-only | ❌ No read-only | ❌ DM survives | N/A | ❌ No verification | N/A |
| Notification | ❌ No disassociation | N/A | ❌ Attribution remains (`userIdBy` = voter for vote notifications) | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Activity | ❌ No disassociation | N/A | ❌ Attribution remains — public per-user feed, incl. vote direction | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Roster | ❌ No removal path; ⚠️ legacy rows remain | N/A | N/A | N/A | N/A | ❌ No cleanup | N/A | ❌ No verification | N/A |
| BuddyRelationship | ❌ No removal on account deletion (member-initiated `removeBuddy`/`declineBuddy` exist) | N/A | N/A | N/A | N/A | ❌ No cleanup | N/A | ❌ No verification | N/A |
| UserBlock | ❌ No removal on account deletion (member-initiated `unblockUser` exists) | N/A | N/A | N/A | N/A | ❌ No cleanup | N/A | ❌ No verification | N/A |
| UserInvite | ❓ Retention? (published notice says retained for administration/abuse prevention) | N/A | N/A | N/A | N/A | N/A | N/A | ❌ No verification — ✅ operator unlink script exists (#944) | N/A |
| UserReport | ✅ write path exists (`reportUser`); ❌ no hold — and none required for v2.0's manual process | N/A | N/A | N/A | N/A | N/A | ❓ 14/30-day limits only for credible serious-misconduct/safety reports; quarantine out of scope | ❌ No verification | N/A |
| BotReport | ❌ No hold | N/A | N/A | N/A | N/A | N/A | ❓ As UserReport | ❌ No verification | N/A |
| UserReputation | ⚠️ Operator erasure script deletes stored rows + embedded score (#944); on-the-fly calculation unchanged | N/A | N/A | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Tag | ❌ No user removal | N/A | N/A | N/A | N/A | ❌ No cleanup | N/A | ❌ No verification | N/A |
| Presence | ❌ No removal | N/A | N/A | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| Typing | ❌ No removal | N/A | N/A | N/A | N/A | N/A | N/A | ❌ No verification | N/A |
| StaffAction | ❓ Audit-log retention (append-only; incl. `user_disabled` and `content_removed`; no `@relation` to User) | N/A | N/A | N/A | N/A | N/A | ❓ Retention basis with D7 (limits apply only to credible serious-misconduct/safety reports) | ❌ No verification | N/A |
| PolicyNoticeSend | ❓ Notice-delivery proof: retain, disassociate or delete? (one row per member per notice, no expiry, no `@relation`) | N/A | N/A | N/A | N/A | N/A | N/A | ✅ Written before each notice email — but no deletion path | N/A |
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
| **Authorization** (fresh auth, server-trusted target, 30-min single-use link, invalidation, cancellation, access revocation) | `02-authorization-security-assessment.md` (→ #818); User/TermsAcceptance sections here | No self-service deletion flow exists; auth is stateless JWT, but **(revalidated 2026-12-01)** disabled accounts are now revoked immediately on HTTP and ≤60 s on subscriptions (#835) — a moderation-triggered revocation precedent exists, and since #978 the same revocation applies to accounts closed on an emailed deletion request; password-reset link remains the closest single-use-link precedent (`authentication.ts:128-178`); password changes require the current password (#845) and email changes are refused (#957) | #821 |
| **Completion** (idempotent retries, verified completion, receipt after verification only) | `03-deletion-state-machine.md` (→ #819) | Nothing to verify — no workflow, no ledger, no receipt exists | #821 |
| **Public content** (disassociation, tombstones, chronological chat, quote survival, closed-post engagement rules) | Post/Comment/Quote/Message/MessageRoom sections here | No "Deleted member" attribution; no permalink placeholder; no read-only enforcement on any path; message tombstone exists; quotes survive as independent documents ✅ | #821 |
| **Votes** (no new votes on closed post, withdrawal reduces totals, aggregates preserved, attribution removed) | Vote section here (revalidated 2026-12-01, extended 2026-12-29) | ✅ casting and withdrawal implemented (`voteResolver.ts`; withdrawal reduces totals transactionally and is permitted after post closure, D4-aligned); ❌ account-level attribution severance absent — votes remain publicly attributable to the account, **and `addVote` also writes an `Activity` row in the public per-user feed and a `Notification` naming the voter, neither of which `deleteVote` removes** | #821 |
| **DMs** (no unsend/hide; read-only history with "Deleted member"; subscriptions gated; late reporting possible) | Message/MessageRoom sections here | No unsend/delete/hide for DMs ✅ matches D5 default; no read-only or "Deleted member" mechanism; **(revalidated 2026-12-01)** subscriptions are now gated (room membership asserted; disabled accounts refused and killed ≤60 s) — the remaining gap is the missing D1 deleted-account state | #821 |
| **Social graph** (edges and pending requests removed; counts/notifications corrected; no inheritance) | BuddyRelationship/UserBlock/Roster/User-array sections here | No bulk cleanup path exists for a departing account; denormalized `User` arrays complicate removal; **member-initiated single-edge removal does exist** (`removeBuddy`/`declineBuddy`, `unblockUser` — hard deletes); **(revalidated 2026-12-29)** `getRoster` is gone (#900) so the legacy roster rows have no API surface, but the rows remain | #821 |
| **Moderation** (incident-only hold, 14-day preliminary screening from trusted server UTC `authorizedAt`, 30-day qualified-evidence max inclusive, late reports, restore non-reset, quarantine) | UserReport/BotReport sections here; **#576's 2026-12-25 launch scope update** (supersedes the 2026-12-16 amendment wording where they differ) | **(2026-12-29)** v2.0 closes accounts manually by email, and **no hold workflow exists or is required for that process**. The 14-day screening and 30-day maximum are **design criteria for future incident-evidence handling, limited to credible reports of serious misconduct or safety issues**, with the evidence removed when the review ends. The write path for reports exists (`reportUser`); there is still no hold, screening, purge or evidence-isolation infrastructure. **Quarantine is out of release and current implementation scope — historical context only** | #821 |
| **Identifiers** (handles reserved, email reuse = new identity, inert old links) | User section here; D9 policy **already established** (reviewer-confirmed) | No username reservation **implementation**: `usernames.ts` checks only current owners — a renamed or deleted account's former username is reusable immediately; old profile URLs resolve to live profiles | #821 |
| **Infrastructure and exceptions** (search, caches, logs, processors, indexes, backups, restoration, legal holds inventoried; behavior validated **or explicitly marked unverified**) | "Infrastructure and Derived Stores" + "Verified External Processors" sections here | Search/caches **verified absent** (closed); logs verified winston-only with recipient addresses redacted (#858) — raw database errors can still carry an address (`maskDatabaseErrors.ts:21-31`); SendGrid verified as the sole processor, now with four member-facing call sites plus the backup-failure alert; **backups are verified present in-repo** (#870) — scheduled encrypted job, 14-day default pruning, restore command that targets a separate database. Still open as ops questions: deployed schedule, effective keep period, archive storage location, restore-test cadence, deletion-replay policy, and SendGrid delivery-log retention | #821 (where applicable) |
| **Rights and disclosures** (no blanket anonymization/GDPR claims; only verified outcomes public) | → #820 (retention/GDPR) and #822 (privacy notice) | Not this deliverable's scope; this inventory supplies the per-model retention-basis inputs both require. The Privacy Notice and Terms have been **published since 2026-12-25** (#970), so disclosure claims can now be checked against live copy | #820/#822 |

**AC3 verdict (updated 2026-12-29):** every checklist bullet is either mapped to a verified current-behavior baseline above or explicitly routed to its owning sub-issue. No bullet claims implementation. The items still marked unverified are narrowed to **operations settings that code cannot answer**: the deployed backup schedule, the effective keep period, the archive storage location, restore-test cadence, deletion replay against restored backups, and SendGrid delivery-log retention — each of which now has a named in-repo mechanism to verify against, per the checklist's own "validated or explicitly marked unverified" standard.

---

## Gaps and Unknowns

### Critical Gaps (Blocking Stage B)

1. **Account deletion workflow (D2):**
   - Fresh authentication check
   - Consequence disclosure
   - Email verification link (30-min TTL, single-use)
   - Session revocation
   - Deletion receipt email
   - **Note (2026-12-29):** the *manual* substitute for all five is live — the member emails `admin@quote.vote` and staff close the account with `disableUser` (see "What Exists" item 6). The gap is the automated flow, plus the fact that the manual one removes nothing beyond the `disabled` status.

2. **"Deleted member" disassociation (D3, D4, D5):**
   - User attribution replacement in Post, Comment, Quote, Vote, Message
   - Aggregate vote preservation
   - Voter-to-account link severance — **in three places, not one**: the `votes` rows, the `activities` rows (public feed) and the `notifications` rows (`userIdBy`)

3. **Read-only enforcement (D4, D5):**
   - Post-chat read-only after post deletion
   - DM room read-only after account deletion
   - Subscription/query gating

4. **Social graph cleanup (D6):**
   - Remove all Buddy/Follow/Block relationships
   - Cancel pending requests
   - Update counts and indexes

5. **Moderation evidence workflow (D7 — #576's 2026-12-25 launch scope update):**
   - v2.0 closes accounts and handles eligible deletion requests **manually, by email**; **no hold is required or implemented for that process**
   - For future incident-evidence design, and **only for credible reports of serious misconduct or safety issues**: a preliminary screening window of at most **14 days** from valid deletion authorization (trusted server UTC `authorizedAt`), and qualified-evidence retention of at most **30 days** from the same authorization inclusive of screening, erasing earlier when the purpose ends
   - Retain only the specific reported item and necessary context, restrict access, and **remove the evidence when the review ends**, subject to any applicable legal requirement. These limits are **design criteria until they are enforceable and verified**
   - Automatic purge where a limit applies; clocks never reset on retries, delayed completion, partial failures, late reports, moderator reopening or restore
   - Evidence isolation and audit trail; ordinary deletion/closure runs in parallel with no account-wide hold
   - **Author-deleted public-text quarantine is out of release and current implementation scope** — the earlier conditionally-approved proposal is historical context only and does not authorize implementation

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

4. **Backup retention (narrowed 2026-12-29 — the mechanism is now in the repo, #870):**
   - ✅ Verified in code: `pnpm db:backup` / `pnpm db:restore`, the scheduled job image, and pruning after `BACKUP_KEEP_DAYS` (default 14)
   - ❓ Still open, and answerable only by whoever runs production: the deployed schedule, the effective keep period, **where the archives are stored**, and whether restores are tested on a regular cadence
   - ❓ Whether a deletion must be replayed against restored backups before restored data returns to ordinary use — the issue requires it; nothing implements it

5. **"Deleted member" anonymization:**
   - Is disassociation sufficient for GDPR anonymization?
   - What about third-party copies and text content?

### Technical Unknowns

1. **Legacy model usage — ANSWERED (verified 2026-11-24; corrected 2026-12-29):**
   - `DirectMessage`: dead — no model/resolver/exposure/frontend usage
   - `Roster`: legacy — **no GraphQL read path and no write path since #900 removed `getRoster`** (2026-12-10); zero runtime writes; operator-only backfill/rollback scripts exist; the frontend has read no rosters since #582. **The rows themselves remain.**
   - `UserReport`: write path exists (`reportUser` resolver; revalidated 2026-12-01) — no D7 hold/screening/purge workflow exists, and per the 2026-12-25 launch scope update none is required for v2.0's manual process; quarantine is out of scope
   - `Tag`: **runtime-writable** — `createTag` has a resolver (`tagResolver.ts:187`) — corrected 2026-12-29; it is **not** "never written"
   - `VoteLog` / `UserReputation` / `Collection`: never written by the current backend (legacy data). Note that `pnpm users:erase-reputation` **deletes** `userreputations` rows, which is a removal path, not a write path.
   - `PolicyNoticeSend`: **runtime-active** (#977) — one row per member per notice, no expiry, no deletion path (added 2026-12-29)
   - Remaining: whether legacy documents exist in the production collections (founder/infra to confirm)

2. **Json field shapes — ANSWERED 2026-12-29:**
   - `Post.votedBy`: legacy posts hold plain ids, current writes hold `{ type, userId }` objects; both are read through `normalizeVotedBy` (`post.prisma:16-18`, `postPrismaMapper.ts:116-127`). **The new shape is written** by `updatePostCounts` (`voteResolver.ts:195-260`).

3. **Denormalized arrays:**
   - How to handle `User.followingIds/followerIds/blockedUserIds`?
   - How to handle `MessageRoom.userIds`?
   - How to handle `Message.readBy/readByDetailed/deliveredTo`? — for post rooms, **answered**: `pnpm chat:clear-public-reads --write` empties the first two (#949); DM rooms still hold them

4. **Subscription gating:**
   - How to prevent sending messages to deleted account?
   - How to prevent notifications to/from deleted account?

5. **Search and indexes — ANSWERED (verified 2026-11-30, #817; corrected 2026-12-29):**
   - ~~How to handle search indexes after account deletion?~~ **No search index or cache store exists in the runtime** (verified absent; see "Infrastructure and Derived Stores — Verified Findings"). Nothing to purge or reindex.
   - ~~How to handle cached names and profile data?~~ **No persistent client cache** (Apollo `InMemoryCache` only, no cache-persist/service worker). Cached names re-fetch after reload. Denormalized *database* copies (`Message.userName`, `User` arrays) persist until updated — covered in their model sections. Logs: winston-only local files; no per-user operation logging in practice; ~~recipient emails appear in `combined.log` at debug level~~ — **closed by #858 (closed #854):** the mail helper logs the email *kind* and a redacted subject, never the recipient address (`send-grid-mail.ts:91-116,225-228`). **Residual:** a raw database error logged by `formatGraphQLError` can still quote an email from the failing query (`maskDatabaseErrors.ts:21-31`).

---

## Dependencies and Cross-References

### Models with Circular Dependencies

- **User ↔ User:** followingIds, followerIds, blockedUserIds (denormalized)
- **MessageRoom ↔ User:** userIds array (participants)
- **Message ↔ Message:** readBy, deliveredTo arrays (read receipts)

### Models with Hard Foreign Keys (Prisma Relations)

These **22** models declare a Prisma `@relation` to User, so a hard delete of the `users` document is blocked by them unless the rows are removed first:
- Post, Comment, Quote, Vote, VoteLog, Reaction
- Message, DirectMessage, Notification, Activity
- Roster, BuddyRelationship, UserBlock, UserInvite
- UserReport, BotReport, UserReputation
- Tag, Presence, Typing, Collection, **TermsAcceptance**

**Not in this list, because they hold plain ids with no Prisma `@relation` to User** — a hard delete of the `users` document is **not blocked** by them, and they are **not cascaded** either, so the rows are left holding a dangling id: **`MessageRoom`** (`userIds String[]`, `messaging.prisma:58-83`), **`StaffAction`** (`actorId`, `targetId`, `user.prisma:97-110`) and **`PolicyNoticeSend`** (`userId`, `user.prisma:114-125`). The same is true of `UserInvite.acceptedById`, which unlike `invitedById` has no declared relation (`social.prisma:60-63,72`).

### Models with Soft References (Json/Arrays)

These models contain user IDs but no Prisma relations:
- Post.votedBy (Json)
- Post.approvedBy/rejectedBy/reportedBy/bookmarkedBy (String[])
- MessageRoom.userIds (String[])
- Message.readBy/readByDetailed/deliveredTo (String[]/composite)
- User.followingIds/followerIds/blockedUserIds (String[])
- User.memberOfTags (String[], mapped `memberOfGroups`); User.favorited, User.settings (Json)
- Tag.adminIds/allowedUserIds (String[])
- StaffAction.actorId/targetId (plain ids)
- PolicyNoticeSend.userId (plain id)
- UserInvite.acceptedById (plain id, mapped `acceptedBy`) — no declared relation, unlike `invitedById` (`social.prisma:60-63,72`)
- Post.bookmarkedBy/approvedBy/rejectedBy/reportedBy (String[] — see Post model section, verified 2026-11-30)

---

## Infrastructure and Derived Stores — Verified Findings

Added 2026-11-30 (issue #817 scope: "caches/indexes/logs/backups"). Method: repo-wide grep of `quotevote-backend/` and `quotevote-frontend/` for cache, search-index, log-transport, and backup infrastructure; every finding below is **verified absent/present in code**, replacing the former open questions in "Technical Unknowns" item 5.

### Search indexes — ✅ verified absent

No search-index infrastructure exists in the runtime: no Elasticsearch, Meilisearch, Solr, Algolia, or Mongo text-search integration is imported or configured anywhere in `quotevote-backend/app/`. The only matches for "Redis/search/cache" are an **env stub** (`app/types/environment.ts:39-43`, `REDIS_URL/HOST/PORT/PASSWORD` — read by nothing, and no Redis client in `package.json`) and a former code comment about Redis in the Solid OIDC state store — **the Solid surface and `app/data/resolvers/solidResolvers.ts` have since been removed from the repository** (`solidOperationsRemoved.test.ts`, re-verified 2026-12-29). **Policy outcome:** there is no search index to purge or reindex after account deletion; D4's "notification previews, search/indexes" concern is **not applicable to the current stack** — re-verify before Stage B if a search feature lands.

### Cache stores — ✅ verified absent (server); in-memory only (client)

- **Server:** no server-side cache layer exists (no Redis client, no in-memory LRU, no CDN cache configuration in-repo).
- **Client:** Apollo Client uses an `InMemoryCache` only (`quotevote-frontend/src/lib/apollo/apollo-client.ts:412`); **no** `apollo3-cache-persist`, no service worker/workbox (repo-wide grep of `package.json` and `src/lib/apollo/`). Cached profile/DM names live only until page reload, then re-fetched from the server. Access/refresh tokens are held in `localStorage` (auth link, `apollo-client.ts:55-…`) — **credential remnants on the deleted member's own device**, covered by the D8 receipt wording rather than a server operation.
- **Derived view-layer caches (`Message.userName`, `User` denormalized arrays):** these are *database* denormalizations, not cache stores — they persist until explicitly updated and are covered in their model sections.

### Logs — ✅ verified winston-only; recipient addresses redacted (rewritten 2026-12-29)

- **Morgan is NOT wired.** The umbrella docs (and this repo's CLAUDE.md) describe "Winston + Morgan", but `morgan` is **neither in `package.json` nor referenced anywhere in `app/`** — HTTP requests are not logged. The Morgan `stream` export (`app/data/utils/logger.ts:84-89`) is dead code.
- **Winston writes two local files** — `error.log` and `combined.log` (`logger.ts:53-58`) — with **no rotation, retention, or shipper configured in-repo**. Log retention on the host is an ops unknown (see the infra questionnaire).
- **No GraphQL operation logging in practice:** the structured helpers (`logGraphQLOperation`, `logGraphQLError`, `logGraphQLContext`, `logger.ts:112-178`) are **defined but never called** anywhere in `app/` — so user IDs, GraphQL variables, IPs and user agents are not routinely written to logs.
- ✅ **The recipient-address finding is closed** (#858, closed #854). ~~`sendGridEmail` debug-logs the recipient's email address~~ — `sendGridEmail` now logs the email **kind** and a **redacted** subject (`emailLogFields`, `send-grid-mail.ts:110-116,225-228`), redacts any address quoted back in a provider error or stack (`:119-125,245,254-259`), and the policy-notice path redacts its failure reasons the same way (`policyNotice.ts:179-187`). `login`/`authenticate` no longer log the username either, since members can sign in with their email (`authentication.ts:357-358`).
- ❗ **Residual PII-in-log path (verified 2026-12-29):** `formatGraphQLError` logs the **raw database error message** when a Prisma error escapes a resolver, and a Prisma message can quote the failing query — including an email address. Redaction covers the mail helper only, not this path (`maskDatabaseErrors.ts:21-31`). Disclose rather than claim absence.
- Resolver-level `logger.warn/error` calls carry error metadata only (spot-checked `activityResolver.ts`, `commentResolver.ts`, `userInviteResolver.ts:118-122`); none were found to log message text or user IDs. `maskDatabaseErrors.ts:28-31` is the exception noted above.
- **Policy outcome:** deletion does not require a log-purge operation for attribution (no per-user operation logs exist). Local log files may contain an email address **only** via the raw-database-error path above — record that in the D8 receipt/retention analysis; host log retention remains an ops question.

### MongoDB indexes — ✅ verified derived-only (revalidated 2026-12-01; extended 2026-12-29 with #971)

All user-referencing indexes are ordinary secondary indexes on the application collections (e.g. `@@index([userId])` on Activity, Message, MessageRoom participant/`lastActivity`, Notification `userId`/`userIdBy`, `@@index([userId, created])`; plus `terms_acceptances (userId)` and `staff_actions (createdAt)` from `prismaOnlyIndexes.ts:13-40`). New index-management utilities (`modelIndexes.ts`, `uniqueIndexes.ts`, `prismaOnlyIndexes.ts`, `dataCheck.ts`) create/verify **ordinary field indexes and schema-declared unique keys only** — no user-derived or content-derived structures. They are **derived structures that follow document updates automatically** — there is no separate index store to clean after account deletion. Denormalized-array index entries (`userIds`) update with the documents. Note for Stage B: unique keys like `terms_acceptances (userId, termsVersion)` and `policy_notice_sends (noticeId, userId)` can reject *re-created* records if old rows referencing a removed user id are left behind — the cleanup operation must delete, not orphan, such rows.

**What the index runner covers (#971, `app/data/utils/modelIndexRun.ts:1-17`):** the Mongoose models `Message`, `MessageRoom`, `Post`, `Presence`, `Roster`, `Typing`, `User` and `Vote`, plus the Prisma-only collections in `prismaOnlyIndexes.ts` — `buddyrelationships`, `directmessages`, `staff_actions`, `terms_acceptances` and `userblocks`. A test fails if a model drops out or if the list and `prisma/schema` disagree. `policy_notice_sends` has no Mongoose model and is not in `PRISMA_ONLY_INDEXES` (its only declared index is the unique `(noticeId, userId)`, which belongs to `pnpm db:unique-indexes`). **`docs/backend/model-indexes.md` records a real retention-relevant fact:** the existing `typings.expiresAt_1` index was built **without its TTL**, so typing records never expired; `pnpm db:model-indexes --apply` adds the TTL with `collMod` (no drop, no rebuild).

### Backups — ✅ verified present in-repo: scheduled encrypted job and restore command (rewritten 2026-12-29, #870/#902/#919)

~~No backup mechanism exists in the repository~~ — **no longer true.** #870 added a full backup/restore path, #902 added the commands with a restore check, and #919 added the scheduled job image. Verified on `main` `620de10a`:

- **`scripts/backup-job.sh`** — the command of `Dockerfile.backup`, a separate job image from the API. Each run takes **one** backup and exits, so **the platform's scheduler (cron) starts it**; `docs/deployment.md:162-180` documents it. Settings: `DATABASE_URL` (required), `BACKUP_PASSPHRASE` (required — a scheduled job never writes an unencrypted copy), `BACKUP_DIR` (default `/backups`, "mount storage that outlives the container here"), `BACKUP_KEEP_DAYS` (**default 14**), `BACKUP_ALERT_EMAILS` (optional).
- **`scripts/db-backup.ts`** (`pnpm db:backup [--out-dir <dir>] [--keep-days <n>]`) — runs MongoDB's own `mongodump` and writes, in the output directory: `quotevote-<database>-<time>.archive.gz`, the same archive **encrypted with AES-256-GCM** as `.archive.gz.enc` when `BACKUP_PASSPHRASE` is set (`encryptChunks`, `databaseBackup.ts:86-104`), a `.check.json` counts/index report from the data check, and a `.sha256` checksum. It never prints the connection string or the passphrase (the URI goes into a private 0600 config file, `toolConfig`/`withToolConfig`, `databaseBackup.ts:74-80`, `databaseBackupRun.ts:39-53`). A failed run exits 1 and, if `BACKUP_ALERT_EMAILS` is set, emails each maintainer separately (`backupAlert.ts:60-89`, one message per address so maintainers don't see each other's).
- **Pruning** — after a successful run, this database's own backups older than `keepDays` are removed (`expiredBackups`, `app/data/utils/databaseBackup.ts:58-72`: files matching `quotevote-<database>-*` and a known suffix whose mtime is older than `keepDays * 24h`). **Default 14 days** (`backup-job.sh`; `docs/deployment.md:177`). Pruning is scoped to one database's prefix and happens **only after a good run**.
- **`scripts/db-restore.ts`** (`RESTORE_DATABASE_URL=<empty database> pnpm db:restore --from <archive> [--drop-after]`) — restores into a **separate, empty database** and then re-runs the data check and compares it with the report taken at backup time. `checkRestoreTarget` refuses the live database (`DATABASE_URL`), refuses a target with the same name as the source database, and refuses a target that already has collections (`databaseBackup.ts:38-56`). Encrypted archives need `BACKUP_PASSPHRASE`; a wrong passphrase or a changed file makes the restore throw and delete the partial output. `--drop-after` removes the restored copy afterwards, for a restore test.
- **`app/data/utils/databaseBackup.ts`** — the plain-logic half (file names, suffixes, restore guard, pruning, encryption/decryption, checksums); `databaseBackupRun.ts` holds the parts that spawn `mongodump`/`mongorestore` or open a client. Documented end to end in `docs/deployment.md:129-190`, which also says "A backup counts as good only once a restore of it has passed" and recommends a `--drop-after` restore test on a regular schedule.

**Why this matters for deletion — the longest-lived copy of a deleted account:**
- A deleted member's data is present in **every archive taken before the deletion** and remains there until that archive is pruned, i.e. up to the effective `BACKUP_KEEP_DAYS` after it was written (14 days by default), or longer if archives are copied elsewhere.
- The restore command deliberately writes into a **separate database** and **never writes to the source**, so restoring cannot resurrect a live account by itself — but the restored copy does contain the deleted member, and **no deletion-replay mechanism exists** to apply a deletion request to a restored backup before it is used. #576 requires exactly that ("verify restored-backup deletion replay before restored data becomes available to ordinary application use"); nothing implements it.
- The published Privacy Notice's retention section says backups "may retain information until the applicable provider-managed backup expires or is overwritten" (`quotevote-frontend/src/app/privacy/page.tsx:551-556`). That wording describes provider-managed backups; it does not mention the in-repo job or its 14-day default. Flagged here as a factual difference between the code and the live copy for Deliverables 4 and 6 — **not** a recommendation to change published text.

**What remains an ops question (the only open items in this area):** where the archives are actually stored (the job image's `BACKUP_DIR` needs storage that outlives the container, and nothing in the repo records where that is), the **deployed schedule**, the **effective keep period** in production, and whether **restore tests** are run on a schedule. Everything else about backups is now verified from code.

---

## Verified External Processors

Added 2026-11-30 (#817 scope: "verified processors"; per #576, inspect processors **only where actual use/configuration is verified**). Exactly one external data processor is wired into the runtime.

### SendGrid (`@sendgrid/mail`) — ✅ verified in active use

- **What it is:** transactional email processor; API key from environment, dynamic templates (`app/data/utils/send-grid-mail.ts:8-14`, `173-287`). A mock base URL can be set for local use (`applySendGridMockBaseUrl`).
- **Verified call sites on `main` (re-enumerated 2026-12-29 — four member-facing paths plus one operational one):**
  1. **Invites and access approvals** — `userInviteResolver.ts:116` (the `trySend`/`sendQuietly` helpers at `:111-133` used by `sendUserInvite` at `:491-499` and by the investor form); `:656` (**access-request received** confirmation); `:740` (**invitation approved**, with the signup link); `:773` (**invitation declined**)
  2. **Investor contact** — contact-form forwarding to `TO_INVESTOR_EMAIL` (`userInviteResolver.ts:549-553`) — the visitor's address is in the body; unlike legacy it no longer creates a placeholder account
  3. **Password reset** — reset link to the verified account email (`userResolver.ts:643-657`, template `PASSWORD_RESET`)
  4. **One-time policy notice (#977)** — `app/data/utils/policyNotice.ts:189-223` (`policyNoticeSender`, the `sgMail.send` at `:210-218`). Sent to **every finished, non-disabled account with a valid address, once per address**, by `pnpm policy:notice` (`scripts/policy-notice.ts`); members who joined under the new Terms are excluded. Reply-to is `admin@quote.vote`. **This is the widest member-address egress in the system** — the recipient list is held in memory only and never written to the database (`types/policyNotice.ts:7-10`).
  5. **Operational, not a member address:** backup-failure alerts to the maintainers in `BACKUP_ALERT_EMAILS` (`app/data/utils/backupAlert.ts:58-89`, one message per address).
- **Personal data transmitted:** the **recipient email address**; for password reset, a **single-use JWT containing the user ID** plus the **username** in the reset URL (`userResolver.ts:636-641`; the token is bound to a fingerprint of the current password hash and expires in one hour, `authentication.ts:128-178`). For the policy notice: the address plus the notice text, which names no personal data. Nothing else about the account is sent — no profile data, no content.
- **Logging of these sends:** ✅ addresses are kept out of the application logs (#858) — see the "Logs" subsection above for the one residual path (`maskDatabaseErrors.ts:21-31`). `policy_notice_sends` stores **no address** (`user.prisma:112-113`).
- **D2 relevance (proposed, not implemented):** the password-reset flow (fresh single-use JWT + password-fingerprint binding + rate limit, verified in Deliverable 2) is the **existing precedent for the D2 30-minute deletion-confirmation link** — same transport, same template mechanism. The policy-notice sender is a second precedent for a bulk, idempotent, dry-run-first email job.
- **Visibility:** the processor sees email addresses and delivery metadata only.
- **Dependencies:** D2 (confirmation link + completion receipt must go through this same path); D8 (receipt email after verified completion).
- **Retention basis:** **unknown — provider-side.** SendGrid retains delivery/activity logs (opens, bounces, recipient addresses) for a provider-defined period not controlled by this codebase. **Flagged to the founder/infra questionnaire:** confirm account tier and log-retention setting; state the limitation in the D8 receipt. No other processors are verified. ~~Solid Pods are member-controlled storage, not a Quote.Vote processor~~ — **corrected 2026-12-29: the Solid integration has been removed from the repository entirely**, so there is nothing to classify. The Stripe surface was retired earlier (`chore/554-retire-stripe-surface`), though the legacy `User.plan` and `User.stripeCustomerId` fields remain in the schema with no runtime writer.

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
8. ✅ (2026-12-29, #984 review) Revalidate against `main` `620de10a`: replace the stale `getRoster`/bookmark/read-receipt/email-log write-ups with the fixes that landed (#900/#851, #872/#855, #876/#852, #949/#943, #858/#854); add `PolicyNoticeSend` and move the totals to 29 models / 26 user-referencing; add the missing member-pointing `User` and `UserInvite.acceptedById` fields; document the live manual closure path (`disableUser` + #978); document `addVote`'s Activity row and author notification and #991; rewrite the Backups section around #870's job; correct the staff/hard-delete authorization list; apply #576's 2026-12-25 D7 launch scope; and fix the internal contradictions (roster reads, `Tag` "never written", model count, `reacceptance` source value)

### Focused implementation follow-ups identified (revalidated 2026-12-29, per #817 AC2)

Not filed yet — to be raised as separate issues after Stage A review, except where noted. Verified, current-behavior findings (not deletion proposals). **Items 2, 3 and 5 from the 2026-12-01 list are now closed and are struck through below rather than deleted, so the trail stays readable.**

1. ~~Voting is non-functional~~ **RESOLVED on current `main`** (`voteResolver.ts`) — withdrawn from the candidates list after the 2026-12-01 revalidation
2. ~~**`getRoster` exposes buddies' emails** to any authenticated member querying it directly~~ — **CLOSED by #900 (closed #851).** `getRoster` is no longer in the SDL and `rosterResolver.ts` is deleted; `User.rosters`/`Tag.rosters` are no longer SDL fields either, and the frontend has read no rosters since #582 (`__tests__/unit/getRosterRemoved.test.ts` keeps the query out). **What remains:** the legacy `rosters` rows themselves, with no removal path (see the Roster section, and O4 as narrowed)
3. ~~**Public read-state exposure:** everyone's `readBy`/`readByDetailed` receipts in public post-chat history~~ — **CLOSED by #876 (closed #852) and #949 (closed #943).** Post-chat reads are stripped from every response (`withoutReads`, `commentsQuotes.ts:163-169`) and no longer recorded — one forward-only position per reader per discussion lives in `lastSeenMessages` (`postChatReads.ts:1-8`). **What remains:** rows written before #943 are still stored and the SDL fields still return whatever is on the record; `pnpm chat:clear-public-reads --write` empties them, and no evidence in the repo says it has been run in production. **DM rooms still write and return read receipts**, correctly, since they are membership-gated
4. **Presence reads are unscoped:** any authenticated member can read/subscribe to any other's presence. **Narrowed 2026-12-29:** reads are authenticated-only (not in `PUBLIC_QUERIES`), blocks hide presence in both directions, Invisible reads offline to everyone else (#853), and stale heartbeats read offline — but there is still no buddy check. **Also open:** `startPresenceCleanup` only *marks* rows offline, so presence rows persist indefinitely.
5. ~~**Recipient email addresses written to local log files** at debug level~~ — **CLOSED by #858 (closed #854).** `sendGridEmail` logs the email kind and a redacted subject, and redacts addresses in provider errors and stacks (`send-grid-mail.ts:91-125,225-228`). **Residual, and a smaller finding:** `formatGraphQLError` logs the raw database error message, which can quote an email from the failing query (`maskDatabaseErrors.ts:21-31`) — pair with a rotation policy and/or redaction there.
6. **Deleted-member IDs linger in interaction arrays** (`bookmarkedBy`, `approvedBy`, `rejectedBy`, `votedBy`) — **narrowed 2026-12-29:** `bookmarkedBy` is no longer publicly exposed (#872) and `reportedBy` is staff-gated (#846), but the ids are still stored and no bulk strip by userId exists. The deletion-workflow cleanup operation itself (Stage B), plus the `dayPoints` no-decrement rule (proposed, founder/PO confirm), remain open.
7. **Stale SDL comments:** `approvePost`/`rejectPost` still documented "admin only" though they are intended member-facing voting actions (`mutation_definition.ts:10-13`) — minor doc fix
8. **StaffAction retention basis** — the append-only staff audit log references members by design; needs a founder decision (with D7) on post-deletion disassociation vs. scheduled purge. **Extended 2026-12-29:** the model also records `content_removed`, and since #978 every manually closed account leaves a permanent `user_disabled` row.
9. **NEW (2026-12-29) — voter attribution outside the `votes` collection.** `addVote` writes an `activities` row with the direction in its content string and a `Notification` to the post author with `userIdBy` = the voter; `deleteVote` removes neither, `activities(user_id:)` is public, and #991 only hides such entries from the profile feed while the rows stay in the database. A D3 design decision is needed for all three stores.
10. **NEW (2026-12-29) — `policy_notice_sends` has no expiry and no deletion path.** One row per member per notice, keyed by `userId`, no address stored, never purged. Decide whether notice-delivery proof survives account closure and whether it stays keyed by the account id.
11. **NEW (2026-12-29) — the operator erasure script is not connected to any request workflow.** `pnpm users:erase-reputation` (#944) is the only erasure tool on `main`, it is manual and per account, and it covers reputation and invites only — not profile fields, content, votes, activities, notifications, messages, social edges, presence, typing, terms acceptances, reports, notice rows or staff-action rows.

~~`approvePost`/`rejectPost` lack `requireAdmin`~~ — **withdrawn** (reviewer-confirmed intended member-facing behavior).

Already filed and overlapping (not duplicated here): #837 (Tag privacy UI-only), #839 (moderator post removal), #841 (six dead operations — **since fixed by #866**), #842 (dropped field resolvers — **since fixed**, `fieldResolvers.ts`).

### Stage A Deliverables (Next)

1. **Authorization/security assessment** — Document auth patterns, identify missing checks
2. **Deletion state machine/runbook** — Design workflow, mark implemented/proposed (must take the manual intake/response process and today's tools as its starting point)
3. **Retention and GDPR analysis** — Analyze backup/processor obligations
4. **Synthetic-data fixtures and QA plan** — Design test scenarios for D1–D9
5. **Privacy Notice readiness assessment** — Identify demonstrable vs. requiring implementation (the notice has been live since 2026-12-25, so this is now corrections ranked by risk)

### Questions Already Answered by Essay/Founder

1. ~~Is "Deleted member" disassociation sufficient for GDPR anonymization?~~ **Answered:** No — "'Deleted member' is disassociation, not a guarantee of GDPR anonymization." Text content remains identifying.
2. ~~D7 timing/timezone calculation~~ **Superseded by the 2026-12-16 D7 amendment, then narrowed by #576's 2026-12-25 launch scope update (which governs):** v2.0 handles closure and eligible deletion requests **manually by email** (#819); there is no hold workflow and none is required for that. The 14-day screening window and 30-day ordinary maximum apply **only to credible reports of serious misconduct or safety issues**, as future design criteria — retain only the reported item and necessary context, restrict access, and remove the evidence when the review ends. Quarantine is **out of release and current implementation scope**; the earlier conditional proposal is historical context only. Where the limits apply, they use elapsed 24-hour periods from trusted server UTC valid deletion authorization (`authorizedAt`), with no timezone or holiday-calendar arithmetic, and clocks never reset on retries, delayed completion, partial failures, late reports, moderator reopening or restore.
3. ~~What are the GDPR Article 9 implications?~~ **Answered:** Flagged — "Posts and votes may disclose Article 9 special-category opinions, requiring particular analysis." The 30-day policy does not establish GDPR compliance. (See GDPR Recital 26 on pseudonymised data still being personal data — cited in Deliverable 4.)

### Questions for Founder/Legal (refined 2026-11-24; updated 2026-12-29)

1. **TermsAcceptance retention** — retention analysis added (see model section). Is Art. 6(1)(c) contractual retention confirmed, and if so, is a disassociated form acceptable? The published notice already says these records are retained to document what was accepted and when.
2. **VoteLog retention** — verified legacy-only with a weak financial claim (see model section). Delete with account, or retain disassociated?
3. **Backup schedule, keep period and archive location** — the *mechanism* is verified in-repo since #870 (see "Backups" above): encrypted `mongodump` archives, `BACKUP_KEEP_DAYS` default 14, a restore command that targets a separate empty database. What remains is operational and cannot be read from code: the deployed schedule, the effective keep period in production, **where the archives are stored**, whether restores are tested on a schedule, and the deletion-replay policy.
4. ~~How should legacy models (DirectMessage, Roster) be handled?~~ **Answered by verification, updated 2026-12-29** — DirectMessage dead; Roster has had **no GraphQL read path since #900 removed `getRoster`** and no UI reader since #582, so the only remaining founder decision is **whether to drop the legacy `rosters` rows** (after `pnpm roster:audit`) and to confirm whether legacy production documents exist at all.
5. **UserReputation/`conductScore`** — delete stored rows and retire the on-the-fly calculation, or keep? The first half now has an operator script (#944); the second half is still open. (see model section)
6. **PolicyNoticeSend retention (new, 2026-12-29)** — must proof that a member was sent the Terms/Privacy notice survive their account closure, and if so, may it stay keyed by `userId`? There is no expiry and no deletion path today.

### Backup questionnaire for founder/infra (added 2026-11-24; narrowed 2026-12-29)

~~Verified: no backup mechanism exists in the repository~~ — **superseded by #870/#902/#919.** The repository now contains the whole mechanism, so only the operational answers are still needed. Verified from code (see "Backups" above): `scripts/backup-job.sh` in the `Dockerfile.backup` job image, `pnpm db:backup` (`mongodump` archive, AES-256-GCM encryption, `.check.json`, `.sha256`), pruning of this database's backups older than `BACKUP_KEEP_DAYS` (**14 by default**), `pnpm db:restore` into a **separate empty database** with a post-restore data-check comparison, and failure alerts to `BACKUP_ALERT_EMAILS`. The database still requires a replica set for Prisma transactions (`scripts/check-replica-set.ts`).

To complete Deliverable 4, the infra operator must confirm only:

1. **Where the archives are stored** — the job image writes to `BACKUP_DIR` (default `/backups`) and needs storage that outlives the container; nothing in the repo records where that is, or whether copies are made elsewhere
2. **The deployed schedule** the platform's cron actually runs the job on, and the **effective `BACKUP_KEEP_DAYS`** in production
3. **Whether restore tests are run on a regular schedule** (`docs/deployment.md:190` recommends `--drop-after` into a temporary database; "a backup counts as good only once a restore of it has passed") and where the results are recorded
4. **Policy for replaying a deletion against restored backups** — the issue requires "verify restored-backup deletion replay before restored data becomes available to ordinary application use"; the restore command writes to a separate database and **no replay mechanism exists**
5. **Log/processor retention** — SendGrid delivery/activity logs (verified sole processor; search/cache stores verified absent 2026-11-30, so no longer asked) and the host retention of the winston `error.log`/`combined.log` files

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
- `quotevote-backend/app/data/resolvers/voteResolver.ts`
- `quotevote-backend/app/data/resolvers/chatResolver.ts`
- `quotevote-backend/app/data/resolvers/buddyResolver.ts`
- `quotevote-backend/app/data/resolvers/userBlockResolver.ts`
- `quotevote-backend/app/data/resolvers/notificationResolver.ts`
- `quotevote-backend/app/data/resolvers/activityResolver.ts`
- `quotevote-backend/app/data/resolvers/userInviteResolver.ts`
- `quotevote-backend/app/data/resolvers/staffResolver.ts`
- `quotevote-backend/app/data/resolvers/termsResolver.ts`
- `quotevote-backend/app/data/resolvers/tagResolver.ts`
- `quotevote-backend/app/data/resolvers/heartbeatResolver.ts`
- `quotevote-backend/app/data/resolvers/subscriptionResolver.ts`
- `quotevote-backend/app/data/resolvers/fieldResolvers.ts`

**Utilities relevant to this inventory:**
- `app/data/utils/policyNotice.ts`, `app/types/policyNotice.ts` — one-time notice and `policy_notice_sends` (#977)
- `app/data/utils/reputationErasure.ts`, `scripts/erase-account-reputation.ts` — operator erasure (#944)
- `app/data/utils/databaseBackup.ts`, `databaseBackupRun.ts`, `backupAlert.ts`, `scripts/db-backup.ts`, `scripts/db-restore.ts`, `scripts/backup-job.sh`, `Dockerfile.backup` — backups (#870/#902/#919)
- `app/data/utils/postChatReads.ts`, `publicReadReceipts.ts`, `scripts/clear-public-read-receipts.ts` — read receipts (#876/#949)
- `app/data/resolvers/utils/hiddenActivities.ts` — feed filtering (#991)
- `app/data/utils/usernames.ts`, `requireAuth.ts`, `requireRole.ts`, `staffActions.ts`, `maskDatabaseErrors.ts`, `send-grid-mail.ts`, `modelIndexRun.ts`, `prismaOnlyIndexes.ts`

**Constants:**
- `DELETED_MESSAGE_TEXT = 'Message deleted by its author'` (in `utils/messageWrites.ts:14`)

**Other:**
- `docs/backend/model-indexes.md`, `docs/deployment.md` (backups and restore), `quotevote-frontend/src/app/privacy/page.tsx`, `quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx`

---

## Appendix: Verification Log (2026-11-24)

Runtime verification performed per PO review. Method: repo-wide grep + resolver/schema/type-definition reads; every reclassification cites file:line. Schema reads alone are labeled 📋; runtime-confirmed behavior is labeled ✅/⚠️.

> **Historical log — superseded.** Entries below describe the tree of 2026-11-24. Several were already wrong by the `a1b917e7` baseline this PR names, and are corrected in the 2026-12-29 log at the end of this document. Kept verbatim for auditability.

**Answered:**
1. **Model count** — 24 of 27 user-referencing (executive summary previously said 22) — *superseded: 26 of 29 on `main` `620de10a`, see the 2026-12-29 log*
2. **`DirectMessage`** — dead: no Mongoose model, no GraphQL exposure, no resolver, no frontend usage; schema + CRUD-test scripts only
3. **`Roster`** — read-only legacy: 4 frontend components read `GET_ROSTER`; zero runtime writes; idempotent backfill (`scripts/roster-backfill.ts`) writes BuddyRelationship/UserBlock only; frontend buddy writes are a known broken contract (#582, `frontendContract.ts:30-36`) — *superseded: #582 merged 2026-11-09 and the frontend reads no rosters; `getRoster` was removed by #900 on 2026-12-10, so there is no roster read path at all*
4. **`UserReputation`** — never written by the current backend; legacy rows read raw (`reputation.ts:340-361`) or computed on the fly (unsaved); `conductScore` exposed on profiles (`userResolver.ts:954-961`); `getUserReputation` declared without resolver (`query_definition.ts:55`) — *superseded: `getUserReputation` was removed from the SDL by #841/#866 on 2026-12-04*
5. **`VoteLog`** — never written by the current backend; no GraphQL exposure; no frontend usage (frontend "matches" were `QuoteVoteLogo.png` substrings)
6. **`UserReport`** — `reportUser` declared without resolver (`mutation_definition.ts:127`); only `reportBot` (`userResolver.ts:862-922`) and `reportPost` (`postsResolver.ts:655`) write report data — *superseded: `reportUser` has a resolver, `userResolver.ts:1198-1286`*
7. **`Tag`, `Collection`, `Domain`, `Creator`, `Content`** — no executable write paths (#500 data-access audit note, `tagResolver.ts:3-9`) — *superseded: `createTag` has a resolver (`tagResolver.ts:187`), so `Tag` is runtime-writable; and the two search operations that read `Content`/`Creator` were removed by #841/#866*
8. **Backups** — none in-repo; founder/infra questionnaire issued (see above) — *superseded: #870 added the backup/restore commands, #902 the restore check and #919 the scheduled job image; see "Backups" above and the 2026-12-29 log*
9. **`accountStatus`** — read at login/refresh/invite flows; **not checked in GraphQL context** (≤15-min residual access window); no write path sets `disabled` — *superseded: #835 enforced `disabled` in the GraphQL context and on subscriptions, and `disableUser`/`enableUser` exist (`userResolver.ts:1288-1355`)*
10. **TermsAcceptance** — written atomically at signup/invite completion with server-derived values (`authentication.ts:236-242`, `userInviteResolver.ts:598-604`) — *superseded: direct registration is closed (`authentication.ts:181-188`), so the only runtime write path is `completeSignup` (`userInviteResolver.ts:926-932`, `invite_completion`) and `acceptTerms` (`termsResolver.ts:86-95`, `reacceptance`)*

**Runtime-active writes confirmed for:** Post, Comment, Quote, Reaction, Message, MessageRoom (`messageWrites.ts:112-145`), Notification (`notifications.ts:172`), Activity (`activities.ts:58`), BuddyRelationship (`buddyResolver.ts:154-209`), UserBlock (`userBlockResolver.ts:38-44`), UserInvite (`userInviteResolver.ts:174`), BotReport (`userResolver.ts:1063`), Presence (`heartbeatResolver.ts:177,237`), Typing (`typingResolver.ts:101`), TermsAcceptance (nested, `userInviteResolver.ts:926`). *(Vote removed from this list 2026-11-30 — see the Vote section correction; it was restored on 2026-12-01.)*

---

## Appendix: Verification Log (2026-11-30 — issue #817)

Method: per-model GraphQL visibility mapping (SDL + resolver + auth-gate reads, cross-checked against the schema build path `schema.ts:25-57` and `PUBLIC_QUERIES`), plus repo-wide greps for cache/search/log/processor infrastructure. All entries cite file:line in the sections above.

> **Historical log — superseded in part by the 2026-12-29 log below.** Items 3 and 5–9 have all been overtaken by later merges; the annotations say by what.

**Corrected:**
1. **Vote reclassification** — `addVote`/`deleteVote` declared with no resolvers; no vote write path exists anywhere (this corrects this document's earlier "deleteVote exists" claim); frontend still calls both — broken contract; runtime-active count 17 → **16**, legacy count 7 → **8** — *superseded: voting is implemented, `voteResolver.ts`*
2. **Roster nested reads** — `User.rosters`/`Tag.rosters` field resolvers are dropped at schema build (#842) and resolve `null`; they are broken fields, not public leaks (corrects the 2026-11-24 phrasing "GraphQL-exposed … field resolvers") — *superseded twice over: the fields were removed from the SDL entirely, and #842 itself was fixed on 2026-12-04 by registering `fieldResolvers` first (`app/data/schema.ts:29-31`)*

**Newly verified:**
3. **`getRoster` email exposure** — full Mongoose buddy docs returned to the roster owner (`rosterResolver.ts:27,46`) — follow-up candidate — *closed by #900 (closed #851); the query no longer exists*
4. **`approvePost`/`rejectPost` enforcement mismatch** — SDL says "admin only", code enforces only authenticated + actor-match (`postsResolver.ts:450,491`) — follow-up candidate — *still true; current lines are `mutation_definition.ts:10-13` and `postsResolver.ts:639,680`*
5. **Raw user-ID arrays publicly readable** — full list in "GraphQL Visibility — Cross-Cutting Findings"; includes everyone's `readBy` receipts in public post-chat history — *narrowed by #876 (closed #852): `withoutReads` strips them from every post-chat response. `bookmarkedBy` left the list too (#872).*
6. **Presence reads** — any authenticated member can read/subscribe to any other member's presence (no buddy check) — *narrowed: authenticated-only, block-aware in both directions, Invisible reads offline (#853)*
7. **Infrastructure closures** — no search index, no cache store, no Morgan; winston-only local `error.log`/`combined.log` with no rotation; GraphQL logging helpers defined but never called; `sendGridEmail` debug-logs recipient email addresses — *the last clause was closed by #858 (closed #854); the residual raw-database-error path is `maskDatabaseErrors.ts:21-31`*
8. **SendGrid is the sole verified external processor** (invites, investor contact, password reset); provider-side log retention unknown → infra questionnaire — *three member-facing call sites then; there are four now, the one-time policy notice (#977) being the fourth, plus the backup-failure alert*
9. **`updatePostBookmark`** — runtime-written, publicly exposed member-interaction array feeding `dayPoints`/trending (`postsResolver.ts:515-565`) — *runtime-written and still feeding `dayPoints`/trending, but no longer publicly exposed (#872, closed #855); current lines `postsResolver.ts:704-755`*

---

## Appendix: Verification Log (2026-12-01 — #817 review revalidation)

Method: the #817 review flagged this branch's baseline as ~260 commits behind `main`; the branch was merged with `main` at `dc1fe1f` (including #834, #835, #836, #845, #846) and every affected finding was re-verified against the post-merge tree, including a full per-item sweep (resolver maps, auth gates, subscriptions, new utilities). Reviewer corrections (Approve/Reject intent; D9 already decided) applied.

> **Historical log — superseded in part by the 2026-12-29 log below.** The 2026-12-01 pass predates #841/#866, #842's fix, #872, #876, #858, #900, #949 and #944, all of which landed **before** the `a1b917e7` baseline this PR names. Items 3, 4, 6 and 13 below are the ones overtaken.

**Corrected against the post-merge tree:**
1. **Voting is implemented** (`voteResolver.ts`, passage voting #542; rate-limited, transactional; `deleteVote` owner-or-admin soft-delete with total decrement and no post-deleted check, permitting post-closure withdrawal per D4) — the 2026-11-30 items 1/4 above were true only of the stale pre-merge baseline; the "broken frontend contract" finding is withdrawn — *extended 2026-12-29: `deleteVote` also leaves the Activity row and the author notification written by `addVote`*
2. **Disabled-account enforcement closed (#835)** — HTTP: disabled ⇒ treated as signed out (`context.ts:124-126`); subscriptions: refused at subscribe, live sockets killed ≤60 s (`subscriptions.ts:95-127`, `wsSession.ts`); `disableUser`/`enableUser` exist, moderator-gated, admin/staff protections, `StaffAction` audit rows — the 2026-11-24 "≤15-min residual access" and "no disabled write path" findings are resolved — *extended 2026-12-29: since #978 `disabled` is also the state an emailed closure/deletion request produces, so it is no longer moderation-only*
3. **`Post.reportedBy` staff-gated (#846)** — `visibleReporters` (`postsResolver.ts:287-296`); the raw-arrays finding now covers `approvedBy/rejectedBy/votedBy/bookmarkedBy` only — *superseded: `bookmarkedBy` is viewer-only since #872 (closed #855), so only `approvedBy`/`rejectedBy`/`votedBy` remain publicly readable*
4. **Approve/Reject** — confirmed **intended member-facing post-level voting actions** (reviewer note); remaining nit is the stale SDL comment (`mutation_definition.ts:10-13`)
5. **`followUser`, `reportUser`, `createTag`, `getUserInvites` now have resolvers** — UserReport and Tag restored to runtime-active; dead-SDL set is now exactly #841's six — *superseded: #841's six operations were removed from the SDL by #866 on 2026-12-04, so there is no dead-SDL set left; `schema.test.ts:149-175` fails the build if one appears*
6. **Roster** — frontend weaned onto `GET_BUDDY_LIST` (sanitized select); `rosterMigration.ts` is script-only; the `getRoster` full-document email exposure remains a backend-only finding; O4 decision narrowed to retire/sanitize — *superseded: `getRoster` was removed by #900 (closed #851) on 2026-12-10 and `User.rosters`/`Tag.rosters` are no longer SDL fields, so there is no roster read path and no email exposure; O4 narrows further to "drop the legacy rows or not"*
7. **D9** — policy already established in #576 (reviewer note); verified: `usernames.ts` implements normalization + case-insensitive uniqueness with **no reservation of former usernames** — an implementation gap, not an open policy question

**Newly verified on the post-merge tree:**
8. **Staff/role system** — `admin`/`isModerator`/`isInviteApprover` User flags, `requireRole`/`hasRole` (`requireRole.ts`), `StaffAction` append-only audit model (inventoried), staff identity visible only to self/admins; all former "admin-gated" claims updated per model — *extended 2026-12-29: `StaffAction` also records `content_removed`, and it has no Prisma `@relation` to User*
9. **TermsAcceptance** — reacceptance flow (`acceptTerms`/`termsStatus`, `termsResolver.ts:58-105`) with usage gating while a material reacceptance is in force; own-status GraphQL surface added — *corrected 2026-12-29: `TERMS_REACCEPTANCE` is no longer `null`; it is set to version `2026-12-25` effective 2027-01-30 12:00 UTC (`termsPolicy.ts:38-43`)*
10. **Member invites** — any active member may invite (rate-limited, capped); email exposure via `userInviteRequests` now `inviteApprover`-gated — *extended 2026-12-29: `UserInvite.acceptedById` (stored `acceptedBy`) now records the account that used an invite (#944), and the same issue added the `users:erase-reputation` script that unlinks it*
11. **#845** — password changes require the current password (rate-limited); reset-link path unchanged — *corrected 2026-12-29: email changes are refused outright (#957, `userResolver.ts:834-844`), so only password changes are current-password-gated*
12. **Subscriptions** — fully gated (room membership asserted; disabled refused/killed; terms gate) — the "ungated subscriptions" premise of the D5 gap list no longer holds; the gap is now only the missing D1 deleted-account state
13. **Counts** — 25 user-referencing models of 28 total (StaffAction added); 20 runtime-active / 5 legacy — *superseded: **26 user-referencing of 29 total** on `main` `620de10a` (`PolicyNoticeSend` added by #977); 21 runtime-active / 5 legacy. See the 2026-12-29 log.*

---

## Appendix: Verification Log (2026-12-29 — #984 review revalidation against `main` `620de10a`)

Method: the #984 review (`motirebuma`, 2026-12-25) reported that this document described the early-December tree rather than the `a1b917e7` baseline the PR names, and asked for one pass over the citations. This branch was rebased onto `main` `620de10a` (which contains #970, #977, #978, #979, #980, #981, #991, #992, #973, #974, #1000, #1002); every claim and line number below was re-read in that tree, and each fix's merge commit was checked for ancestry against `a1b917e7`.

**Review items confirmed and applied:**
1. **`getRoster` (#900, closed #851; `cc5ea2d8`, 2026-12-10 — already an ancestor of `a1b917e7`).** No `getRoster` in `query_definition.ts`; `rosterResolver.ts` deleted; `User.rosters`/`Tag.rosters` absent from the type files; regression test `__tests__/unit/getRosterRemoved.test.ts`. Applied at the User, Roster, GraphQL-visibility, Technical-unknowns, follow-up and appendix locations. The legacy `rosters` **rows** and the model remain.
2. **Bookmarks viewer-only (#872, closed #855; `469aecad`, 2026-12-04).** `visibleBookmarks` (`postsResolver.ts:298-306`) now backs `Post.bookmarkedBy` (`:324-325`). Applied at the Embedded-references, Post, GraphQL-visibility, gap and follow-up locations. The stored array still holds the ids.
3. **Post-chat read receipts private (#876, closed #852; `89b3b957`, 2026-12-07) and no longer recorded (#949, closed #943; `6870a9ce`, 2026-12-17).** `withoutReads` (`commentsQuotes.ts:163-169`) applied at `chatResolver.ts:131-143,235` and `app/data/types/Reaction.ts:39-53`; positions in `lastSeenMessages` (`postChatReads.ts:1-8`); DM rooms unchanged (`chatResolver.ts:489-532`). **What remains recorded:** pre-#943 rows, still readable through the SDL fields (`app/data/types/Message.ts:70-74`) until `pnpm chat:clear-public-reads --write` (`scripts/clear-public-read-receipts.ts`) — no evidence in the repo that it has run in production.
4. **Recipient addresses redacted in email logs (#858, closed #854; `04e0d468`, 2026-12-03).** `emailLogFields` (`send-grid-mail.ts:110-116`), provider-error and stack redaction (`:119-125,245,254-259`), policy-notice failure reasons (`policyNotice.ts:179-187`); `login`/`authenticate` no longer log the username (`authentication.ts:357-358`). **Residual found:** `formatGraphQLError` logs the raw Prisma error text (`maskDatabaseErrors.ts:21-31`).
5. **`PolicyNoticeSend` added (#977; `632e6a4c`, 2026-12-24).** `prisma/schema/user.prisma:112-125`, collection `policy_notice_sends`, `PolicyNoticeSendStatus` `pending|sent|failed` (`enums.prisma:110-114`), unique `(noticeId, userId)`, plain `userId` with no `@relation`, **no address stored, no expiry, no deletion path**. Own model section, reference-table row, matrix row and counts now updated: **29 models, 26 user-referencing, 21 runtime-active / 5 legacy**.
6. **Missing member-pointing fields added.** `User.lastLogin` (`user.prisma:37` — **no runtime writer anywhere in `app/`**), `settings` (`:36`), `favorited` (`:21`, exposed only as a count, `app/data/types/User.ts:54-57`), `wallet` (`:19`, mapped `_wallet`), `stripeCustomerId` (`:17`), `plan` (`:16`), `status` (`:22`, runtime invite state), `botReports`/`lastBotReportDate` (`:29-30`, written by `reportBot`, `userResolver.ts:1077-1085`), `memberOfTags` (`:69`, mapped `memberOfGroups`), embedded `reputation` (`:39`, public via `PUBLIC_USER_SELECT`, `userPrismaMapper.ts:37-49`). Each now has a deletion outcome. `UserInvite.acceptedById` (stored `acceptedBy`, `social.prisma:63`) added to the reference table, the model section and the soft-reference list.
7. **Live closure path documented.** Privacy Notice live since #970 (`3a65562b`, 2026-12-25): manual process, confirmation email, 30-day reply (`privacy/page.tsx:567-592`). `disableUser` (`userResolver.ts:1288-1323`) sets only `accountStatus: 'disabled'` (`:1316-1320`) and writes a `user_disabled` `StaffAction` (`:1321`); #978 (`74233773`) reworded the login reply after the password match (`authentication.ts:272-286`). `enableUser` (`:1325-1355`) can reopen it. "Moderation-only" removed everywhere. The settings "Delete account" row is present but turned off (`SettingsPageClient.tsx:37,181-195`).
8. **`addVote` attribution documented.** Activity row with `voteId` and an "Upvoted/Downvoted '<title>' post." content string (`voteResolver.ts:439-453`); author notification with `userIdBy` = voter (`:454-471`); `deleteVote` removes neither (`:476-540`). `activities(user_id:)` is public (`requireAuth.ts:15-41`, `activityResolver.ts:63-146`); `hydrateActivities.ts:127-134` nulls only the `vote` field. #991 (`61f81c33`, 2026-12-26) hides activities pointing at deleted content from the feed and its total (`hiddenActivities.ts:30-66`, `activityResolver.ts:114-130`) but leaves the rows stored.
9. **Backups rewritten around #870/#902/#919.** `scripts/backup-job.sh` + `Dockerfile.backup`, `scripts/db-backup.ts`, `scripts/db-restore.ts`, `app/data/utils/databaseBackup.ts`, `databaseBackupRun.ts`, `backupAlert.ts`; AES-256-GCM encryption; pruning after `BACKUP_KEEP_DAYS`, **14 by default** (`databaseBackup.ts:58-72`); restore refuses the live/source/non-empty target (`:38-56`). Only the archive storage location, deployed schedule, effective keep period and restore-test cadence are left as ops questions.
10. **Staff/admin authorization and hard-delete list corrected.** `deletePost` — author, admin, or moderator on a post **someone else reported** whose author is not staff, plus a `content_removed` `StaffAction` (`postsResolver.ts:37-70,594-599,607-616`); `deleteComment` (`commentResolver.ts:168,182`), `deleteQuote` (`quoteResolver.ts:143,157`) and `deleteVote` (`voteResolver.ts:482,496`) author-or-admin; `deleteMessage` author-only with DMs refused (`chatResolver.ts:440-441`); `deleteActionReaction` owner-only (`reactionResolver.ts:141-147`). Added: `removeBuddy` (`buddyResolver.ts:201-212`, delete `:207`), `declineBuddy` (`:189-200`, delete `:195`), `unblockUser` (`userBlockResolver.ts:55-65`, delete `:61`), `blockUser`'s pending-request deletion (`:42-44`). `StaffAction` provenance now includes `content_removed`.
11. **Email call sites refreshed and a fourth added.** `userInviteResolver.ts:116,656,740,773`, investor form `:549-553`, password reset `userResolver.ts:643-657` (URL/token `:636-641`), **one-time policy notice `policyNotice.ts:189-223`** (`sgMail.send` `:210-218`, #977) — plus the operational backup-failure alert (`backupAlert.ts:58-89`). All `userResolver.ts` citations re-pinned: `reportUser` `1198-1286`, `disableUser` `1288-1323`, `enableUser` `1325-1355`, `getBotReportedUsers` `449-478`, `users` `480-500`, `getUserReports` `394-448`, `reportBot` `999-1091`, `updateUserAvatar` `938`, `User.reputation` `1357-1366`.
12. **D7 wording aligned to #576's 2026-12-25 launch scope update** at the UserReport and BotReport sections, the #576 checklist, critical gap 5 and "Questions Already Answered". **Decision recorded in this document:** where the 2026-12-16 amendment text and the launch scope update differ, the launch scope update governs — v2.0 is manual email closure/deletion with no hold, the 14-day screening and 30-day maximum are future design criteria limited to credible reports of serious misconduct or safety issues with evidence removed when review ends, and quarantine is out of release and current implementation scope (historical context only).

**Corrected beyond the review comments, because the claims were already false at `a1b917e7`:**
13. **#841/#866 (`66caa783`, 2026-12-04) removed the six resolver-less operations from the SDL** — `postMessageRoom`, `getUserReputation`, `searchContent`, `searchCreator`, `recalculateReputation`, `clearPresence`. The claim that they were "still dead — exactly #841's six" was wrong; `schema.test.ts:149-175` now fails the build if a root field has no resolver.
14. **#842 was fixed (`54f3538f`, 2026-12-04)** — `app/data/schema.ts:29-31` registers `fieldResolvers` first (`fieldResolvers.ts`), so nested relation resolvers **do** run and `post { votes { user { … } } }` resolves; it returns no `email` because `PUBLIC_USER_SELECT` omits it, not because the resolver is missing. `User.rosters`/`Tag.rosters` are gone from the SDL entirely. The old "field resolvers are dropped at schema build" claim and its consequence were both wrong.
15. **Direct registration is closed** — `/auth/register` always refuses (`server.ts:79-80`, `authentication.ts:181-188`); accounts come from `requestUserAccess`, invites and `completeSignup`. `direct_registration` is a legacy-only `TermsAcceptanceSource`.
16. **`TERMS_REACCEPTANCE` is no longer `null`** — version `2026-12-25`, effective 2027-01-30 12:00 UTC (`termsPolicy.ts:38-43`), so the gate is not in force yet but will be.
17. **`Tag` is runtime-writable** (`createTag`, `tagResolver.ts:187`) — the "never written by the current backend" grouping that included `Tag` was wrong.
18. **`inviteNetworkScore` is no longer a stub** — `calculateInviteNetworkScore` was ported (#884, `reputation.ts:142-217`); only the report metrics remain hardcoded zeros (`:291-296`).
19. **Solid Pods are gone from the repository** — no `app/solid/`, no `solidResolvers.ts` (`solidOperationsRemoved.test.ts`), so the "Solid pods are member-controlled storage" and "use Redis" comments no longer describe anything.
20. **`pnpm users:erase-reputation` exists (#944, `2391b66d`, 2026-12-22 — an ancestor of `a1b917e7`).** The document's blanket "❌ No deletion mechanism" claims were therefore already too strong. The script deletes stored `userreputations` rows, unsets the embedded `reputation`, and unlinks/clears addresses on invites (`reputationErasure.ts`). It is operator-run and per account, and it does **not** cover profile fields, content, votes, activities, notifications, messages, social edges, presence, typing, terms acceptances, reports, notice rows or staff-action rows.
21. **Morgan, Redis and cache findings re-checked and still hold**, with refreshed line numbers (`logger.ts:53-58,84-89,112-178`, `environment.ts:39-43`, `apollo-client.ts:412`). `startPresenceCleanup` marks stale presence rows offline every 60 s but never deletes them (`cleanupStalePresence.ts:88-102`); `clearPresence` is no longer in the SDL.
22. **Internal contradictions resolved** — roster reads (no UI read, no backend read), `Tag` "never written" vs `createTag`, "24 user-referencing models" vs 26 (now 26 of 29), `reacceptance` added to the `source` values, and the stale historical logs annotated rather than rewritten.

**Unresolved / needs a decision (carried to the umbrella issue and the runbook):**
- Whether closure on an emailed deletion request should keep producing `disabled`, which `enableUser` can undo, or should set a distinct irreversible state — raised as a question on #986; this document records current behavior only.
- Whether legacy `rosters` rows should be dropped (O4, now narrowed to that alone).
- Retention basis for `StaffAction` rows (including the `user_disabled` row every manual closure writes) and for `PolicyNoticeSend` rows.
- The three `addVote` attribution stores (`votes`, `activities`, `notifications`) — D3 requires the voter link severed, and no path does it.
- Operational answers code cannot give: backup archive storage location, deployed schedule, effective keep period, restore-test cadence, deletion replay against restored backups, SendGrid delivery-log retention, host log retention.
