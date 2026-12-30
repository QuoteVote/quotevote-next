# Stage A: Documentation and Audit Roadmap

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Branch:** `issue-576-account-deletion-audit` (PR #983 — this roadmap is an umbrella document)  
**Baseline reconciled against:** `upstream/main` `620de10a` (2026-12-29)  
**Purpose:** Inspect, document, and design — without production mutation  
**Exit Gate:** All deliverables reviewed (does not authorize production deletion)

**Launch scope update (2026-12-25, recorded at the top of #576) — controlling where it narrows the earlier text:** for v2.0, account closure and eligible deletion requests use the **manual email process** in #566 (published in the Privacy Notice at `/privacy`, live since #970 on 2026-12-24); intake, operator handling and the request log are tracked in **#819**; the self-service flow (D2) stays tracked in #576 for later delivery. The **14-day screening window and 30-day ordinary maximum** apply, in future incident-evidence design, **only to credible reports of serious misconduct or safety issues** (retain only the specific reported item and necessary context, restrict access, remove the evidence when review ends, subject to any applicable legal requirement) and are **design criteria until they are enforceable and verified**. Any separate **quarantine for member-deleted content is out of release and current implementation scope**; the earlier conditional proposal is historical context and does not authorize implementation or changes to live retention.

**Branch layout:** this umbrella branch carries `README.md`, `00-executive-summary.md`, this roadmap, the Stage B/C/D roadmaps and `founder-decision-requests.md`. Each deliverable lives on its own per-issue branch of the fork, one file per branch — see the branch layout table in [`README.md`](README.md). In particular, `issue-818-authorization-security` is **not** a documentation branch: it carries the #818 account-status hardening **code** ([PR #986](https://github.com/QuoteVote/quotevote-next/pull/986), open, draft); the Deliverable 2 document lives on `issue-818-docs-only` ([PR #985](https://github.com/QuoteVote/quotevote-next/pull/985)).

---

## 📋 Deliverable 1: Evidence-Linked Data Inventory

- [x] Map all Prisma models with user references
- [x] Document current deletion behavior per model
- [x] Identify existing soft-delete flags and mutations
- [x] Map denormalized arrays (followingIds, userIds, readBy)
- [x] Document legacy models (DirectMessage, Roster)
- [x] Create policy mapping matrix (D1–D9 per model) *("per model" rests on the 2026-12-01 pass, which covered 25 of 28; `PolicyNoticeSend` has no row until #984 merges)*
- [x] Identify critical gaps blocking Stage B
- [x] Document dependencies and cross-references
- [x] List open questions for founder/legal
- [x] Write executive summary for PO review
- [x] Write technical deep-dive for implementation reference

**Issue Requirements:**
- ✅ Evidence-linked data inventory of every direct/indirect account reference
- ✅ For each: owner, identifier/reference, provenance, visibility, dependencies, current code behavior, required policy outcome, retention basis, unknowns
- ✅ Exclude real PII/secrets from public issue

**Essay Principles:**
- ✅ "Don't promise what the house cannot deliver" — inventory shows current capabilities
- ✅ "Distinguish live-system completion from backup/processor expiration" — note backup/processor unknowns

**Status:** ⏳ **In Progress** — revised per PO review (2026-11-24); upgraded for **#817** (2026-11-30); **revalidated against current `main` and accepted (2026-12-01)** — #817 was closed as completed on 2026-12-02 against that text. The reconciled file `01-data-inventory.md` is nonetheless an **open draft PR, [#984](https://github.com/QuoteVote/quotevote-next/pull/984)** (its own header reads "In Progress"), with changes requested on 2026-12-25, and has not been re-accepted or merged; the status is therefore **In Progress**, not "Accepted". The 2026-11-30 "Vote has no write path" correction was itself corrected by the revalidation (voting is implemented, `voteResolver.ts`); the counts recorded in `01-data-inventory.md` are 25 user-referencing models of 28, 20 runtime-active, 5 legacy. **Current count on `main` `620de10a` (verified 2026-12-30):** **29 models, 26 user-referencing** — 21 runtime-active or operator-written and 5 legacy — because #977 added `PolicyNoticeSend` / `policy_notice_sends` (`prisma/schema/user.prisma:112-125`). Security/privacy findings routed by the reviewer to #851–#855 — **all five issues are closed** (#851 `getRoster` removed by #900; #852 read receipts private in #876 and no longer recorded since #943; #853 Invisible activity times hidden by #871; #854 addresses redacted in logs by #858; #855 bookmarks viewer-only since #872). See the verification logs (2026-11-24, 2026-11-30, 2026-12-01) in `01-data-inventory.md`; #984 owes the updates listed under Notes.

**PO-review rework checklist (2026-11-24) — historical record of what was done then:**
- [x] Correct model count in executive summary: 22 → **24 of 27** user-referencing models *(2026-11-24 count; revised to 25 of 28 on 2026-12-01 and to **26 of 29** on `main` `620de10a` — see the Status line above)*
- [x] Add evidence labels throughout: ✅ verified runtime (file:line) / 📋 schema-only / ⚠️ legacy-dead
- [x] Remove quotation-notification and dedicated removal-request items from gap lists (intentionally out of policy; voluntary removal via DMs stays)
- [x] Add TermsAcceptance retention analysis — retained fields (`userId`, `termsVersion`, SHA-256 `termsHash`, `acceptedAt`, `source`; no IP/UA), purpose (proof of which terms version accepted), Art. 6(1)(c) contractual-record candidacy; see `docs/backend/terms-acceptance.md` *(2026-12-30: that file lists `source` as `direct_registration` | `invite_completion`; the enum on `main` also has `reacceptance`, `prisma/schema/enums.prisma:92-96`)*
- [x] Add VoteLog retention analysis — verified: never written by the current backend, no GraphQL exposure, no frontend usage; legacy token-economy audit log; the "financial record" claim is weak
- [x] Add UserReputation/`conductScore` analysis — verified: never written by the current backend (tests/scripts only); stored legacy rows read raw, or computed on the fly and **not saved**; `conductScore` (baseline 300/500, vote-ratio + content-count adjustments, 40% weight) exposed on profile queries; `getUserReputation` query declared with **no resolver**
- [x] Reclassify Roster: ⚠️ legacy — ~~GraphQL-exposed and read by 4 frontend components~~ **superseded:** the frontend moved to `GET_BUDDY_LIST` (2026-12-01) and, since PR #582 merged (2026-11-09), uses the Buddy and UserBlock APIs for reads and writes alike; nested type-field resolvers are dropped at schema build (#842), and #851/#900 (`cc0e2b66`) removed `getRoster`. No roster query remains in the frontend or the GraphQL API. What is left on `main` `620de10a`: the `rosters` collection, the Mongoose `Roster` model, unused `Roster`/`DeletedRoster`/`RosterInput` schema types and the audit/backfill/rollback/seed scripts. Zero current runtime writes; idempotent `roster:backfill` writes BuddyRelationship/UserBlock and never mutates rosters. The remaining founder decision (O4) is only whether to drop the legacy rows
- [x] Reclassify DirectMessage: ⚠️ dead model — schema + Prisma relation only; no Mongoose model, no GraphQL type, no resolver, no frontend usage (`ChatList.tsx`'s `isDirectMessage` is an unrelated local helper)
- [x] Document backup situation: the original no-tooling finding was superseded by #870/#902/#919 (encrypted backup/restore scripts, pruning after `BACKUP_KEEP_DAYS` — 14 by default — and a scheduled-job image `Dockerfile.backup`/`scripts/backup-job.sh`; verified in the repo on `main` `620de10a`: `scripts/db-backup.ts`, `scripts/db-restore.ts`, `app/data/utils/databaseBackup.ts`, `docs/deployment.md` "Backups and restore"); deployed schedule, effective keep period, archive storage location, restore testing and deletion replay remain founder/infra questions, not inferred answers

---

## 📋 Deliverable 2: Authorization/Security Assessment

- [x] Map existing authentication patterns (requireAuth, requireUserId)
- [x] Document current authorization checks per mutation
- [x] Identify missing fresh-login checks for account deletion
- [x] Assess server-trusted target ID resolution (never client-selected)
- [x] Document email verification link requirements (30-min TTL, single-use)
- [x] Assess token generation and storage patterns
- [x] Document token invalidation on resend
- [x] Assess session revocation mechanisms
- [x] Identify CSRF protection patterns
- [x] Assess rate limiting patterns (existing sendMessage limit)
- [x] Document audit logging capabilities
- [x] Assess OAuth-specific behavior (if applicable)
- [x] Document manual identity verification procedures
- [x] Assess legally authorized representative workflows
- [x] Identify privilege gating for admin/moderator actions
- [x] Document restricted evidence storage requirements
- [x] Assess data export/erasure access paths
- [x] Identify security gaps for D2 workflow
- [x] Write security assessment document → `02-authorization-security-assessment.md`

**Status:** ⏳ **In Progress** — draft `02-authorization-security-assessment.md` under review in [PR #985](https://github.com/QuoteVote/quotevote-next/pull/985) (branch `issue-818-docs-only`, open, draft, changes requested 2026-12-25); **#818 not accepted or implemented**. Prerequisite code is proposed separately in [PR #986](https://github.com/QuoteVote/quotevote-next/pull/986) (branch `issue-818-authorization-security`, open, draft) and is not on `main`.

**Initial investigation (2026-11-24; historical findings feeding the write-up):** these bullets preserve the original audit trail, not the current upstream state. They are kept as written on 2026-11-24; the revalidated [main]/[branch] distinctions and resolved findings are in `02-authorization-security-assessment.md`. As of `main` `620de10a` (verified 2026-12-30): the two `accountStatus` bullets below were superseded by #835 and #978 (disabled accounts are refused in the GraphQL context and on subscriptions; `disableUser`/`enableUser` exist as the moderator write path with `StaffAction` rows — `disabled` is now also how staff close an account on a deletion request); and the audit-log bullet was superseded in part by the append-only `StaffAction` log (#835-era changes, `app/data/utils/staffActions.ts`), which covers staff decisions only — a per-deletion D8 verification ledger still does not exist.
- Stateless JWT auth: 15-min access tokens, 7-day refresh tokens; no session store, no revocation list, no token version — D2 "session revocation" has no existing mechanism
- ~~GraphQL context hydration selects `accountStatus` but **never checks it** — a disabled account retains full mutation access ≤15 min (new follow-up issue candidate)~~ **superseded by #835** (`context.ts:124-126`)
- ~~No write path anywhere sets `accountStatus: 'disabled'` — the field is enforcement-read but not admin-writable~~ **superseded by #835** (`disableUser`/`enableUser`, `userResolver.ts:1288-1355`)
- Refresh path does re-check the DB (disabled/missing user rejected) — killing refresh is immediate
- SendGrid fully wired (invites, investor contact, password reset); password-reset flow (1-hour single-use JWT + password fingerprint, rate-limited 3/hour per email) is the precedent for the D2 30-min single-use deletion link
- MongoDB-backed rate limiter (atomic upserts, TTL index, restart- and cross-instance-safe, fail-open) already enforced on messages (10/min), invites (10/hour), contact form, password reset — proven pattern for a deletion-mutation limit
- ~~No CSRF middleware — largely moot: auth is Bearer-header, not cookie; CORS single-origin with credentials~~ **Revalidated 2026-12-16 ([main]):** Apollo's built-in CSRF prevention remains enabled and #107/#918 tests reject simple non-JSON GraphQL/REST requests. Backend API auth uses a Bearer token read from frontend `localStorage`, but the frontend also writes JavaScript-readable `qv-token`/`qv-refresh` cookies (`SameSite=Lax`) for Next.js proxy routing/renewal. CORS, SameSite and cookie/localStorage cleanup are separate controls; none supplies deletion-token replay protection. See assessment §1.1a and §1.5.
- Authorization pattern: `requireUserId` + ownership compare + admin override (`context.user.admin === true` bypasses every ownership check)
- No audit-log infrastructure beyond winston file logs — D8's verification ledger must be new (proposed, not existing) *(2026-12-30: superseded in part — the append-only `StaffAction` log exists, `app/data/utils/staffActions.ts:15-36`; D8's per-deletion verification ledger is still new)*
- Only Solid Pod OIDC exists (backend as OAuth client); no social sign-in; Solid resolver auth checks are informal (plain `Error`, not `GraphQLError`)

**Issue Requirements:**
- [x] Authorization/security assessment deliverable
- [x] D2: "Require fresh authentication through the member's supported sign-in method"
- [x] D2: "Single-use, account/action-bound email confirmation link... expires after 30 minutes"
- [x] D2: "The server resolves the target account from trusted authentication/authorization context, never a client-selected user ID"
- [x] D2: "Issuing another link invalidates earlier links"
- [x] D2: "Resending requires fresh authentication"
- [x] D2: "Until a valid link is used, the member may cancel"
- [x] D2: "Technical review must specify authentication freshness, CSRF/token replay protection, token secrecy, rate limiting, invalidation, OAuth-specific behavior, manual recovery, revocation and auditability"

**Essay Principles:**
- [x] "Distinguish a member-facing default from a valid privacy, safety, copyright, or legal request"
- [x] "Requests by legally authorized representatives require human review and verification of authority"
- [x] "Minimize proof retained and avoid disclosing other members' data"

---

## 📋 Deliverable 3: Conditional Deletion State Machine/Runbook

- [x] Design state machine: pending → emailSent → emailVerified → inProgress → completed
- [x] Document fresh authentication step
- [x] Document consequence disclosure step (what survives, what's removed)
- [x] Document email verification link step (30-min TTL, single-use)
- [x] Document access revocation step (session invalidation)
- [x] Document per-domain operations:
  - [x] Disassociate public contributions (Post, Comment, Quote, Vote, Message)
  - [x] Remove social graph edges (Buddy/Follow/Block)
  - [x] Handle pending reports (amended D7 parallel screening track; 14/30 elapsed days from valid deletion authorization — by the 2026-12-25 launch scope update limited to credible reports of serious misconduct or safety issues, as design criteria until enforceable and verified)
  - [x] Reserve username; permit freshly verified email reuse as a new internal identity (D9)
  - [x] Revoke sessions and credentials
  - [x] Trigger moderation evidence workflow
  - [x] Update counts and indexes
- [x] Document idempotency requirements (retries converge)
- [x] Document partial-failure recovery (resume from checkpoint)
- [x] Document cross-store verification (every operation verified)
- [x] Document evidence of completion (what proves it's done)
- [x] Document preflight checks (what must be true before starting)
- [x] Document failure modes and recovery strategies
- [x] Document timing edge cases (network failures, timeouts)
- [x] Mark each step as implemented/manual/proposed
- [x] Ensure no executable production commands included
- [x] Write runbook document → `03-deletion-state-machine.md`

**Issue Requirements:**
- [x] Conditional deletion state machine/runbook deliverable
- [x] D2: "Approved self-service sequence" (5 steps)
- [x] D8: "Complete requires verification of every required active-system operation"
- [x] D8: "Design idempotent execution, partial-failure retries/resume, cross-store checks"
- [x] D8: "A button click, closed session, soft-delete flag or request accepted event is insufficient"
- [x] "Do not include executable production deletion commands"

**Essay Principles:**
- [x] "Distinguish live-system verified completion from later restricted backup/processor expiration"
- [x] "Separate live-system verified completion from later restricted backup/processor expiration"
- [x] "No self-service recovery period"

---

## 📋 Deliverable 4: Retention and GDPR Analysis

**Status (2026-12-30):** drafted as `04-data-retention-privacy-compliance.md` (2026-12-23); **In Progress** — under review in [PR #988](https://github.com/QuoteVote/quotevote-next/pull/988) (branch `issue-820-retention-gdpr`, open, draft, changes requested 2026-12-25); **#820 not accepted or implemented**. Legal/founder decisions remain open; checklist items stay unchecked pending review/resolution. Member-deleted-content quarantine is **out of release and current implementation scope** (2026-12-25 launch scope update); the earlier conditional proposal is historical context only.

- [ ] Inventory active data (what's in the database)
- [ ] Inventory archived data (what's been soft-deleted)
- [ ] Document current backup tooling and schedules (`scripts/db-backup.ts`, `scripts/db-restore.ts`, `scripts/backup-job.sh`, `Dockerfile.backup` since #870; deployed schedule is an infra fact — O7)
- [ ] Document current backup retention periods (`BACKUP_KEEP_DAYS` defaults to 14 in the scheduled job; effective period is an infra fact — O7)
- [ ] Inventory security data (logs, audit trails, rate-limit counters)
- [ ] Inventory legal hold data (reports, and any qualified evidence once the D7 design for credible reports of serious misconduct or safety issues is enforceable)
- [ ] Inventory external processor data (SendGrid, search indexes, caches)
- [ ] Analyze TermsAcceptance retention basis (contractual obligation vs. personal data)
- [ ] Analyze VoteLog retention basis (financial record vs. personal data)
- [ ] Analyze Article 9 special-category implications (civic posts/votes as opinions)
- [ ] Determine lawful basis for processing Article 9 data
- [ ] Analyze "Deleted member" anonymization (disassociation vs. true anonymization)
- [ ] Assess third-party copies and text content
- [ ] Analyze username reservation justification (GDPR Art. 6 lawful basis)
- [ ] Assess smallest justifiable reservation identifier
- [ ] Analyze post-deletion email-address processing (receipt email)
- [ ] Propose justified retention schedule for founder/legal review
- [ ] Document backup restoration replay requirements
- [ ] Assess GDPR applicability (data minimization, storage limitation, access, erasure)
- [ ] Document GDPR Articles 12/17 requirements
- [ ] Identify rights exceptions
- [ ] Assess processor/backup obligations
- [ ] Write GDPR analysis document

**Issue Requirements:**
- [ ] Retention and GDPR analysis deliverable
- [ ] D7: "Assess actual GDPR applicability, lawful basis and data minimization/storage limitation"
- [ ] D7 (2026-12-16 amendment, 2026-12-25 launch scope update): the preliminary 14-day screening window and 30-day ordinary maximum apply, in future incident-evidence design, only to credible reports of serious misconduct or safety issues and are design criteria until enforceable and verified; they are policy choices, not GDPR statutory deadlines, and legal review remains required
- [ ] D7 (2026-12-25 launch scope update): any separate quarantine for member-deleted content is out of release and current implementation scope; no implementation or change to live retention is authorized, and the earlier conditional proposal is historical context only
- [ ] D7: "Posts and votes may disclose Article 9 special-category opinions, requiring particular analysis"
- [ ] D7: "'Deleted member' is disassociation, not a guarantee of GDPR anonymization"
- [ ] D7: "The 30-day policy by itself does not establish GDPR compliance"
- [ ] D8: "Minimize and justify any post-deletion email-address processing"
- [ ] D9: "Implement the smallest justifiable reservation identifier, subject to GDPR lawful-basis and retention review"
- [ ] "Identify exact current backup schedules and propose a justified retention schedule for founder/legal review" *(the tooling is in the repo since #870: `scripts/db-backup.ts`, `scripts/db-restore.ts`, `scripts/backup-job.sh`, `Dockerfile.backup`, `app/data/utils/databaseBackup.ts`, with `BACKUP_KEEP_DAYS` defaulting to 14; the deployed schedule, effective keep period, archive storage location and restore tests are infra facts still to confirm — O7)*
- [ ] "Verify restored-backup deletion replay before restored data becomes available to ordinary application use"

**Essay Principles:**
- [ ] "GDPR compliance and several exceptional workflows still require technical and legal review"
- [ ] "The 30-day policy by itself does not establish GDPR compliance"
- [ ] "No blanket claim of anonymization or GDPR compliance"
- [ ] "Founder policy vs. GDPR compliance are separate analyses"

---

## 📋 Deliverable 5: Synthetic-Data Fixtures and QA Plan

**Status (2026-12-30):** ⏳ **In Progress** — #821 is open (assignee `sandy4242`). PR [#972](https://github.com/QuoteVote/quotevote-next/pull/972) (branch `issue#821`; `docs/backend/account-deletion-qa.md` plus synthetic fixtures and baseline tests) was **approved by the reviewer on 2026-12-25** and CI is green, but it is **not merged**. It lives outside `docs/issue-576-account-deletion/`. The checkboxes below describe the original scope and are not ticked here.

- [ ] Design synthetic account fixture: account with posts, comments, quotes, votes
- [ ] Design synthetic account fixture: account with DMs (sender and recipient)
- [ ] Design synthetic account fixture: account with social relationships (Buddy/Follow/Block)
- [ ] Design synthetic account fixture: account with pending reports (reporter and reported)
- [ ] Design synthetic account fixture: account with legacy data (Roster, DirectMessage) and the other no-runtime-write models (UserReputation, VoteLog, Collection)
- [ ] Design test scenario: D1 account state transitions (active → deleted)
- [ ] Design test scenario: D2 fresh auth, email link, cancellation before activation
- [ ] Design test scenario: D3 disassociation of public contributions, aggregate preservation
- [ ] Design test scenario: D4 post deletion tombstone, chat read-only enforcement
- [ ] Design test scenario: D5 DM preservation, read-only enforcement
- [ ] Design test scenario: D6 social graph cleanup, count updates
- [ ] Design test scenario: D7 max 14-elapsed-day preliminary screening and max 30-elapsed-day qualified retention from valid deletion authorization (`authorizedAt`) **for credible reports of serious misconduct or safety issues only**, automatic expiry, non-reset/restore behavior, and fail-closed checks confirming no member-deleted-content quarantine exists
- [ ] Design test scenario: D8 idempotent execution, partial-failure recovery
- [ ] Design test scenario: D9 username reservation, freshly verified email reuse with new ID
- [ ] Design edge case: pending reports at valid deletion authorization (ordinary deletion parallel, no account-wide hold)
- [ ] Design edge case: elapsed-day boundaries (day 0/8/14/15/29/30), late reports, retries/delayed completion/partial failures, restore replay
- [ ] Design edge case: any attempt to create a member-deleted-content quarantine store, retention or claim must fail closed (quarantine is out of release and current implementation scope)
- [ ] Design edge case: late DM reports after deletion
- [ ] Design edge case: multiple deletion attempts
- [ ] Design edge case: network failures during deletion
- [ ] Design edge case: email delivery failure
- [ ] Distinguish executed tests from proposed tests
- [ ] Document test execution plan
- [ ] Document expected outcomes
- [ ] Document how to record results
- [ ] Write QA plan document

**Issue Requirements:**
- [ ] Synthetic-data fixtures and QA plan deliverable
- [ ] Verification checklist (synthetic accounts only) — 10 categories
- [ ] "Distinguish executed tests from proposed tests and cite results"
- [ ] "Record precise gaps as focused follow-up issues"
- [ ] "Do not imply features are deployed"

**Essay Principles:**
- [ ] "Synthetic-data fixtures and QA plan for D1–D9 and legacy-shaped records"
- [ ] "Do not imply features are deployed"

---

## 📋 Deliverable 6: Privacy Notice Readiness Assessment

**Status (2026-12-30):** drafted as `05-privacy-notice-readiness.md` (2026-12-24); **In Progress** — under review in [PR #989](https://github.com/QuoteVote/quotevote-next/pull/989) (branch `issue-822-privacy-notice-readiness`, open, draft, changes requested 2026-12-25); **#822 not accepted or implemented**. **Legal copy is published:** the Privacy Notice is live at `/privacy` (#970, merged 2026-12-24 as `3a65562b`; effective December 25, 2026, January 30, 2027 for existing accounts per #1000) together with the Terms at `/terms`, and #566 was closed as done on 2026-12-25. Publication is no longer a gate; the deliverable assesses the **live** notice — corrections ranked by risk — and counsel, operator and technical-verification items remain open. Checklist items stay unchecked pending review/resolution.

- [ ] Review current Privacy Notice claims (from #566 / PR #569)
- [ ] Identify which claims are demonstrably supported now
- [ ] Identify which claims require implementation (cite specific deliverables)
- [ ] Identify which claims require legal review (cite specific questions)
- [ ] Assess accuracy of current Privacy Notice
- [ ] Identify gaps between promises and capabilities
- [ ] Document what can be promised vs. what cannot
- [ ] Coordinate with #566 / PR #569 (no publication authorized)
- [ ] Ensure no legal-copy changes are made
- [ ] Write Privacy Notice readiness assessment document

**The three bullets in the checklist above that speak of reviewing the #566 / PR #569 drafts and of "no publication authorized" are the original #822 scope wording, preserved as written. The Privacy Notice is now published (#970, `3a65562b`); the live page `quotevote-frontend/src/app/privacy/page.tsx` is the text under assessment, and "no legal-copy change is authorized by this issue" is the part that still binds.*

**Issue Requirements:**
- [ ] Privacy Notice readiness assessment deliverable
- [ ] "Identify which claims are demonstrably supported now, which require implementation, and which require legal review"
- [ ] "Coordinate with Draft and publish an accurate Privacy Notice at /privacy #566 / PR #569" *(quoted from #822; #566 was closed as done on 2026-12-25 when PR #970 published `/privacy` — coordination is now about corrections to the live notice)*
- [ ] "No publication or legal-copy change is authorized by this issue" *(still binding: #576 authorizes no change to the published notice)*

**Essay Principles:**
- [ ] "Privacy Notice is a promise document. Don't promise what the house cannot deliver"
- [ ] "Only verified outcomes appear in public copy"

---

## 🎯 Stage A Exit Gate

- [ ] All 6 deliverables completed
- [ ] PO/stakeholder review of all deliverables
- [ ] Founder decisions on refined open questions (3 answered by essay/founder, 3 answered by verification 2026-11-24; the rest are consolidated as O1–O7 in `founder-decision-requests.md`; D7 policy timing resolved by the 2026-12-16 amendment and narrowed by the 2026-12-25 launch scope update; O4 reduced to the legacy `rosters` rows and O7 reduced to deployed backup facts; remaining founder/legal/infra decisions still open — see Notes)
- [ ] Legal review of GDPR analysis (Deliverable 4)
- [ ] Approval to proceed to Stage B
- [ ] List of targeted follow-up issues created (specific gaps)
- [ ] Stage A exit documented (does not declare production readiness)
- [ ] Stage A exit documented (does not authorize production deletion)

---

## 📚 References

- [Issue #576](https://github.com/QuoteVote/quotevote-next/issues/576)
- [Issue #566: Privacy Notice](https://github.com/QuoteVote/quotevote-next/issues/566) — closed as done: published at `/privacy` by [PR #970](https://github.com/QuoteVote/quotevote-next/pull/970) (merged 2026-12-24, `3a65562b`); [live page source](https://github.com/QuoteVote/quotevote-next/blob/main/quotevote-frontend/src/app/privacy/page.tsx); superseded draft PR #569 closed unmerged
- [Issue #565](https://github.com/QuoteVote/quotevote-next/issues/565) — Terms of Service, closed: published at `/terms` by PR #970; versioned acceptance tracked in [#573](https://github.com/QuoteVote/quotevote-next/issues/573)
- [Issue #819](https://github.com/QuoteVote/quotevote-next/issues/819) — manual intake, operator handling and request log (open; the v2.0 workflow per the 2026-12-25 launch scope update)
- [Issue #508](https://github.com/QuoteVote/quotevote-next/issues/508) — social-model migration, closed (PR #582 merged 2026-11-09); [#169](https://github.com/QuoteVote/quotevote-next/issues/169) — Mongoose removal, open
- [Issue #870](https://github.com/QuoteVote/quotevote-next/issues/870) — scheduled backups and restore, closed (PRs #902, #919, #954; `docs/deployment.md`)
- Founder's essay: *What the Room Remembers* (policy context; the canonical technical policy and open decisions are maintained in #576, not in a versioned `.docx` draft)
- [GDPR full text](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/)

---

## 📝 Notes

**Current Progress (updated 2026-12-30):**
All six deliverables are **In Progress** in open PRs (none merged, none implemented). The bullets below are current; the earlier per-deliverable wording is kept in the deliverable sections above where it was a historical record.

| Deliverable | Issue | Branch | PR | Status |
|---|---|---|---|---|
| 1 Data inventory | #817 (closed 2026-12-02) | `issue-817-account-data-inventory` | [#984](https://github.com/QuoteVote/quotevote-next/pull/984) | In Progress — open, draft; changes requested 2026-12-25; not re-accepted or merged |
| 2 Authorization/security assessment | #818 (open) | `issue-818-docs-only` | [#985](https://github.com/QuoteVote/quotevote-next/pull/985) | In Progress — open, draft; changes requested 2026-12-25 |
| 2 (code) Account-status hardening | #818 (open) | `issue-818-authorization-security` | [#986](https://github.com/QuoteVote/quotevote-next/pull/986) | In Progress — open, draft; changes requested 2026-12-25; not on `main` |
| 3 Deletion state machine/runbook | #819 (open) | `issue-819-operator-runbook` | [#987](https://github.com/QuoteVote/quotevote-next/pull/987) | In Progress — open, draft; changes requested 2026-12-25 |
| 4 Retention and GDPR analysis | #820 (open) | `issue-820-retention-gdpr` | [#988](https://github.com/QuoteVote/quotevote-next/pull/988) | In Progress — open, draft; changes requested 2026-12-25 |
| 5 Synthetic fixtures and QA plan | #821 (open) | `issue#821` | [#972](https://github.com/QuoteVote/quotevote-next/pull/972) | In Progress — open, approved 2026-12-25, CI green, not merged |
| 6 Privacy Notice readiness | #822 (open) | `issue-822-privacy-notice-readiness` | [#989](https://github.com/QuoteVote/quotevote-next/pull/989) | In Progress — open, draft; changes requested 2026-12-25 |
| Umbrella docs (this file) | #576 (open) | `issue-576-account-deletion-audit` | [#983](https://github.com/QuoteVote/quotevote-next/pull/983) | In Progress — open, draft; merges last |

- Deliverable 1: ⏳ In Progress — `01-data-inventory.md` was revised per PO review and **#817 was closed as completed (2026-12-02)** after main-baseline revalidation; D7 policy wording was reconciled to the 2026-12-16 amendment without changing verified inventory findings/counts/evidence. The reconciled file is now PR #984 and is not merged. Known updates it owes: the 29-model / 26-user-referencing count with `PolicyNoticeSend`; the live manual closure path (`disableUser` → `disabled`, `user_disabled` `StaffAction`, #978 sign-in reply); the in-repo backup job (#870); `getRoster` removed (#900) and the other #851–#855 fixes; and the 2026-12-25 launch scope wording
- Deliverable 2: ⏳ In Progress — `02-authorization-security-assessment.md` distinguishes [main]/[branch]/[proposed], covers frontend `localStorage` and proxy-cookie handling (including deletion-token type rejection), reconciles CSRF with #107/#918, and added D7 2026-12-16 amendment coverage 2026-12-23. **#818 not accepted or implemented**; branch-only runtime prerequisites are proposed in PR #986 and remain separate from `upstream/main`
- Deliverable 3: ⏳ In Progress — `03-deletion-state-machine.md` was revised 2026-12-23 for the amended D7 (14/30 elapsed days from trusted server UTC `authorizedAt`), keeps evidence screening parallel to ordinary deletion, makes receipt delivery independent of completion, and applies [main]/[branch]/[proposed] provenance labels. **#819 not accepted or implemented**; the runbook still owes the launch-day manual intake and response checklist from #819, which is the procedure the live Privacy Notice's 30-day promise relies on now
- Deliverable 4: ⏳ In Progress — `04-data-retention-privacy-compliance.md` (2026-12-23) covers retention, backup/restore replay, GDPR/Article 9 analysis, proposed schedule, and the (now out-of-scope) quarantine gates. **#820 not accepted or implemented**; legal/founder decisions still open
- Deliverable 5: ⏳ In Progress — #821 remains open with its assignee; PR #972 was approved 2026-12-25 and is not merged
- Deliverable 6: ⏳ In Progress — `05-privacy-notice-readiness.md` (2026-12-24) reconciles the Privacy Notice drafts, maps claims to verified/proposed/legal/unverified status and flags P0/P1/P2 remediations; **#822 not accepted or implemented**. The Privacy Notice **is published** (`/privacy`, #970, 2026-12-24), so the assessment is being reframed from publication gates to corrections of the live notice, ranked by risk; no change to legal copy is authorized by this issue
- Founder decision packet: ✅ Issued (2026-11-24) and cross-checked against the essay; **O6 D7 policy anchor resolved by the 2026-12-16 amendment and narrowed by the 2026-12-25 launch scope update** (the earlier retention-clock-boundary wording is superseded historical context; the 14/30-day limits cover only credible reports of serious misconduct or safety issues and are design criteria until enforceable and verified); remaining O1–O5/O7 decisions/infra facts remain open — O4 is now only whether to drop the legacy `rosters` rows, and O7 is only the deployed backup facts
- Working branches: the umbrella documents are on `issue-576-account-deletion-audit` (PR #983); each deliverable is on the per-issue branch listed above (see the README's branch layout table). Documentation only — no runtime code is changed by this PR, no issue text, no legal/public copy, no production mutation and no self-service deployment

**Questions Already Answered by Essay/Founder:**
1. ~~"Deleted member" anonymization~~ → Disassociation, NOT anonymization (text remains identifying)
2. ~~GDPR Article 9 implications~~ → Flagged as requiring particular analysis
3. ~~D7 timing/timezone rules~~ → **Superseded by the 2026-12-16 D7 amendment and narrowed by the 2026-12-25 launch scope update:** elapsed 24-hour periods (max 14 elapsed days preliminary screening; max 30 elapsed days qualified evidence from the same valid deletion authorization, inclusive of screening) from trusted server UTC `authorizedAt`; no timezone or holiday-calendar arithmetic applies; clocks never reset on retries, delayed completion, partial failures, late reports, moderator reopening or restore. The limits apply, in future incident-evidence design, only to credible reports of serious misconduct or safety issues, retaining only the specific reported item and necessary context, with restricted access and removal when review ends; they are design criteria until enforceable and verified. Any separate quarantine for member-deleted content is out of release and current implementation scope (the earlier conditional proposal is historical context only)

**Questions Answered by Verification (2026-11-24):**
1. ~~Legacy model usage~~ → **Roster:** read-only legacy — ~~GraphQL-exposed, read by 4 frontend components (`BuddyListWithPresence`, `MessageSend`, `MessageBox`, `UserSearchResults`)~~ **superseded on `main` `620de10a`:** the frontend uses the Buddy and UserBlock APIs (#582, merged 2026-11-09) and `getRoster` was removed (#900), so no roster query remains in the frontend or the GraphQL API; zero runtime writes; the `rosters` collection, its models and the `roster:audit`/`roster:backfill`/`roster:rollback`/`roster:seed-fixtures` scripts remain. The remaining decision is only whether to drop the legacy rows (O4). **DirectMessage:** dead model (schema only; no Mongoose model, no GraphQL exposure, no frontend usage). BuddyRelationship fully replaced Roster in runtime writes.
2. ~~UserReputation persistence~~ → Current backend never writes it; reads stored legacy rows or computes on the fly (not saved); `conductScore` exposed on profile queries via `User.reputation` field resolver; `getUserReputation` query declared with no resolver
3. ~~Session revocation capability — none exists; user-record deletion is the only immediate session killer; disabled accounts retain ≤15 min GraphQL access~~ → **Superseded by #835 on [main]:** disabled accounts are rejected on new HTTP requests immediately and at subscription establishment, with periodic WS checks normally closing within 60 seconds (`context.ts:124-126`, `subscriptions.ts:95-127`, `wsSession.ts:25,65-77`; re-verified on `main` `620de10a`). A failed WS status lookup leaves the socket open until the independent JWT-expiry timer (normally the remaining 15-minute access-token life), and already-running work is not cancelled. Refresh rejects disabled accounts (`authentication.ts:446-448`; `disabled` is the only status refused — legacy records without the field stay accepted); since #978 the sign-in reply for a disabled account comes only after the password matches (`authentication.ts:272-286`). In 2.0 the same `disabled` status is what staff set to close an account on an emailed deletion request, so this is access revocation, not deletion. Deletion-specific active close, fail-closed/reconciled behavior, a deletion status distinct from `disabled`, and in-flight fencing remain [proposed] (#986 / Stage B)

**Open Questions for Founder/Legal (refined):**
1. TermsAcceptance retention basis — analysis drafted from `docs/backend/terms-acceptance.md`; needs legal sign-off
2. VoteLog retention basis — verified legacy-only (never written by current backend); recommend treating as deletable personal data unless legal says otherwise
3. ~~Current backup schedules and retention periods — not answerable from the repo; infra confirmation required~~ → **Narrowed (2026-12-30):** the backup and restore tooling is in the repo (#870: `scripts/db-backup.ts`, `scripts/db-restore.ts`, `scripts/backup-job.sh`, `Dockerfile.backup`, `app/data/utils/databaseBackup.ts`; encrypted archives pruned after `BACKUP_KEEP_DAYS`, 14 by default; restore into a separate empty database with a count/index check). The repo cannot show what is deployed, so infra must confirm four facts: the deployed schedule, the effective keep period (and whether provider snapshots or other copies exist), where the archives are stored, and whether restores have been tested (O7)
4. UserReputation/`conductScore` — delete stored rows with the account **and** retire the on-the-fly calculation path, or keep? (Founder policy decision, persistent-reputation concern). Since #959 an operator can erase one closed account's stored/embedded reputation and invitation links (`pnpm users:erase-reputation`, dry run unless `--write`; issue #944 open for wiring it into deletion); the on-the-fly score on profiles continues until decided
5. ~~D7 timing anchor~~ → **Policy anchor resolved by the 2026-12-16 D7 amendment and narrowed by the 2026-12-25 launch scope update:** both ordinary clocks start at **valid deletion authorization** (trusted server UTC `authorizedAt`), not verified completion — max **14 elapsed days (14 × 24h)** preliminary incident-specific screening and max **30 elapsed days (30 × 24h)** qualified evidence inclusive of screening — only for credible reports of serious misconduct or safety issues, retaining only the specific reported item and necessary context, with restricted access and removal when review ends, subject to any applicable legal requirement; clocks never reset; ordinary deletion continues in parallel with no account-wide hold. Any separate author-deleted-content quarantine is **out of release and current implementation scope**; the earlier conditional proposal is historical context only. Remaining open items are implementation/legal gates (trusted UTC clock/ledger, evidence isolation/qualification/audit, removal when review ends, restore replay, lawful exceptions) — not an unresolved policy anchor and not a quarantine decision

→ **Cross-checked against the founder's essay (2026-11-25), then amended by the founder on 2026-12-16, then narrowed by the launch scope update on 2026-12-25.** The remaining decisions (plus the user-record tombstone choice and the legacy `rosters` rows) are consolidated with options, evidence, and recommendations in [`founder-decision-requests.md`](founder-decision-requests.md) (O1–O7). **O6 is resolved at policy level by the 2026-12-16 amendment and needs no founder answer under the 2026-12-25 launch scope update** — do not treat the superseded historical retention-clock-boundary wording as open policy. Answers to the remaining asks unblock Deliverable 4 finalization and Stage B design. How the live manual process is staffed (mailbox owner, operator, escalation contact, verification method, request log — #819) is tracked privately because this repository is public; only the outcome comes back here.

**Questions Answered by the Essay (2026-11-25 cross-check; D7 item superseded 2026-12-16):**
1. ~~D7 timing anchors (essay cross-check)~~ **Superseded by the 2026-12-16 D7 amendment and narrowed by the 2026-12-25 launch scope update:** both ordinary clocks start at valid deletion authorization (trusted server UTC `authorizedAt`); max 14 elapsed days preliminary screening and max 30 elapsed days qualified evidence inclusive, **only for credible reports of serious misconduct or safety issues**; the earlier completion-anchor wording and the any-unresolved-report trigger are superseded historical context only. Unqualified holds expire; ordinary deletion continues in parallel; there is no account-wide hold. Any separate quarantine for member-deleted content is out of release and current implementation scope.
2. ~~Backup principle~~ → approved in three parts (active systems clean; backups isolated until documented expiration; deletions reapplied before restore re-enters normal use). Only **exact durations** remain open (Appendix C). The repository now shows the code defaults (`BACKUP_KEEP_DAYS` = 14 in the scheduled job, `databaseBackup.ts:58-72`); what is actually deployed, where archives are stored and whether restores have been tested are infra facts still to confirm (O7).
3. Design constraint on "Deleted member": **no reconstructible per-member voting history** — a single shared sentinel identifier across a member's votes is forbidden.

**Follow-up Issue Candidates (file after Stage A review; NOT part of #576):**

*Routed (2026-12-01; status refreshed 2026-12-16; re-verified on `main` `620de10a` 2026-12-30):* the audit's security/privacy findings were tracked by the reviewer under **#851–#855** — do not re-file. **All five issues are closed:** #851 getRoster email exposure (closed — `getRoster` removed by #900, `cc0e2b66`), #852 public read receipts (closed — public post-chat filtering by #876 and per-message receipts no longer recorded since #943, `postChatReads.ts:1-8`; stored `readBy` rows remain deletion-inventory data until `pnpm chat:clear-public-reads` is run), #853 presence/Invisible (closed — #871, commit `046ceafe`, hides an Invisible member's activity times from others, `heartbeatResolver.ts:69-87`), #854 recipient emails in logs (closed — fixed by #858, `send-grid-mail.ts:110-116`), #855 bookmark visibility (closed — viewer-only since #872, `visibleBookmarks`, `postsResolver.ts:298-306`).

1. ~~Enforce `accountStatus` in GraphQL context hydration~~ **shipped on [main] by #835** (immediate on new HTTP requests; subscription establishment plus periodic checks normally ≤60 s, qualified by lookup failure until JWT expiry and by in-flight work; `disableUser`/`enableUser` exist, moderator-gated) — **no longer a candidate**
2. ~~Add an admin mutation to set `accountStatus`~~ **shipped by #835** (`disableUser`/`enableUser`) — **no longer a candidate**
3. D8 audit/verification ledger infrastructure — partially unblocked: `StaffAction` (#835-era changes, `app/data/utils/staffActions.ts:15-36`) is an append-only staff audit log that now records `user_disabled`, `user_enabled` and `content_removed` as well as role and invite decisions, but a per-deletion verification ledger still does not exist. **This candidate is now first in the list below, because candidates 1 and 2 have shipped**
4. ~~Social-graph cleanup depends on the #582 frontend buddy-mutation contract fix~~ **resolved on current `main`** (PR #582 merged 2026-11-09; the frontend uses the Buddy and UserBlock APIs and sends no Roster-shaped writes)
5. Roster legacy-collection outcome and script-only migration plan (frontend weaned onto the Buddy/UserBlock APIs; `getRoster` removed by #900 for #851; O4 now concerns only the retained legacy `rosters` rows) and DirectMessage schema removal
6. Per Critical Gaps 1–6: deletion workflow (D2 — the self-service flow; v2.0 runs the manual email process tracked in #819), "Deleted member" disassociation (D3–D5), read-only enforcement (D4–D5), social-graph cleanup (D6), D7 evidence workflow (14/30 elapsed days from valid deletion authorization, only for credible reports of serious misconduct or safety issues, design criteria until enforceable and verified; no account-wide hold; member-deleted-content quarantine out of release and current implementation scope, so no quarantine gates to clear), username reservation and freshly verified email reuse as a new, non-inheriting internal identity **implementation** (D9 — policy already established)
**Critical Gaps Identified (reconciled 2026-12-30 against `main` `620de10a`):**
1. No self-service account deletion workflow (D2) — v2.0 has the manual email process promised by the live Privacy Notice (email `admin@quote.vote`, reply within 30 days); staff close the account with `disableUser`, which removes access but leaves the account's data in place, and the operator procedure and request log are tracked in #819
2. No "Deleted member" disassociation (D3, D4, D5)
3. No read-only enforcement (D4, D5)
4. No social graph cleanup (D6)
5. No moderation evidence workflow (D7) — nothing implements the 14/30-day limits for credible reports of serious misconduct or safety issues, and nothing removes evidence when review ends; member-deleted-content quarantine is out of release and current implementation scope
6. No username reservation or enforced new-identity boundary for freshly verified email reuse (D9)
7. No D8 verification ledger — `StaffAction` records staff decisions, not which deletion operations ran and were verified, and there is no completion receipt
