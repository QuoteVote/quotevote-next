# Stage A — Founder Decision Requests

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)
**Branch:** `issue-576-account-deletion-audit`
**Issued:** 2026-11-24
**Updated:** 2026-12-24 — 2026-12-16 D7 amendment recorded; Stage A deliverable statuses corrected to drafts under review
**Purpose:** Consolidated decision packet for the founder (and, where marked, legal review). These decisions feed review of Stage A Deliverables 4–6 and finalization of the state machine. Each request lists what was **verified in the repository** (with evidence), the options, our recommendation, and what the answer unblocks.

**Scope reminder (per PO, 2026-11-24):** #576 stays documentation, architectural audit, and verification plan. Nothing here authorizes production mutation or implementation; answers feed the document set and the follow-up issues filed after Stage A review.

---

## How to Answer

Reply per decision ID (O1–O7), or tick the option inline — **the non-O6 decisions remain open. O6's D7 policy anchor is resolved at policy level by the 2026-12-16 amendment and recorded below for reference.** If an answer needs more investigation, say so — the affected deliverable section will be marked "pending founder/infra confirmation" rather than guessed. Already-settled decisions are **not** re-asked.

| ID | Decision | Answer owner | Blocks |
|----|----------|--------------|--------|
| O1 | TermsAcceptance retention basis | Legal | Ledger row 18; receipt copy; Deliverable 4 |
| O2 | VoteLog retention basis | Legal | Ledger row 19 |
| O3 | User record: tombstone vs. hard delete | Founder + Stage B schema design | Ledger rows 2, 7–10, 24 |
| O4 | Roster retirement sequencing | Founder | Ledger row 5 |
| O5 | UserReputation / `conductScore` | Founder | Ledger row 17; D3 tombstone content; Stage B scope |
| O6 | D7 window anchors — **policy anchor resolved by the 2026-12-16 D7 amendment** (recorded below; no founder input needed) | — | No policy question remains; Stage B implementation and separate legal/engineering gates remain open (see O6) |
| O7 | Backup schedules and deletion-replay policy — **principle approved by the essay; only exact durations and infra facts remain** | Founder/infra | Receipt copy; Deliverable 4; restored-backup replay requirement |

**Essay cross-check (2026-11-25) and D7 supersession (2026-12-16):** this packet was validated paragraph-by-paragraph against the founder's approved essay (*What the Room Remembers*, first draft with Otavio review, 11/03/26). Anything the essay settles is recorded, not re-asked. O6 is the notable case: an earlier draft asked the founder to choose D7 anchors and recommended options that contradicted the approved policy, so that ask was withdrawn. The founder then **amended D7 on 2026-12-16**; that amendment is now controlling and supersedes the earlier O6 timing, timezone/holiday and completion-anchor wording recorded in older versions of this packet (kept only as labelled historical context in O6 below). The essay's broader principles remain context, but #576 including its amendments is canonical.

---

## O1 — TermsAcceptance Retention (Legal Review)

**What is retained (✅ verified, `prisma/schema/user.prisma`, collection `terms_acceptances`):**
`userId`, `termsVersion`, SHA-256 `termsHash`, `acceptedAt`, `source` (`direct_registration` | `invite_completion`). **No IP address, no user-agent, no device data.**

**Why it exists:** proof, in a dispute or regulatory request, of which Terms version a specific member accepted and when. Written exactly once per (user, terms version), atomically with account creation (`app/data/utils/authentication.ts:236-242`, `app/data/resolvers/userInviteResolver.ts:598-604`); all values server-derived; not exposed on any public GraphQL field.

**Actual legal/financial purpose:** candidate **contractual-obligation record** (GDPR Art. 6(1)(c) — proof of contract / compliance with a legal obligation). Not a financial record. Minimal: one row per accepted version, no behavioral data.

**Options:**

