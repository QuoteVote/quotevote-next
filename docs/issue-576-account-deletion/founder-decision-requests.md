# Stage A — Founder Decision Requests

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)
**Branch:** `issue-576-account-deletion-audit` (PR #983)
**Issued:** 2026-11-24
**Updated:** 2026-12-29 — reconciled against the 2026-12-25 launch scope update on #576 and against `upstream/main` `620de10a` (2026-12-29): O4 reduced to the legacy `rosters` rows, O7 reduced to deployed backup facts, O6 wording aligned to the launch scope update, follow-up candidates started from the D8 ledger. (Previous update 2026-12-24: 2026-12-16 D7 amendment recorded.)
**Purpose:** Consolidated decision packet for the founder (and, where marked, legal review). These decisions feed review of Stage A Deliverables 4–6 and finalization of the state machine. Each request lists what was **verified in the repository** (with evidence), the options, our recommendation, and what the answer unblocks.

**Scope reminder (per PO, 2026-11-24):** #576 stays documentation, architectural audit, and verification plan. Nothing here authorizes production mutation or implementation; answers feed the document set and the follow-up issues filed after Stage A review. Because this repository is public, answers that involve production facts (who operates, where things are stored, what is deployed) are tracked privately and only the outcome is recorded here.

**Launch scope update (2026-12-25, recorded at the top of #576) — controlling:** for v2.0, account closure and eligible deletion requests use the **manual email process** in #566 — the published Privacy Notice at `/privacy` tells members to email `admin@quote.vote` and promises a reply within 30 days; intake, operator handling and the request log are tracked in **#819**; the self-service flow stays tracked in #576 for later delivery. The **14-day screening window and 30-day ordinary maximum** apply, in future incident-evidence design, **only to credible reports of serious misconduct or safety issues**, retaining only the specific reported item and necessary context, with restricted access and removal when review ends, and are **design criteria until enforceable and verified**. Any separate **quarantine for member-deleted content is out of release and current implementation scope**; the earlier conditional proposal is historical context and does not authorize implementation or changes to live retention. Under this update **no founder answer is needed on D7 (O6)** and **no decision on quarantine is requested**.

---

## How to Answer

Reply per decision ID (O1–O7), or tick the option inline — **O1, O2, O3, O4, O5 and O7 remain open. O6 needs no founder answer:** its D7 policy anchor was resolved at policy level by the 2026-12-16 amendment and its scope was narrowed by the 2026-12-25 launch scope update; it is recorded below for reference. O4 and O7 are now much smaller than when this packet was issued: most of what they asked about has since shipped or been settled on `main`. If an answer needs more investigation, say so — the affected deliverable section will be marked "pending founder/infra confirmation" rather than guessed. Already-settled decisions are **not** re-asked.

| ID | Decision | Answer owner | Blocks |
|----|----------|--------------|--------|
| O1 | TermsAcceptance retention basis | Legal | Ledger row 18; receipt copy; Deliverable 4 |
| O2 | VoteLog retention basis | Legal | Ledger row 19 |
| O3 | User record: tombstone vs. hard delete | Founder + Stage B schema design | Ledger rows 2, 7–10, 24 |
| O4 | Legacy `rosters` rows: drop or keep — **reduced 2026-12-29; the UI, `getRoster` and the #582 questions are settled on `main`** | Founder (+ infra for a one-time row count) | Ledger row 5 |
| O5 | UserReputation / `conductScore` | Founder | Ledger row 17; D3 tombstone content; Stage B scope |
| O6 | D7 windows — **no founder input needed**: policy anchor resolved by the 2026-12-16 amendment, scope narrowed by the 2026-12-25 launch scope update (recorded below) | — | No policy question remains; the limits are design criteria until enforceable and verified, and Stage B implementation/legal gates remain open (see O6) |
| O7 | Deployed backup facts — **reduced 2026-12-29: the tooling shipped in #870; the schedule, keep period, storage location and restore tests are facts only the founder/infra can supply** (deletion-replay principle approved by the essay) | Founder/infra | Receipt copy; Deliverable 4; restored-backup replay requirement |

**Essay cross-check (2026-11-25) and D7 supersession (2026-12-16):** this packet was validated paragraph-by-paragraph against the founder's approved essay (*What the Room Remembers*, first draft with Otavio review, 11/03/26). Anything the essay settles is recorded, not re-asked. O6 is the notable case: an earlier draft asked the founder to choose D7 anchors and recommended options that contradicted the approved policy, so that ask was withdrawn. The founder then **amended D7 on 2026-12-16** and added a **launch scope update on 2026-12-25** (top of #576): the amendment's timing is controlling but its reach is narrowed by the update — v2.0 uses the manual email process, the 14/30-day limits cover only credible reports of serious misconduct or safety issues and are design criteria until enforceable and verified, and member-deleted-content quarantine is out of release and current implementation scope. The amendment supersedes the earlier O6 timing, timezone/holiday and completion-anchor wording recorded in older versions of this packet (kept only as labelled historical context in O6 below); the update supersedes the packet's earlier "any unresolved report" trigger and its "conditionally approved" quarantine wording. The essay's broader principles remain context, but #576 including its amendments and updates is canonical.

---

## O1 — TermsAcceptance Retention (Legal Review)

**What is retained (✅ verified, `prisma/schema/user.prisma:81-95`, collection `terms_acceptances`):**
`userId`, `termsVersion`, SHA-256 `termsHash`, `acceptedAt`, `source` (`direct_registration` | `invite_completion` | `reacceptance` — the third value was added by the #836 reacceptance flow, `enums.prisma:92-96`). **No IP address, no user-agent, no device data.** The published Privacy Notice already says these records are "retained as necessary to document which terms were accepted and when" (`privacy/page.tsx:546-549`) and that minimal records may be preserved after closure for terms acceptance (`:622-625`); adopting R2 would therefore mean changing live legal copy, which this issue does not authorize.

**Why it exists:** proof, in a dispute or regulatory request, of which Terms version a specific member accepted and when. Written exactly once per (user, terms version), atomically with account creation (`app/data/utils/authentication.ts:236-242`, `app/data/resolvers/userInviteResolver.ts:598-604`); all values server-derived; not exposed on any public GraphQL field.

**Actual legal/financial purpose:** candidate **contractual-obligation record** (GDPR Art. 6(1)(c) — proof of contract / compliance with a legal obligation). Not a financial record. Minimal: one row per accepted version, no behavioral data.

**Options:**

- [ ] **R1 — Retain, disassociated (recommended if legal confirms the basis):** keep `termsVersion`/`termsHash`/`acceptedAt`/`source`; replace `userId` with an unlinkable one-way digest so the row can no longer be tied to the deleted account.
- [ ] **R2 — Delete with the account:** applies if legal cannot confirm Art. 6(1)(c).

**Recommendation:** R1 if confirmed, R2 otherwise. Per PO (2026-11-24): the retention decision follows this analysis and your legal review.

---

## O2 — VoteLog Retention (Legal Review)

**Verified (⚠️ legacy, repo-wide check 2026-11-24; re-checked on `main` `620de10a` 2026-12-29):** `votelogs` is **never written by the current backend** — no resolver, service, GraphQL type, or frontend usage reads or writes it; the Mongoose model is referenced only by CRUD test scripts. All existing rows are pre-migration legacy data from the old token economy (per-vote audit log with token costs). Whether production still holds any rows is an infra fact the repo cannot show.

**Actual legal/financial purpose:** **weak.** The token economy is not a real currency; no current financial system touches these records; no terms or policy references them as financial records. Calling VoteLog a "financial record" is not supportable today.

**Options:**

- [ ] **R1 — Delete with the account (recommended):** treat as deletable personal data — a per-user behavioral history with no active purpose.
- [ ] **R2 — Retain, disassociated:** only if legal identifies a purpose we could not verify.

**Recommendation:** R1. Per PO (2026-11-24): decision follows this analysis and legal review.

---

## O3 — User Record: Minimal Tombstone vs. Hard Delete (Founder + Stage B Schema Design)

**Context:** D9 requires old usernames to be un-reusable, old profile URLs to resolve to "Deleted member," and the email to be free for a fresh account. D3/D4 require surviving contributions to display "Deleted member." Both a full hard-delete of the user record and a minimal tombstone can satisfy this; the difference is where "Deleted member" lives.

**Options:**

- [ ] **T1 — Minimal tombstone record (recommended):** keep a stripped user document (no PII, no email, no Solid association) serving as the "Deleted member" sentinel that surviving content points to, plus the username reservation.
- [ ] **T2 — Hard delete + nullable relations:** delete the user document; surviving content stores a null author and the presentation layer renders "Deleted member" for null authors; username reservation becomes a dedicated collection.

**Trade-off:** T1 keeps existing FK-shaped references working but leaves a "record of a deleted person" in the main collection; T2 is cleaner data-minimization-wise but touches every consumer of author references. Note: per D2, deletion is irreversible, so either choice is permanent — no reactivation path exists either way.

**Essay constraint (applies to both options):** the essay forbids any design where "every vote Alex ever cast is simply re-labeled with the same Deleted member identifier" — **implementation must leave no reconstructible per-member voting history**. A single shared tombstone sentinel must not become the stable identifier through which a departed member's votes can be reassembled. Username reservation is approved in principle (retain the minimum necessary identifier, subject to GDPR review — Appendix A, "Username reuse").

**Recommendation:** defer the final pick to Stage B schema design; founder input needed on which principle weighs more: **data minimization (T2)** vs. **reference stability (T1)**.

---

## O4 — Legacy `rosters` Rows: Drop or Keep (Founder) — reduced 2026-12-29

**Verified on `main` `620de10a` (2026-12-29):** the retirement this request was written to sequence has already happened.

- ✅ **The frontend no longer reads or writes rosters.** PR [#582](https://github.com/QuoteVote/quotevote-next/pull/582) merged on 2026-11-09; the frontend uses the Buddy and UserBlock APIs (`GET_BUDDY_LIST`, `declineBuddy`, `removeBuddy`, block mutations in `quotevote-frontend/src/graphql/`). The "broken buddy-mutation contract" no longer exists.
- ✅ **`getRoster` was removed** by [#900](https://github.com/QuoteVote/quotevote-next/pull/900) (`cc0e2b66`, #851 closed). No roster query remains in the frontend or in the GraphQL API, and no resolver reads the collection at runtime. The earlier note that `User.rosters` and `Tag.rosters` were dropped at schema build (#842) still holds; only the `Roster` and `DeletedRoster` type definitions and a `RosterInput` input are still declared in the schema types, unused.
- ⚠️ **What remains:** the `rosters` collection (`prisma/schema/social.prisma:3-22`, mapped as `rosters`), the Mongoose `Roster` model (`app/data/models/Roster.ts`, loaded by the index runner `app/data/utils/modelIndexRun.ts:12`), dormant schema types, and the operator scripts `roster:audit`, `roster:backfill`, `roster:rollback` and `roster:seed-fixtures`. Zero runtime writes; `roster:backfill` writes only BuddyRelationship/UserBlock. Both `BuddyRelationship` and `UserBlock` are what the application uses.

**Superseded (2026-11-24 wording, historical):** S1 "fix #582 first, wean the 4 readers, then hard-drop Roster" and S2 "drop on a flag date and fix readers in the same window" no longer apply — there are no readers left to wean and #582 is merged. Kept for the record only.

**Question (what is left):**

- [ ] **D1 — Drop the legacy rows, then the dormant model and schema types (recommended, once infra confirms):** run the audit, confirm the rows are covered by `BuddyRelationship`/`UserBlock` (backfill if not), then remove the rows and, as a separate engineering follow-up, the `Roster` model, the unused `Roster`/`DeletedRoster`/`RosterInput` schema types and the roster scripts. Smallest data footprint; removes a collection that holds user references with no purpose.
- [ ] **D2 — Keep the rows as a read-only archive for a defined period:** only if there is a stated need (for example to keep `roster:rollback` possible for a migration window); requires a named end date and a retention basis.

**Needed from infra (one-time read-only check, tracked privately):** whether production still contains `rosters` rows and their rough volume, and whether `roster:backfill` has been run against production. (The repo cannot answer this.) Until then D1 cannot be scheduled.

---

## O5 — UserReputation / `conductScore` (Founder)

**Verified (2026-11-24; re-checked on `main` `620de10a` 2026-12-29):** `UserReputation` is **never written by the current backend** (writes exist only in tests/scripts). Stored legacy rows are read raw (`app/data/resolvers/utils/reputation.ts:422-434`); when no row exists, a score is **computed on the fly and not saved** (`reputation.ts:435`), then exposed publicly on profiles via the `User.reputation` field resolver (`userResolver.ts:1357-1366`). `conductScore` is a 0–500 behavioral score (neutral 300; up to +100 for vote ratio, +50 posts, +50 comments; `reputation.ts:223-240`), weighted at **40% of `overallScore`** (invite network 40%, activity 20%; `reputation.ts:92,111-115`) — derived entirely from public activity, not reports. The `getUserReputation` query is a dead declaration (SDL only, no resolver). **New since this request was written:** #959 (from #944, merged 2026-12-21) added an operator utility, `pnpm users:erase-reputation <accountId>`, that erases one closed account's stored reputation, embedded `User.reputation` and its invitation links (`scripts/erase-account-reputation.ts`, `app/data/utils/reputationErasure.ts`; dry run unless `--write`). It removes stored data only; the on-the-fly score on profiles is unaffected, and wiring the utility into an account-deletion job is still open (#944).

**The persistent-reputation concern (per PO, 2026-11-24):** removing stored rows alone does **not** stop reputation scoring — the on-the-fly path keeps the concept alive for every account, deleted or not. This is per-user profiling reduced to a number and publicly displayed.

**Options:**

- [ ] **P1 — Full retirement (recommended):** delete stored rows with the account **and** retire the calculation path — remove the `User.reputation` resolver exposure and frontend consumers; remove the dead `getUserReputation` declaration. Follow-up issue, per scope discipline. *(The stored-rows half already has a tool on `main`: the #959 operator utility `pnpm users:erase-reputation`; it is not wired into any deletion job and does not stop the on-the-fly score.)*
- [ ] **P2 — Delete rows only:** on-the-fly scoring continues for all members; the founder concern is only partially addressed.
- [ ] **P3 — Keep the concept:** retained deliberately as product behavior; D3 tombstone content must then decide what a deleted member's profile exposes.

**Essay cross-check:** the essay states "We would also resist, specifically, any internal reputation score derived from **moderation history**" and warns that a number "built from inconsistent reports, shifting standards, and subjective readings is a confident summary of uncertain things." `conductScore` is derived from **public activity** (vote ratio, post/comment counts), not moderation history, so the essay does not directly settle this question — but its broader principle, that institutional memory must stay "sealed off from anything that could become behavioral profiling," is the concern the founder flagged. The decision is whether the public-activity derivation is a meaningful distinction or the same profiling in different clothes.

**Recommendation:** P1. The score is legacy in every observable way (never written, stubbed metrics, dead query), and its public display is the persistent-reputation tracking the founder flagged.

---

## O6 — D7 Windows — no founder input needed (recorded, not re-asked)

**Current policy (controlling): the 2026-12-16 D7 amendment to #576, as narrowed by the 2026-12-25 launch scope update at the top of #576.** The amendment supersedes the earlier essay cross-check wording recorded in prior versions of this packet, including the **superseded historical** two-business-day preliminary hold, the **superseded historical** Pacific Time (`America/Los_Angeles`) / U.S. federal-holiday calculation, and the **superseded historical** anchor at "verified account deletion" / later verified completion. The launch scope update supersedes the packet's earlier trigger on any unresolved report and its "conditionally approved" quarantine wording. Those older rules are historical context only, are not current policy, and must not be implemented.

Under the 2026-12-16 amendment, as narrowed on 2026-12-25:

- **Scope (2026-12-25):** the 14-day screening window and 30-day ordinary maximum apply, in future incident-evidence design, **only to credible reports of serious misconduct or safety issues** — not to every unresolved report. They are **design criteria until they are enforceable and verified**. Until then nothing in the product, the manual process or the live Privacy Notice applies them.
- **Preliminary incident-specific screening — max 14 elapsed days (14 × 24 hours):** only the specific reported item and necessary context may enter a screening hold for at most 14 elapsed days from **valid deletion authorization** (email-link activation), recorded by a trusted server UTC timestamp (`authorizedAt`). An unreviewed or unqualified hold expires automatically at that deadline unless a separately documented legal obligation or applicable lawful exception applies; erase earlier when no justified necessity remains. A report is an allegation and does not by itself qualify the record for the remaining period.
- **Qualified incident evidence — max 30 elapsed days (30 × 24 hours):** retain only the specific reported item and necessary context, with access restricted. Qualification requires a designated moderator/administrator with explicit moderation permissions acting on a credible report of serious misconduct or a safety issue, with reviewer identity, timestamp and written incident-specific justification. Qualified evidence may be kept for a maximum of 30 elapsed days from the **same** valid deletion authorization, **inclusive** of the 14-day preliminary period. **Remove the evidence when review ends**, subject to any applicable legal requirement; automatic expiry is mandatory even when moderation is backlogged. Longer retention requires a separate documented lawful exception with specific scope, designated approval, access controls and expiration/review criteria.
- **Non-resetting clocks:** retries, delayed completion, partial failures, late reports, moderator reopening, and backup restoration never reset or extend either clock. Ordinary account deletion continues in parallel after valid authorization; there is no account-wide 30-day hold.
- **Author-deleted public-text quarantine — out of release and current implementation scope (2026-12-25):** the launch scope update leaves any separate quarantine for member-deleted content out of scope. The earlier conditional proposal (a blocked, separately gated item-level 30-day quarantine from the trusted content-deletion event) is **historical context only**; it does not authorize implementation or changes to live retention, and no founder decision or approval on it is requested.

**What remains open (implementation and legal gates, not a founder policy-anchor question):** because the limits are design criteria until enforceable and verified, Stage B engineering requirements remain (trusted server UTC clock and immutable `authorizedAt`/ledger, incident-scoped isolated evidence store, role-restricted qualification and audited access, removal when review ends and automatic expiry independent of staff action, restore replay of deletion and expiry, separate lawful-exception workflow); `03-deletion-state-machine.md` is a draft under review in PR #987 (#819 not accepted/implemented). Deliverable 4 (`04-data-retention-privacy-compliance.md`) is a draft under review in PR #988 (#820 not accepted/implemented); Deliverable 5 fixtures are in PR #972 (#821 open; approved 2026-12-25, not merged); Deliverable 6 is a draft under review in PR #989 (#822 not accepted/implemented). None of this changes live retention.

**Historical note:** the 2026-11-25 essay cross-check previously recorded that both windows would anchor at verified account deletion, inclusive of preliminary days, with unqualified holds expiring; and versions of this packet dated 2026-12-24 and earlier described the quarantine as "conditionally approved direction only, DO NOT IMPLEMENT". Both are **superseded historical context only** and must not be used for implementation or policy. No further founder action is required for O6.

---

## O7 — Deployed Backup Facts and Deletion-Replay Policy (Founder/Infra) — reduced 2026-12-29

**Verified on `main` `620de10a` (2026-12-29) — the tooling is in the repository:**

- ✅ **#870 shipped backup and restore.** `pnpm db:backup` (`scripts/db-backup.ts`) takes a full-database `mongodump --archive --gzip` dump, optionally encrypts it with AES-256-GCM when `BACKUP_PASSPHRASE` is set, writes a checksum and a count/index report, and prunes this database's older backups after `--keep-days`. `pnpm db:restore` (`scripts/db-restore.ts`) restores into a separate, empty database only — it refuses the live database, the source database's own name and a non-empty target — then compares collections, counts and indexes with the report taken at backup time. The shared helpers are in `app/data/utils/databaseBackup.ts` (pruning at lines 58-72).
- ✅ **A scheduled job exists in the repo:** `scripts/backup-job.sh` is the command of `Dockerfile.backup`, a separate one-run image meant to be started by the platform's scheduler. It **requires** `BACKUP_PASSPHRASE` (a scheduled run never writes an unencrypted copy, `backup-job.sh:6-22`), writes to `BACKUP_DIR` (default `/backups`, expected to be storage that outlives the container) and **removes archives older than `BACKUP_KEEP_DAYS`, 14 by default** (`backup-job.sh:10,21`; `Dockerfile.backup:42-43`). Failed runs can email the maintainers in `BACKUP_ALERT_EMAILS` (#954). `docs/deployment.md` ("Backups and restore", "Scheduled backups") documents the commands and recommends a restore test with `--drop-after` "on a regular schedule". No cron expression or other scheduler definition is committed.
- ✅ The database is externally hosted and needs a replica set for Prisma transactions (`scripts/check-replica-set.ts`).

**Superseded (2026-11-24 wording, historical):** "**no backup mechanism exists in the repository** — no scripts, no cron, no `mongodump`, no CI workflow", and the questions that assumed no tooling existed (provider and backup type, snapshot schedule and retention period, whether restores are tested). The first is false on `main`; the rest are narrowed below. The same sentence is repeated in `01-data-inventory.md` (PR #984), which is being corrected there.

**Already settled by the essay (Appendix A, "Backups") — not re-asked:** personal data leaves active systems per the deletion rules; backups stay protected and isolated from ordinary application use until documented expiration; completed deletions are reapplied before restored data enters normal use. The essay states the **principle** is approved and leaves only the **exact durations** to engineering investigation and legal review (Appendix C).

**What remains open — facts the code cannot answer (tracked privately; only the outcome comes back here):**

1. **Deployed schedule:** is `Dockerfile.backup` actually running against production, and on what schedule? (The image takes one backup per run; the repo contains no scheduler definition.)
2. **Effective keep period:** what `BACKUP_KEEP_DAYS` is set to in production, and does anything else keep copies longer — provider-automatic snapshots, point-in-time recovery, manual dumps?
3. **Archive storage location:** where the archives are stored (the `/backups` mount, offsite or cross-region copies, who can read them, where the passphrase is kept)?
4. **Restore tests:** has a restore of a production backup been tested with `db:restore --drop-after`, when, and by whom — and where is the restore runbook kept?
5. **Deletion replay:** nothing in the repo reapplies a completed deletion to a restored copy; `db:restore` only checks counts and indexes. Who will own the replay procedure the essay approves, and on what retention record of completed deletions? (Design question for Stage B as well; see Deliverable 4.)

Log/processor retention (SendGrid delivery logs, any search index or cache stores) is covered by Deliverable 4 and is not asked again here.

**Why it matters:** the D8 receipt must state that backup copies expire on the infra retention schedule — never a blanket "instantaneous erasure" claim. The live Privacy Notice already says existing backups "may expire on a different schedule from active data" (`privacy/page.tsx:622-623`) and that provider-managed backups may retain information until they expire or are overwritten (`:552-555`). Without the facts above the receipt copy and Deliverable 4 remain marked "pending infra confirmation."

---

## What Happens After You Answer

1. Answers are recorded in the Stage A decision record; affected sections of Deliverables 4–6 move from "pending" to final text after review. Deliverable 4 is **In Progress** in PR #988 (draft under review; #820 not accepted); Deliverable 5 is **In Progress** in PR #972 (#821 open; approved 2026-12-25, not merged); Deliverable 6 is **In Progress** in PR #989 (draft under review against the live Privacy Notice; #822 not accepted).
2. Deliverable 4 (Retention & GDPR Analysis) uses your retention ratifications; Deliverables 5 (Synthetic Fixtures/QA Plan) and 6 (Privacy Notice Readiness) follow.
3. After full Stage A review, follow-up **implementation** issues are filed separately (per scope discipline). **The list starts from the D8 verification ledger:** disabled-account refusal and the moderator `disableUser`/`enableUser` write path with `StaffAction` audit rows have already shipped (#835, `d38f57b8` — a `disabled` account is refused in the GraphQL context, on subscriptions and on refresh, `context.ts:124-126`, `subscriptions.ts:95-127`; `userResolver.ts:1288-1355`), so they are no longer candidates. The remaining candidates are: the **D8 audit/verification ledger** for deletion operations (append-only, recording which operations ran and were verified — `StaffAction` is the precedent, not the ledger); a deletion status distinct from `disabled` and guards on `enableUser` (#986 proposes `deletion_in_progress`, under review); **wiring the #959 reputation/invitation erasure utility into an account-deletion job** (#944 open); **DirectMessage and legacy `Roster` removal** (schema, dormant types and scripts — per the O4 answer); and the **six critical gaps** (D2 self-service workflow, D3–D5 disassociation, D4–D5 read-only enforcement, D6 social-graph cleanup, D7 evidence workflow for credible reports of serious misconduct or safety issues, D9 username/email reservation). A separate quarantine for member-deleted content is not an implementation candidate: it is out of release and current implementation scope.
4. Nothing is implemented under #576 itself; none of #818/#819/#820 is accepted or implemented. (Separately, staff run the manual email process described by the live Privacy Notice; that is operational work tracked in #819, not an outcome of this documentation issue.)

---

## Paste-Ready Summary (for email / GitHub comment)

> Stage A audit: the decision packet has been reconciled with the 2026-12-25 launch scope update on #576 and with what is on `main`. Five items need input:
>
> **Legal (retention):** (O1) TermsAcceptance — retain disassociated as an Art. 6(1)(c) contractual record, or delete? (The live Privacy Notice already says minimal acceptance records may be kept after closure.) (O2) VoteLog — verified legacy-only, never written today; we recommend delete.
> **Founder (policy):** (O3) "Deleted member" via minimal tombstone vs. hard delete + nullable relations — noting the essay's constraint that votes must leave no reconstructible per-member history; (O4) legacy `rosters` rows — drop them (and the dormant model/types), or keep as a dated read-only archive? (Already done: the frontend uses the Buddy and UserBlock APIs, #582 is merged, and `getRoster` is removed.) (O5) UserReputation — recommend full retirement of `conductScore` (rows + on-the-fly calculation + profile exposure); an operator utility for the stored rows shipped in #959.
> **Infra (facts only):** (O7) the backup and restore tooling is in the repository (#870: encrypted scheduled job, archives pruned after `BACKUP_KEEP_DAYS`, 14 by default; restore into a separate empty database with a check). Please confirm: is the scheduled job deployed and on what schedule; what is the effective keep period and are there provider snapshots; where are the archives stored; has a restore been tested and when. Who will own replaying completed deletions after a restore. The essay approves the three-part backup principle.
>
> **D7 — no founder answer needed.** The 2026-12-25 launch scope update says that for v2.0 account closure and eligible deletion requests use the manual email process in #566 (tracked in #819; the Privacy Notice at /privacy already promises a reply within 30 days). The 14-day screening window and 30-day ordinary maximum apply, in future design, only to credible reports of serious misconduct or safety issues — retain only the specific reported item and necessary context, restrict access, remove the evidence when review ends — and are design criteria until enforceable and verified. Clocks, if built, start at valid deletion authorization (trusted server UTC `authorizedAt`) and never reset; ordinary deletion continues in parallel with no account-wide hold. Any separate quarantine for member-deleted content is out of release and current implementation scope; the earlier conditional proposal is historical context and does not authorize implementation or changes to live retention.
>
> **Operational facts for the manual process (tracked privately, not a founder policy decision):** who owns the `admin@quote.vote` mailbox and the backup, who operates in production, the escalation contact, the ownership-verification method, and where the restricted request log is kept (#819).
>
> Full packet with evidence, options, and recommendations: `docs/issue-576-account-deletion/founder-decision-requests.md` in PR #983 (branch `issue-576-account-deletion-audit`; #983 merges last, after #984, #985, #987, #988 and #989).
