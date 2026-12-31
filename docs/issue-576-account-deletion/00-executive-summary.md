# Account Deletion Audit — Executive Summary

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Sub-issue:** [#817 Audit Account Data Inventory and Existing Deletion Behavior](https://github.com/QuoteVote/quotevote-next/issues/817)  
**Branch:** `issue-576-account-deletion-audit` (PR #983 — this summary is an umbrella document; it was first drafted on `issue-817-account-data-inventory`, merged with current `main` 2026-12-01)  
**Baseline reconciled against:** `upstream/main` `620de10a` (2026-12-29)  
**Date:** 2026-11-05 (revised 2026-11-24 — PO review corrections; revised 2026-11-30 — #817 fields and findings; **revalidated 2026-12-01 against current `main`** per the #817 review; D7 policy wording reconciled 2026-12-24 to the 2026-12-16 amendment; **reconciled 2026-12-29** to the 2026-12-25 launch scope update and current `main`)

**Status:** Stage A — Documentation and Audit (deliverables are open PRs under review; no production mutation, no acceptance or implementation claimed)

---

## Purpose

This audit documents Quote.Vote's current account-deletion capabilities against the founder-approved D1–D9 policy. The goal is to produce an evidence-based review that identifies gaps, specifies a safe implementation plan, and raises focused follow-up issues — **without** deleting real accounts, deploying a self-service feature, or publishing an unverified privacy guarantee.

**This Stage A work does not authorize:**
- Deleting or anonymizing real accounts
- Executing destructive production commands
- Deploying a self-service deletion feature (the manual email process already promised by the live Privacy Notice is run by staff under #819, outside this documentation work)
- Publishing an unverified privacy guarantee

---

## Revision Note (2026-11-24; corrected 2026-11-30; **revalidated 2026-12-01**)

PO review feedback has been incorporated; the #817 review then required a revalidation against current `main` (~260 commits had landed since this branch's baseline):

1. **Count corrected:** **25 of 28** Prisma models reference users (StaffAction added by #835-era changes; previously 24 of 27). Of the 25, **20 are runtime-active** and **5 are legacy** — never written by the current backend (VoteLog, DirectMessage, Roster, UserReputation, Collection).
2. **Evidence labels added:** every inventory claim is now labeled ✅ verified runtime behavior (file:line), 📋 schema-based assumption, or ⚠️ legacy.
3. **Out-of-policy items removed:** quotation-notification and a dedicated removal-request workflow were excluded from the approved policy by design — they are no longer listed as missing features.
4. **Retention analyses added:** TermsAcceptance, VoteLog, and UserReputation/`conductScore` (see data inventory).
5. **Verified (2026-11-24):** DirectMessage is dead; Roster is backend-only legacy (frontend weaned onto `GET_BUDDY_LIST`); ~~backups are not in the repo (infra questionnaire issued)~~ **superseded:** the encrypted backup/restore tooling and the scheduled backup job shipped in #870/#902/#919 (2026-12-11/14); only the deployed schedule, effective keep period, archive storage location and restore tests remain infra questions (see "Current State").
6. **Scope:** implementation issues are filed separately after Stage A review; #576 remains documentation-only.
7. **(2026-11-30, #817)** Per-model owner/provenance/visibility/retention fields, verified infrastructure findings (no search/cache/Morgan; winston-only logs), and the SendGrid processor inventory were added to `01-data-inventory.md`. That pass classified Vote as legacy ("no vote write path") — **true of the stale pre-merge baseline only.**
8. **(2026-12-01, #817 review revalidation)** Branch merged with current `main` (`dc1fe1f`) and every affected finding re-verified: **voting is implemented** (`voteResolver.ts`; withdrawal works, including after post closure per D4); **disabled-account enforcement closed** (#835: immediate on HTTP, ≤60 s on subscriptions, with moderator-gated `disableUser`/`enableUser` + `StaffAction` audit); **`Post.reportedBy` is staff-gated** (#846); **TermsAcceptance gained a reacceptance flow** (#836); **`followUser`/`reportUser`/`createTag`/`getUserInvites` now have resolvers**; email/password changes require the current password (#845); Approve/Reject confirmed as **intended member-facing voting actions**; and **D9 policy is already decided** — username reservation is an implementation gap, not an open question. See the data inventory's 2026-12-01 verification log.
9. **(2026-12-24, D7 amendment reconciliation)** D7 wording is aligned to the canonical **2026-12-16 amendment** in #576: preliminary incident-specific screening is at most **14 elapsed days (14 × 24h)** and qualified incident evidence at most **30 elapsed days (30 × 24h)** from the same valid deletion authorization, recorded as a trusted server UTC `authorizedAt`. The amendment supersedes the earlier pre-amendment D7 timing, timezone and completion-anchor rules. Author-deleted public-text quarantine is **conditionally approved policy direction only — DO NOT IMPLEMENT** pending legal, engineering, disclosure and separate production approval. *(Historical entry — see item 10 for what superseded the quarantine wording and the deliverable statuses.)*
10. **(2026-12-29, launch scope and current-state reconciliation)** Aligned all umbrella documents to the **2026-12-25 launch scope update** at the top of #576 and re-verified the current-state claims against `upstream/main` `620de10a`:
    - **v2.0 closure is manual, by email** — the published Privacy Notice (`/privacy`, live since #970 on 2026-12-24) tells members to email `admin@quote.vote` and promises a reply within 30 days; intake, operator handling and the request log are tracked in #819. The self-service flow (D2) stays tracked in #576 for later delivery.
    - **D7 narrowed** — the 14-day screening and 30-day ordinary maximum apply, in future incident-evidence design, only to **credible reports of serious misconduct or safety issues**, retain only the specific reported item and necessary context, restrict access, and remove the evidence when review ends; they are **design criteria until enforceable and verified**. Author-deleted-content **quarantine is out of release and current implementation scope**; the earlier conditional proposal is historical context and does not authorize implementation or changes to live retention.
    - **Current state corrected** — legal copy is published; staff close accounts with `disableUser` (#978 reworded the sign-in reply); deletion of content is not author-only (staff delete paths exist); #870 backup tooling is in the repo; `getRoster` is removed (#900) and #851–#855 are all closed; #835 disabled-account enforcement and the moderator `disableUser`/`enableUser` write path have shipped; the schema has **29 models, 26 user-referencing** (`PolicyNoticeSend`, #977).
    - **Deliverable statuses** — every deliverable is **In Progress** in an open PR: Deliverable 1 (#984), 2 (#985), 3 (#987), 4 (#988), 5 (#972, approved, not merged), 6 (#989). None is merged or implemented; #983 merges last.

---

## Current State (What Exists Today)

Verified in source on `upstream/main` `620de10a` (2026-12-29). A source statement, not a claim about what is deployed in production.

**What works:**
- ✅ **Published legal copy:** the Privacy Notice is live at `/privacy` (PR #970, merged 2026-12-24 as `3a65562b`, effective December 25, 2026) and the Terms at `/terms`; #566 was closed as done. The notice tells members to email `admin@quote.vote` for account closure or deletion and promises to verify the request, close the account, confirm by email what was deleted and what remains, and respond within 30 days (`quotevote-frontend/src/app/privacy/page.tsx:573-582` and `:585-591`). It was sent to members by the one-time policy notice (#977; existing members see it at sign-in, #981)
- ✅ **Manual account closure (the v2.0 workflow — manual, not self-service):** a member emails `admin@quote.vote`; staff close the account with `disableUser`, available to moderators and admins from the admin panel's User Reports and Bot List tabs (`userResolver.ts:1288-1323`). It sets `accountStatus: 'disabled'` and writes a `user_disabled` `StaffAction` audit row; admin accounts cannot be disabled and moderators cannot disable other staff (`userResolver.ts:1293,1309-1314`). A `disabled` account is refused at sign-in, on refresh, in the GraphQL context and on subscriptions (#835). Since #978 the sign-in reply "This account is closed. If you think this is a mistake, email admin@quote.vote." is returned **only after the password matches** (`authentication.ts:272-286`)
- ✅ Individual content deletion: members can delete their own posts, comments, quotes, and chat messages (soft-delete flags)
- ✅ Tombstone text for deleted chat messages: "Message deleted by its author"
- ✅ Authorization checks: `deleteMessage` is author-only (`chatResolver.ts:441`); **`deletePost` also has a staff path** — admins may delete any post, and moderators may delete a post that someone else reported unless its author is staff, logging a `content_removed` `StaffAction` whose target is the post's author (`postsResolver.ts:56-70,594-617`). **`deleteComment`, `deleteQuote` and `deleteVote` allow admins** to delete another member's item (`commentResolver.ts:168-186`, `quoteResolver.ts:143-161`, `voteResolver.ts:482-500`)
- ✅ **(revalidated 2026-12-01)** Vote casting and withdrawal: `addVote`/`deleteVote` are implemented (`voteResolver.ts`); withdrawal reduces aggregate totals transactionally and remains possible after post closure (D4-aligned)
- ✅ **Operator erasure of reputation and invitation links:** `pnpm users:erase-reputation <accountId>` (#959, from #944) — dry run unless `--write` is given; it removes the account's stored reputation, its embedded reputation and its links on sent and received invites (`scripts/erase-account-reputation.ts`, `app/data/utils/reputationErasure.ts`). It is not wired into any account-deletion job (#944 is open)
- ✅ **Backups are in the repository:** #870 shipped `scripts/db-backup.ts`, `scripts/db-restore.ts` (restores into a separate, empty database and checks counts and indexes), `scripts/backup-job.sh`, `Dockerfile.backup` (one run per invocation, started by the platform's scheduler) and `app/data/utils/databaseBackup.ts`. The scheduled job encrypts the archive and refuses to run without a passphrase (`backup-job.sh:6-22`), removes archives older than `BACKUP_KEEP_DAYS` (14 by default; `databaseBackup.ts:58-72`, `Dockerfile.backup:43`), and can email maintainers when a run fails (#954). Not verifiable from the repo: the deployed schedule, the effective keep period, where archives are stored, and whether restores have been tested
- ✅ **Roster retirement has mostly happened:** the frontend uses the Buddy and UserBlock APIs (#582, merged 2026-11-09) and `getRoster` was removed (#900). No roster query remains in the frontend or the GraphQL API; the `rosters` collection, its models and the audit/backfill scripts remain

**What's missing:**
- ❌ **No self-service account deletion workflow** — the Settings page shows a "Delete account" button that is disabled with the hint "Account deletion isn't available yet" (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:180-199`) and no deletion request is sent. Under the 2026-12-25 launch scope update v2.0 uses the manual email process above; the self-service flow (D2) stays tracked in #576 for later delivery
- ❌ **The manual process has no documented intake, operator procedure or request log in the repository** — #819's launch-day checklist still asks for the mailbox owner and backup, the operator with production access, the escalation contact, the ownership-verification method and the restricted request log. What an emailed request actually sets in motion beyond closing the account is a staffing and procedure fact this repository cannot show
- ❌ **Closing an account removes access only, not data.** After `disableUser` the profile fields, posts, comments, quotes, votes, chat messages, Buddy/Follow/Block relationships, notifications, activities and all other rows remain, still attributed to the account; `enableUser` can reopen it (`userResolver.ts:1325-1355`) and nothing marks it as a deletion request rather than moderation. The only removal tool that exists is the #959 reputation/invitation utility. The Privacy Notice's confirmation of "what was deleted and what remains" and its 30-day reply therefore depend on operator steps that the code does not provide
- ❌ **No "Deleted member" attribution** — deleted content still shows the original user's identity; nothing on `main` reattributes content
- ❌ **No bulk cleanup** — no mechanism to remove or disassociate all data for a user
- ❌ **No social graph cleanup** — Buddy/Follow/Block relationships persist after closure
- ❌ **No moderation evidence workflow** — nothing enforces D7: no 14-elapsed-day preliminary screening, no 30-elapsed-day qualified-evidence limit, no restricted evidence store, and no automatic purge for reports. By the 2026-12-25 launch scope update those limits apply, in future design, only to credible reports of serious misconduct or safety issues and remain design criteria until enforceable and verified; a separate quarantine for member-deleted content is out of release and current implementation scope
- ❌ **No D9 identifier lifecycle** — former usernames are not reserved, and freshly verified email reuse is not yet tied to a verified new internal identity with no inherited history
- ❌ **No D8 verification ledger** — `StaffAction` is an append-only staff audit log (role changes, invite decisions, `user_disabled`, `user_enabled`, `content_removed`), but there is no per-deletion record of which operations ran and were verified, and no completion receipt

**Data model:** **26 of 29** Prisma models reference users (verified 2026-12-29 against `main` `620de10a`; `Content`, `Creator` and `Domain` have no user reference; `PolicyNoticeSend` added by #977, `StaffAction` by #835-era changes). Verified: **21 runtime-active or operator-written, 5 legacy** — never written by the current backend (VoteLog, DirectMessage, Roster, UserReputation, Collection). The "25 of 28 / 20 runtime-active / 5 legacy" figure in the first paragraph of the Revision Note below is the 2026-12-01 count and is superseded by this one.

---

## Target State (What D1–D9 Requires)

**D1 — Account lifecycle:**
- Member-facing states: **active** or **permanently deleted** (no hibernation)
- Deletion is irreversible; no reactivation
- Admin suspensions are separate

**D2 — Deletion authorization:**
- Fresh authentication + consequence disclosure
- Single-use email verification link (30-min TTL)
- Session revocation on valid link
- Post-completion receipt email

**D3 — Public contributions:**
- Surviving posts/comments/quotes show "Deleted member" (not original identity)
- Unwithdrawn votes remain in aggregate totals
- Voter-to-account link severed (no reconstructing voting history)

**D4 — Post deletion and chat:**
- Deleted post leaves stable permalink placeholder
- Post-chat becomes read-only (no new messages, votes, or reactions)
- Independent quote-and-responses survive source deletion

**D5 — Direct messages:**
- No DM deletion, unsend, or hide *(current state: this holds on `main` — `deleteMessage` refuses direct messages and is author-only for post chat, `chatResolver.ts:440-441`)*
- Recipient retains DM history after sender's deletion
- DM room becomes read-only

**D6 — Social graph:**
- Remove all Buddy/Follow/Block relationships
- Cancel pending requests
- Shared DM rooms survive independently

**D7 — Moderation evidence (2026-12-16 amendment):**
- Preliminary incident-specific screening: max **14 elapsed days (14 × 24h)** from valid deletion authorization; trusted server UTC `authorizedAt`
- Qualified incident evidence: max **30 elapsed days (30 × 24h)** from the same valid authorization, inclusive of screening; earlier when purpose ends; longer only for a separate documented lawful exception
- Clocks never reset from retries, delayed completion, partial failures, late reports, moderator reopening, or backup restore
- Retain only the specific reported item and necessary context, restrict access, and remove the evidence when review ends, subject to any applicable legal requirement
- Ordinary account deletion continues in parallel; no account-wide hold
- **2026-12-25 launch scope update:** the 14-day screening window and 30-day ordinary maximum apply, in future incident-evidence design, **only to credible reports of serious misconduct or safety issues**. They are **design criteria until they are enforceable and verified**
- Author-deleted public-text quarantine: **out of release and current implementation scope**. The earlier conditional proposal (blocked, DO NOT IMPLEMENT) is historical context only and does not authorize implementation or changes to live retention

**D8 — Fulfillment:**
- Verified completion of every operation
- Post-completion receipt explaining what remains and why
- *Current state:* `StaffAction` is an append-only staff audit log and the moderator `disableUser`/`enableUser` write path shipped in #835, but no per-deletion verification ledger and no completion receipt exist on `main`

**D9 — Identifier reuse:**
- Old usernames reserved (cannot be reused)
- Email can register new account (new ID, no inherited data)
- Old profile URLs resolve to "Deleted member" (never rebind to new account)
- *Current state:* usernames are unique on the `User` record (`prisma/schema/user.prisma:7`) but nothing reserves a former username once a record is removed, and email reuse is governed only by the unique `email` index — there is no "Deleted member" profile state

---

## Critical Gaps (What Needs to Be Built)

1. **Account deletion workflow (D2):**
   - Fresh authentication check
   - Consequence disclosure UI
   - Email verification link (30-min TTL, single-use)
   - Session revocation
   - Deletion receipt email

2. **"Deleted member" disassociation (D3, D4, D5):**
   - Replace user attribution with "Deleted member" in Post, Comment, Quote, Vote, Message
   - Preserve aggregate vote counts
   - Sever voter-to-account link across all APIs and indexes
   - *Current state:* `deletePost`, `deleteComment` and `deleteQuote` only set `deleted: true` and leave the author reference in place (`postsResolver.ts:601-606`, `commentResolver.ts:188-193`, `quoteResolver.ts:163-169`); there is no "Deleted member" identity to point them at

3. **Read-only enforcement (D4, D5):**
   - Post-chat read-only after post deletion (UI + backend + subscriptions)
   - DM room read-only after account deletion
   - Prevent sending messages to deleted account
   - *Current state:* post-chat read-only after post deletion is implemented for new messages, reactions and typing — `assertPostChatOpen` refuses a deleted post's chat (`messageWrites.ts:37-44`; new post-chat rooms go through it at `messageWrites.ts:130-133` and `chatResolver.ts:466`) — but a deleted-account state for DMs does not exist, so there is nothing to enforce against

4. **Social graph cleanup (D6):**
   - Remove all Buddy/Follow/Block relationships (incoming and outgoing)
   - Cancel pending buddy requests
   - Update counts, indexes, and notifications

5. **Moderation evidence workflow (D7, 2026-12-16 amendment as narrowed 2026-12-25):**
   - Apply the 14/30-day limits **only to credible reports of serious misconduct or safety issues** (2026-12-25 launch scope update); they are design criteria until enforceable and verified
   - Detect such pending reports at valid deletion authorization and record trusted server UTC `authorizedAt`
   - Max 14-elapsed-day preliminary incident-specific screening hold from `authorizedAt`
   - Max 30-elapsed-day qualified-evidence retention from the same authorization, inclusive of screening; earlier when review ends
   - Retain only the specific reported item and necessary context; restrict access; automatic removal when review ends, subject to any applicable legal requirement; clocks never reset on retries/delayed completion/partial failures/late reports/moderator reopening/restore
   - Ordinary deletion runs in parallel; no account-wide hold; qualification and audit trail
   - Quarantine for member-deleted content is **out of release and current implementation scope** — not a build item; no implementation or change to live retention is authorized

6. **Username reservation and verified email reuse (D9):**
   - Reserve old usernames (smallest justifiable identifier)
   - Allow freshly verified email reuse with new internal ID
   - Prevent old profile URLs from rebinding to new accounts

---

## Proposed Approach (Stage A Deliverables)

**Deliverable 1:** **Data inventory** — **In Progress** (`01-data-inventory.md`, PR #984 open, draft; #817 closed 2026-12-02 against the earlier text; reconciled per PO review 2026-11-24, #817 fields 2026-11-30, main-baseline revalidation 2026-12-01)
- Every claim labeled ✅ verified runtime / 📋 schema-only / ⚠️ legacy
- Retention analyses: TermsAcceptance, VoteLog, UserReputation/`conductScore`
- Backup questionnaire for founder/infra *(written 2026-11-24, when no in-repo backups existed — superseded: the backup/restore tooling and scheduled job are in the repo since #870; the open infra questions are listed under "Open Questions" item 3 and O7)*
- Policy mapping matrix (D1–D9 per model)
- Dependencies and cross-references
- **Reconciled count for this document set:** 26 of 29 models reference users (verified on `main` `620de10a`). `01-data-inventory.md` still records the 2026-12-01 count, 25 of 28, until #984 merges; its review also asks for the manual closure path, `PolicyNoticeSend` and the fixed security findings to be brought up to date

**Deliverable 2:** **Authorization/security assessment** — **In Progress**: draft `02-authorization-security-assessment.md` under review in [PR #985](https://github.com/QuoteVote/quotevote-next/pull/985) (branch `issue-818-docs-only`); D7 amendment coverage added 2026-12-23; #818 not accepted or implemented. The prerequisite code lives in a separate PR, [#986](https://github.com/QuoteVote/quotevote-next/pull/986) (branch `issue-818-authorization-security`)
- Map existing auth patterns against D2 requirements
- Identify missing fresh-login checks, email-link tokens, session revocation
- Assess CSRF protection, rate limiting, audit logging
- Assess D7 evidence isolation, permissions, trusted UTC `authorizedAt` and the 14/30 elapsed-day limits, which by the 2026-12-25 launch scope update cover only credible reports of serious misconduct or safety issues; quarantine for member-deleted content is out of release and current implementation scope

**Deliverable 3:** **Conditional deletion state machine/runbook** — **In Progress**: draft `03-deletion-state-machine.md` revised for amended D7 2026-12-23, under review in [PR #987](https://github.com/QuoteVote/quotevote-next/pull/987) (branch `issue-819-operator-runbook`); #819 not accepted or implemented
- **Manual intake and response procedure for v2.0** (added to #819 on 2026-12-25 and owed by the runbook): request received at `admin@quote.vote` → case opened in the restricted request log → ownership confirmed → account closed with the available administrative process → member emailed within 30 days with what was deleted and what remains. Placeholders remain for the mailbox owner, operator, escalation contact, verification method and log location
- Design workflow for the later self-service flow: fresh auth → confirmation → email link → access revocation → per-domain operations → verification → receipt
- Mark each step as implemented/manual/proposed
- Document idempotency, retries, failure recovery
- No executable production commands

**Deliverable 4:** **Retention and GDPR analysis** — **In Progress**: newly drafted `04-data-retention-privacy-compliance.md` 2026-12-23, under review in [PR #988](https://github.com/QuoteVote/quotevote-next/pull/988) (branch `issue-820-retention-gdpr`); #820 not accepted or implemented
- Active/archived/backup/security-legal-hold data
- Special-category implications (civic posts/votes = Article 9 opinions)
- Username reservation justification
- Backup tooling that exists in the repo (#870), what it does not answer (deployed schedule, keep period, storage, restore tests) and proposed retention
- What the live Privacy Notice already states about retention, measured against actual behavior
- Member-deleted-content quarantine is out of release and current implementation scope (2026-12-25 launch scope update); the earlier legal/engineering gates are recorded as historical context only

**Deliverable 5:** **Synthetic-data fixtures and QA plan** — **In Progress**: [#821](https://github.com/QuoteVote/quotevote-next/issues/821) open; PR [#972](https://github.com/QuoteVote/quotevote-next/pull/972) (not a draft; `docs/backend/account-deletion-qa.md` plus baseline tests) was approved by the reviewer on 2026-12-25 and CI is green, but it is **not merged**. Assignee `sandy4242`
- Test scenarios for D1–D9 with synthetic accounts
- Distinguish executed tests from proposed tests
- Edge cases: day 0/8/15/29/30 expiry boundaries, pending reports, late reports, restore replay, fail-closed checks that no member-deleted-content quarantine exists, late DM reports

**Deliverable 6:** **Privacy Notice readiness assessment** — **In Progress**: draft `05-privacy-notice-readiness.md` under review in [PR #989](https://github.com/QuoteVote/quotevote-next/pull/989) (branch `issue-822-privacy-notice-readiness`); #822 not accepted or implemented. The Privacy Notice was **published** on 2026-12-24 (#970, `3a65562b`; #566 closed as done), so the assessment is about corrections to live copy, ranked by risk
- Which published claims are demonstrably supported now
- Which require implementation or an operator procedure before the copy is accurate
- Which require legal review
- Coordinate with the published notice (#566, closed) and Terms (#565, closed); this issue authorizes no change to legal copy

---

## Open Questions for Founder/Legal

**Questions answered by the essay/founder decisions:**

- ✅ **GDPR Article 9 implications** — Civic posts/votes may disclose special-category opinions. Essay explicitly flags this as "requiring particular analysis." The 30-day policy does not establish GDPR compliance by itself. Legal analysis still needed, but the issue is acknowledged.
- ✅ **"Deleted member" anonymization** — Essay explicitly states: "'Deleted member' is disassociation, not a guarantee of GDPR anonymization." Text content remains identifying; third-party copies exist. This limitation is acknowledged.
- ✅ **D7 timing and quarantine policy** — Founder amendment (2026-12-16): preliminary screening is at most **14 elapsed days (14 × 24h)** and qualified evidence at most **30 elapsed days (30 × 24h)** from valid deletion authorization (trusted server UTC `authorizedAt`), inclusive of screening, with clocks never reset by retries, delayed completion, partial failures, late reports, moderator reopening or backup restore. This supersedes earlier D7 timing, timezone and completion-anchor wording.
- ✅ **Launch scope update (2026-12-25, top of #576)** — for v2.0, account closure and eligible deletion requests use the manual email process in #566 (tracked in #819); the self-service flow stays tracked for later. The 14-day screening window and 30-day ordinary maximum are limited to **credible reports of serious misconduct or safety issues**: retain only the specific reported item and necessary context, restrict access, and remove the evidence when review ends, subject to any applicable legal requirement — design criteria until enforceable and verified. Any separate quarantine for member-deleted content is **out of release and current implementation scope**; the earlier conditional proposal is historical context and does not authorize implementation or changes to live retention. This narrows the 2026-12-16 quarantine wording recorded in older revisions of this summary.

**Questions still open:**

1. **TermsAcceptance retention** — analysis drafted (2026-11-24): the record retains `userId`, `termsVersion`, SHA-256 `termsHash`, `acceptedAt`, `source` (no IP/UA); it exists to prove which Terms version a member accepted; candidate GDPR Art. 6(1)(c) contractual record. Awaiting legal sign-off: retain-disassociated vs. delete with account.

2. **VoteLog retention** — analysis drafted (2026-11-24): never written by the current backend; legacy token-economy audit log with no active consumer; the "financial record" claim is weak. Recommendation: treat as deletable personal data unless legal says otherwise.

3. **Backup retention** — ~~verified (2026-11-24) that **no backup mechanism exists in the repository** (externally hosted DB; no scripts/cron/dumps)~~ **superseded:** the backup and restore tooling is in the repository (#870, #902, #919): `pnpm db:backup`, `pnpm db:restore` with a restore check, a scheduled job image (`Dockerfile.backup`, `scripts/backup-job.sh`) that writes encrypted archives and prunes them after `BACKUP_KEEP_DAYS` (14 by default), documented in `docs/deployment.md`. The repository cannot show what is deployed. **Founder/infra must confirm:** (a) whether the scheduled job is deployed and on what schedule, (b) the effective keep period and whether provider snapshots or other copies exist, (c) where the archives are stored and who can read them, and (d) whether a restore has been tested and when. The deletion-replay principle is approved by the essay; how a completed deletion is reapplied to a restored copy is not implemented anywhere and remains a policy-plus-design question (O7).

4. **Legacy models** — **answered by verification (2026-11-24) and updated on `main` `620de10a`:** `DirectMessage` is dead (no Mongoose model, no GraphQL exposure, no frontend usage). `Roster` retirement has mostly happened: the frontend uses the Buddy and UserBlock APIs (#582, merged 2026-11-09) and `getRoster` was removed (#900), so no roster query remains in the frontend or the GraphQL API and there are zero runtime writes; the collection, its models and the audit/backfill/rollback scripts remain. **The only remaining founder decision is whether to drop the legacy `rosters` rows** (and the dormant model and schema types) once infra confirms whether production still holds any (O4). The earlier question of running the backfill first vs. retiring after UI weaning no longer applies.

5. **UserReputation/`conductScore`** — verified the current backend never writes it, but reads stored legacy rows or **computes the score on the fly** (displayed on profiles). Founder decision: delete stored rows with the account **and** retire the on-the-fly calculation, or keep the concept.

6. **D7 timing anchor and remaining gates** — **policy anchor resolved by the 2026-12-16 amendment and narrowed by the 2026-12-25 launch scope update:** both ordinary D7 clocks start at **valid deletion authorization** (trusted server UTC `authorizedAt`), not verified completion: max **14 elapsed days** preliminary screening and max **30 elapsed days** qualified evidence inclusive of screening — **only for credible reports of serious misconduct or safety issues** — with only the specific reported item and necessary context retained, access restricted and the evidence removed when review ends. The earlier essay cross-check wording and the earlier any-unresolved-report trigger are superseded historical context only. The limits are design criteria until enforceable and verified, so the open items are implementation/legal gates (trusted UTC clock and immutable `authorizedAt`/ledger, incident-scoped isolated store, qualification/audit, automatic removal when review ends, restore replay, lawful-exception process). Quarantine for member-deleted content is out of release and current implementation scope; there is no open quarantine gate to answer.

7. **Manual closure and the live 30-day promise** — **new (2026-12-29, from the 2026-12-25 launch scope update and the live notice):** the Privacy Notice already promises a manual closure and deletion process with a reply within 30 days, while the repository shows only the access-closing half (`disableUser`) and the #959 reputation/invitation utility. #819 asks who owns the mailbox, who operates in production, who is the escalation contact, how ownership is verified and where the restricted request log lives. These are founder/infra staffing facts to confirm privately (the repository is public); only the outcome comes back into these documents. Open review point for #986: whether the manual process should use a distinct deletion state instead of `disabled` (which `enableUser` can currently reverse).

---

## Next Steps

1. ~~PO review of Deliverable 1~~ **Complete (2026-11-24)** — corrections applied; **#817 accepted/closed 2026-12-02 against the earlier inventory text**. The reconciled `01-data-inventory.md` (#984) is still an open draft and must be re-accepted before Deliverable 1 is called done
2. **Deliverable 2: authorization/security assessment** — **In Progress**: draft under review in [PR #985](https://github.com/QuoteVote/quotevote-next/pull/985) (D7 amendment coverage added 2026-12-23; #818 not accepted/implemented); prerequisite code in [PR #986](https://github.com/QuoteVote/quotevote-next/pull/986)
3. **Deliverable 3: state machine/runbook** — **In Progress**: draft revised for amended D7 (2026-12-23), under review in [PR #987](https://github.com/QuoteVote/quotevote-next/pull/987) (#819 not accepted/implemented); owes the manual intake and response procedure from #819
4. **Deliverable 4: retention and GDPR analysis** — **In Progress**: draft under review in [PR #988](https://github.com/QuoteVote/quotevote-next/pull/988) (#820 not accepted/implemented; legal/founder decisions still open)
5. **Founder/legal decisions** on the refined open questions above (D7 policy anchor resolved and scope narrowed; implementation/legal gates open; O4 reduced to the legacy `rosters` rows; O7 reduced to deployed backup facts)
6. **Continue with Deliverables 5–6** — both **In Progress** in open PRs: Deliverable 5 (#821) in PR #972, approved 2026-12-25, not merged; Deliverable 6 (#822) in PR #989, draft under review against the live notice
7. **Land the Stage A PRs in dependency order** — #986, then #985 and #984, then #987, #988, #989, then #983 last (see the README's branch layout table). None of the deliverables is accepted or implemented until its PR is merged
8. **Stage A exit gate:** inventory, code-backed behavior map, proposed runbook, synthetic QA plan, identified risks, and targeted follow-up tickets reviewed (without declaring production readiness)

**Stage A exit does not authorize production deletion.** A separate production exit gate requires founder/policy and legal review, implemented behavior passing synthetic tests, and an assigned responsible operator.

**In the meantime (2026-12-25 launch scope update):** v2.0 account closure and eligible deletion requests are handled by the manual email process that the live Privacy Notice describes. Running that process is operational work tracked in #819, not an outcome of this Stage A documentation.

---

## Technical Detail

Deliverables 1–4 and 6 are **not in this branch**: each lives on its own per-issue branch of the fork and is proposed to `main` in its own PR, all open on 2026-12-29. #983 **merges last**. Until #984, #985, #987, #988 and #989 have merged, the paths below do not resolve on `main`; use the PR links.

For the full technical inventory with model-by-model analysis, current deletion behavior, policy mapping matrix, and dependencies (Deliverable 1):

- **In review:** [`01-data-inventory.md` in PR #984](https://github.com/QuoteVote/quotevote-next/pull/984) (open, draft)
- **Path once merged:** `docs/issue-576-account-deletion/01-data-inventory.md`

For the D2 authorization/security assessment (Deliverable 2):

- **In review:** [`02-authorization-security-assessment.md` in PR #985](https://github.com/QuoteVote/quotevote-next/pull/985) (open, draft); prerequisite code in [PR #986](https://github.com/QuoteVote/quotevote-next/pull/986)
- **Path once merged:** `docs/issue-576-account-deletion/02-authorization-security-assessment.md`

For the conditional deletion state machine and runbook (Deliverable 3):

- **In review:** [`03-deletion-state-machine.md` in PR #987](https://github.com/QuoteVote/quotevote-next/pull/987) (open, draft)
- **Path once merged:** `docs/issue-576-account-deletion/03-deletion-state-machine.md`

For the retention and GDPR analysis (Deliverable 4):

- **In review:** [`04-data-retention-privacy-compliance.md` in PR #988](https://github.com/QuoteVote/quotevote-next/pull/988) (open, draft)
- **Path once merged:** `docs/issue-576-account-deletion/04-data-retention-privacy-compliance.md`

For the Privacy Notice readiness assessment (Deliverable 6):

- **In review:** [`05-privacy-notice-readiness.md` in PR #989](https://github.com/QuoteVote/quotevote-next/pull/989) (open, draft)
- **Path once merged:** `docs/issue-576-account-deletion/05-privacy-notice-readiness.md`

For the synthetic-data fixtures and QA plan (Deliverable 5, #821):

- **In review:** [`docs/backend/account-deletion-qa.md` in PR #972](https://github.com/QuoteVote/quotevote-next/pull/972) (open, approved 2026-12-25, not merged). It lives outside `docs/issue-576-account-deletion/`

Umbrella companions that are in this branch: [`README.md`](README.md), [`stage-a-roadmap.md`](stage-a-roadmap.md), [`stage-b-roadmap.md`](stage-b-roadmap.md), [`stage-c-roadmap.md`](stage-c-roadmap.md), [`stage-d-roadmap.md`](stage-d-roadmap.md) and [`founder-decision-requests.md`](founder-decision-requests.md).

---

## References

- [Issue #576: Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)
- [Issue #566: Privacy Notice](https://github.com/QuoteVote/quotevote-next/issues/566) — closed as done; published at `/privacy` by [PR #970](https://github.com/QuoteVote/quotevote-next/pull/970) (merged 2026-12-24, `3a65562b`); superseded draft [PR #569](https://github.com/QuoteVote/quotevote-next/pull/569) is closed unmerged
- [Live Privacy Notice source](https://github.com/QuoteVote/quotevote-next/blob/main/quotevote-frontend/src/app/privacy/page.tsx) — manual closure and deletion process at lines 567-634 (request at 573-582, 30-day reply at 585-591)
- [Issue #565: Terms of Service](https://github.com/QuoteVote/quotevote-next/issues/565) — closed; published at `/terms` by PR #970; versioned acceptance tracked in #573
- [Issue #819: manual intake, operator handling and request log](https://github.com/QuoteVote/quotevote-next/issues/819) — open
- [Issue #508: Social-model migration](https://github.com/QuoteVote/quotevote-next/issues/508) — closed; [PR #582](https://github.com/QuoteVote/quotevote-next/pull/582) merged 2026-11-09
- [Issue #870: scheduled backups and restore](https://github.com/QuoteVote/quotevote-next/issues/870) — closed; shipped by PRs #902, #919 and #954, documented in `docs/deployment.md`
- Founder's essay: *What the Room Remembers* (attached to issue)