- [ ] **R1 — Retain, disassociated (recommended if legal confirms the basis):** keep `termsVersion`/`termsHash`/`acceptedAt`/`source`; replace `userId` with an unlinkable one-way digest so the row can no longer be tied to the deleted account.
- [ ] **R2 — Delete with the account:** applies if legal cannot confirm Art. 6(1)(c).

**Recommendation:** R1 if confirmed, R2 otherwise. Per PO (2026-11-24): the retention decision follows this analysis and your legal review.

---

## O2 — VoteLog Retention (Legal Review)

**Verified (⚠️ legacy, repo-wide check 2026-11-24):** `votelogs` is **never written by the current backend** — no resolver, service, GraphQL type, or frontend usage reads or writes it; the Mongoose model is referenced only by CRUD test scripts. All existing rows are pre-migration legacy data from the old token economy (per-vote audit log with token costs).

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

## O4 — Roster Retirement Sequencing (Founder)

**Verified (2026-11-24):** `Roster` is ⚠️ read-only legacy — GraphQL-exposed (`getRoster`, `User.rosters`, `Tag.rosters`) and read by 4 frontend components (`BuddyListWithPresence`, `MessageSend`, `MessageBox`, `UserSearchResults`); **zero runtime writes**; the idempotent `roster:backfill` script writes only BuddyRelationship/UserBlock. The frontend buddy-mutation contract is broken (#582 — frontend sends legacy Roster-shaped arguments).

**Question:** confirm the retirement sequence:

- [ ] **S1 — Fix #582 first, wean the 4 readers onto Buddy-shaped queries, then hard-drop Roster (recommended):** safest; no read-path breakage.
- [ ] **S2 — Drop Roster on a flag date and fix readers in the same window:** faster, but couples UI rework to schema removal.

**Also needed from infra (one-time read-only check):** whether production still contains live `rosters` rows and their rough volume, so the backfill prerequisite can be confirmed. (The repo cannot answer this.)

---

## O5 — UserReputation / `conductScore` (Founder)

**Verified (2026-11-24):** `UserReputation` is **never written by the current backend** (writes exist only in tests/scripts). Stored legacy rows are read raw (`app/data/resolvers/utils/reputation.ts:340-361`); when no row exists, a score is **computed on the fly and not saved**, then exposed publicly on profiles via the `User.reputation` field resolver (`userResolver.ts:954-961`). `conductScore` is a 0–500 behavioral score (neutral 300; up to +100 for vote ratio, +50 posts, +50 comments), weighted at **40% of `overallScore`** — derived entirely from public activity, not reports. The `getUserReputation` query is a dead declaration (SDL only, no resolver).

**The persistent-reputation concern (per PO, 2026-11-24):** removing stored rows alone does **not** stop reputation scoring — the on-the-fly path keeps the concept alive for every account, deleted or not. This is per-user profiling reduced to a number and publicly displayed.

**Options:**

- [ ] **P1 — Full retirement (recommended):** delete stored rows with the account **and** retire the calculation path — remove the `User.reputation` resolver exposure and frontend consumers; remove the dead `getUserReputation` declaration. Follow-up issue, per scope discipline.
- [ ] **P2 — Delete rows only:** on-the-fly scoring continues for all members; the founder concern is only partially addressed.
- [ ] **P3 — Keep the concept:** retained deliberately as product behavior; D3 tombstone content must then decide what a deleted member's profile exposes.

**Essay cross-check:** the essay states "We would also resist, specifically, any internal reputation score derived from **moderation history**" and warns that a number "built from inconsistent reports, shifting standards, and subjective readings is a confident summary of uncertain things." `conductScore` is derived from **public activity** (vote ratio, post/comment counts), not moderation history, so the essay does not directly settle this question — but its broader principle, that institutional memory must stay "sealed off from anything that could become behavioral profiling," is the concern the founder flagged. The decision is whether the public-activity derivation is a meaningful distinction or the same profiling in different clothes.

**Recommendation:** P1. The score is legacy in every observable way (never written, stubbed metrics, dead query), and its public display is the persistent-reputation tracking the founder flagged.

---

## O6 — D7 Window Anchors — policy anchor resolved by the 2026-12-16 amendment (recorded, not re-asked)

**Current policy (controlling): the 2026-12-16 D7 amendment to #576.** It supersedes the earlier essay cross-check wording recorded in prior versions of this packet, including the **superseded historical** two-business-day preliminary hold, the **superseded historical** Pacific Time (`America/Los_Angeles`) / U.S. federal-holiday calculation, and the **superseded historical** anchor at "verified account deletion" / later verified completion. Those older rules are historical context only, are not current policy, and must not be implemented.

Under the 2026-12-16 amendment:

- **Preliminary incident-specific screening — max 14 elapsed days (14 × 24 hours):** When an unresolved report exists at valid deletion authorization, only the reported incident and minimum necessary context may enter a screening hold for at most 14 elapsed days from **valid deletion authorization** (email-link activation), recorded by a trusted server UTC timestamp (`authorizedAt`). An unreviewed or unqualified hold expires automatically at that deadline unless a separately documented legal obligation or applicable lawful exception applies; erase earlier when no justified necessity remains. A report is an allegation and does not by itself qualify the record for the remaining period.
- **Qualified incident evidence — max 30 elapsed days (30 × 24 hours):** Only a designated moderator/administrator with explicit moderation permissions may qualify a credible safety concern or credible serious/material suspected Terms violation, with reviewer identity, timestamp and written incident-specific justification. Qualified evidence may be kept for a maximum of 30 elapsed days from the **same** valid deletion authorization, **inclusive** of the 14-day preliminary period. Erase earlier when the investigation concludes; automatic expiry is mandatory even when moderation is backlogged. Longer retention requires a separate documented lawful exception with specific scope, designated approval, access controls and expiration/review criteria.
- **Non-resetting clocks:** retries, delayed completion, partial failures, late reports, moderator reopening, and backup restoration never reset or extend either clock. Ordinary account deletion continues in parallel after valid authorization; there is no account-wide 30-day hold.
- **Author-deleted public-text quarantine — conditionally approved direction only, DO NOT IMPLEMENT:** blocked from implementation, additional retention or activation pending affirmative qualified legal review (including lawful basis, Article 9, necessity/proportionality and less intrusive alternatives), verified technical/security feasibility, updated member disclosures, and separate production approval. If ever approved, it is separate and isolated, with item-level maximum **30 elapsed days (30 × 24 hours)** from the trusted server-recorded **content-deletion event** — never from later account deletion — and earliest applicable ordinary expiry governs overlaps unless a separately documented lawful exception justifies different treatment.

**What remains open (implementation and legal gates, not a founder policy-anchor question):** Stage B engineering requirements remain (trusted server UTC clock and immutable `authorizedAt`/ledger, incident-scoped isolated evidence store, role-restricted qualification and audited access, automatic expiry independent of staff action, restore replay of deletion and expiry, separate lawful-exception workflow); `03-deletion-state-machine.md` is revised as a draft under review (#819 not accepted/implemented). The quarantine's legal, engineering, disclosure and separate production approvals remain blocked/outstanding. Deliverable 4 (`04-data-retention-privacy-compliance.md`) is newly drafted and under review (#820 not accepted/implemented); Deliverable 5 fixtures remain with the #821 assignee and are not complete.

**Historical note:** the 2026-11-25 essay cross-check previously recorded that both windows would anchor at verified account deletion, inclusive of preliminary days, with unqualified holds expiring. That wording is **superseded historical context only** and must not be used for implementation or policy. No further founder action is required for O6.

---

## O7 — Backup Schedules and Deletion-Replay Policy (Founder/Infra)

**Verified (2026-11-24):** **no backup mechanism exists in the repository** — no scripts, no cron, no `mongodump`, no CI workflow. The database is externally hosted (replica set required for Prisma transactions, `scripts/check-replica-set.ts`).

**Already settled by the essay (Appendix A, "Backups") — not re-asked:** personal data leaves active systems per the deletion rules; backups stay protected and isolated from ordinary application use until documented expiration; completed deletions are reapplied before restored data enters normal use. The essay states the **principle** is approved and leaves only the **exact durations** to engineering investigation and legal review (Appendix C).

**What remains open (facts only, per the essay):**

1. Provider and backup type (provider-automatic snapshots, PITR, external dumps?)
2. Snapshot schedule and retention period
3. Whether restores are tested, and where the restore runbook lives
4. Policy for replaying a deletion against restored backups (see requirement above)
5. Log/processor retention (SendGrid delivery logs, any search index or cache stores)

**Why it matters:** the D8 receipt must state that backup copies expire on the infra retention schedule — never a blanket "instantaneous erasure" claim. Without these facts the receipt copy and Deliverable 4 remain marked "pending infra confirmation."

---

## What Happens After You Answer

1. Answers are recorded in the Stage A decision record; affected sections of Deliverables 4–6 move from "pending" to final text after review. Deliverable 4 is newly drafted and under review (#820 not accepted); Deliverables 5 (#821, remains with its assignee and is not complete) and 6 (#822, pending) follow.
2. Deliverable 4 (Retention & GDPR Analysis) uses your retention ratifications; Deliverables 5 (Synthetic Fixtures/QA Plan) and 6 (Privacy Notice Readiness) follow.
3. After full Stage A review, follow-up **implementation** issues are filed separately (per scope discipline) — candidates already include: `accountStatus` context enforcement, admin `accountStatus` write path, D8 audit/verification ledger, Roster/DirectMessage retirement, and the six critical gaps (D2 workflow, D3–D5 disassociation, D4–D5 read-only enforcement, D6 social-graph cleanup, amended D7 evidence workflow, D9 username/email reservation). Author-deleted public-text quarantine is not an implementation candidate while blocked.
4. Nothing is implemented under #576 itself; none of #818/#819/#820 is accepted or implemented.

---

## Paste-Ready Summary (for email / GitHub comment)

> Stage A audit (Deliverables 1–3) is revised per your review, and the decision packet has been cross-checked paragraph-by-paragraph against your essay. Six items need input:
>
> **Legal (retention):** (O1) TermsAcceptance — retain disassociated as an Art. 6(1)(c) contractual record, or delete? (O2) VoteLog — verified legacy-only, never written today; we recommend delete.
> **Founder (policy):** (O3) "Deleted member" via minimal tombstone vs. hard delete + nullable relations — noting the essay's constraint that votes must leave no reconstructible per-member history; (O4) Roster retirement sequencing (fix #582 first?); (O5) UserReputation — recommend full retirement of `conductScore` (rows + on-the-fly calculation + profile exposure).
> **Infra (facts only):** (O7) backup schedule/retention durations, restore testing, deletion-replay runbook, SendGrid/log retention — the essay approves the three-part backup principle and leaves only the exact durations to investigation.
>
> **D7 updated by the 2026-12-16 amendment (no longer an open question):** the policy clocks start at valid deletion authorization — trusted server UTC `authorizedAt` — not verified completion: max **14 elapsed days (14 × 24h)** preliminary incident-specific screening and max **30 elapsed days (30 × 24h)** qualified-evidence retention inclusive of screening; earlier when purpose ends; clocks never reset from retries, delayed completion, partial failures, late reports, moderator reopening or restore; ordinary deletion continues in parallel with no account-wide hold. Author-deleted public-text quarantine is conditionally approved direction only and **DO NOT IMPLEMENT**, blocked pending legal, engineering, disclosure and separate production approval. Earlier wording on this point is superseded historical context only. Implementation/legal gates remain open, but no D7 policy-anchor answer is needed from the founder.
>
> Full packet with evidence, options, and recommendations: `docs/issue-576-account-deletion/founder-decision-requests.md` on branch `issue-576-account-deletion-audit` (updated for the 2026-12-16 amendment).
