# Account Deletion Audit — Executive Summary

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Sub-issue:** [#817 Audit Account Data Inventory and Existing Deletion Behavior](https://github.com/QuoteVote/quotevote-next/issues/817)  
**Branch:** `issue-817-account-data-inventory` (forked from `issue-576-account-deletion-audit`; **merged with current `main` 2026-12-01**)  
**Date:** 2026-11-05 (revised 2026-11-24 — PO review corrections; revised 2026-11-30 — #817 fields and findings; **revalidated 2026-12-01 against current `main`** per the #817 review; D7 policy wording reconciled 2026-12-24 to the 2026-12-16 amendment)

**Status:** Stage A — Documentation and Audit (drafts under review; no production mutation, no acceptance or implementation claimed)

---

## Purpose

This audit documents Quote.Vote's current account-deletion capabilities against the founder-approved D1–D9 policy. The goal is to produce an evidence-based review that identifies gaps, specifies a safe implementation plan, and raises focused follow-up issues — **without** deleting real accounts, deploying a self-service feature, or publishing an unverified privacy guarantee.

**This Stage A work does not authorize:**
- Deleting or anonymizing real accounts
- Executing destructive production commands
- Deploying a self-service deletion feature
- Publishing an unverified privacy guarantee

---

## Revision Note (2026-11-24; corrected 2026-11-30; **revalidated 2026-12-01**)

PO review feedback has been incorporated; the #817 review then required a revalidation against current `main` (~260 commits had landed since this branch's baseline):

1. **Count corrected:** **25 of 28** Prisma models reference users (StaffAction added by #835-era changes; previously 24 of 27). Of the 25, **20 are runtime-active** and **5 are legacy** — never written by the current backend (VoteLog, DirectMessage, Roster, UserReputation, Collection).
2. **Evidence labels added:** every inventory claim is now labeled ✅ verified runtime behavior (file:line), 📋 schema-based assumption, or ⚠️ legacy.
3. **Out-of-policy items removed:** quotation-notification and a dedicated removal-request workflow were excluded from the approved policy by design — they are no longer listed as missing features.
4. **Retention analyses added:** TermsAcceptance, VoteLog, and UserReputation/`conductScore` (see data inventory).
5. **Verified:** DirectMessage is dead; Roster is backend-only legacy (frontend weaned onto `GET_BUDDY_LIST`); backups are not in the repo (infra questionnaire issued).
6. **Scope:** implementation issues are filed separately after Stage A review; #576 remains documentation-only.
7. **(2026-11-30, #817)** Per-model owner/provenance/visibility/retention fields, verified infrastructure findings (no search/cache/Morgan; winston-only logs), and the SendGrid processor inventory were added to `01-data-inventory.md`. That pass classified Vote as legacy ("no vote write path") — **true of the stale pre-merge baseline only.**
8. **(2026-12-01, #817 review revalidation)** Branch merged with current `main` (`dc1fe1f`) and every affected finding re-verified: **voting is implemented** (`voteResolver.ts`; withdrawal works, including after post closure per D4); **disabled-account enforcement closed** (#835: immediate on HTTP, ≤60 s on subscriptions, with moderator-gated `disableUser`/`enableUser` + `StaffAction` audit); **`Post.reportedBy` is staff-gated** (#846); **TermsAcceptance gained a reacceptance flow** (#836); **`followUser`/`reportUser`/`createTag`/`getUserInvites` now have resolvers**; email/password changes require the current password (#845); Approve/Reject confirmed as **intended member-facing voting actions**; and **D9 policy is already decided** — username reservation is an implementation gap, not an open question. See the data inventory's 2026-12-01 verification log.
9. **(2026-12-24, D7 amendment reconciliation)** D7 wording is aligned to the canonical **2026-12-16 amendment** in #576: preliminary incident-specific screening is at most **14 elapsed days (14 × 24h)** and qualified incident evidence at most **30 elapsed days (30 × 24h)** from the same valid deletion authorization, recorded as a trusted server UTC `authorizedAt`. The amendment supersedes the earlier pre-amendment D7 timing, timezone and completion-anchor rules. Author-deleted public-text quarantine is **conditionally approved policy direction only — DO NOT IMPLEMENT** pending legal, engineering, disclosure and separate production approval. Deliverables 2–4 are drafts under review (not accepted/implemented); Deliverable 5 remains with its assignee and Deliverable 6 is pending.

---

## Current State (What Exists Today)

**What works:**
- ✅ Individual content deletion: members can delete their own posts, comments, quotes, and chat messages (soft-delete flags)
- ✅ Tombstone text for deleted chat messages: "Message deleted by its author"
- ✅ Authorization checks: author-only deletion for all content types
- ✅ **(revalidated 2026-12-01)** Vote casting and withdrawal: `addVote`/`deleteVote` are implemented (`voteResolver.ts`); withdrawal reduces aggregate totals transactionally and remains possible after post closure (D4-aligned)

**What's missing:**
- ❌ **No account deletion workflow** — no way for a member to permanently delete their account
- ❌ **No "Deleted member" attribution** — deleted content still shows the original user's identity
- ❌ **No bulk cleanup** — no mechanism to remove or disassociate all data for a user
- ❌ **No social graph cleanup** — Buddy/Follow/Block relationships persist after deletion
- ❌ **No moderation evidence workflow** — no D7 14-elapsed-day preliminary screening, 30-elapsed-day qualified-evidence limit, or automatic purge for reports; author-deleted public-text quarantine is blocked/not implemented
- ❌ **No D9 identifier lifecycle** — former usernames are not reserved, and freshly verified email reuse is not yet tied to a verified new internal identity with no inherited history

**Data model:** 25 of 28 Prisma models reference users (revalidated 2026-12-01 against current `main`; Content, Creator, and Domain are out of scope; StaffAction added). Verified: **20 runtime-active, 5 legacy** — never written by the current backend.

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
- No DM deletion, unsend, or hide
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
- Ordinary account deletion continues in parallel; no account-wide hold
- Author-deleted public-text quarantine: **conditionally approved direction only, DO NOT IMPLEMENT** (blocked pending legal/engineering/disclosure/separate production approval); if ever approved, item-level max **30 elapsed days** from trusted content-deletion event, never later account deletion, with earliest applicable ordinary expiry on overlap

**D8 — Fulfillment:**
- Verified completion of every operation
- Post-completion receipt explaining what remains and why

**D9 — Identifier reuse:**
- Old usernames reserved (cannot be reused)
- Email can register new account (new ID, no inherited data)
- Old profile URLs resolve to "Deleted member" (never rebind to new account)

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

3. **Read-only enforcement (D4, D5):**
   - Post-chat read-only after post deletion (UI + backend + subscriptions)
   - DM room read-only after account deletion
   - Prevent sending messages to deleted account

4. **Social graph cleanup (D6):**
   - Remove all Buddy/Follow/Block relationships (incoming and outgoing)
   - Cancel pending buddy requests
   - Update counts, indexes, and notifications

5. **Moderation evidence workflow (D7, 2026-12-16 amendment):**
   - Detect pending reports at valid deletion authorization and record trusted server UTC `authorizedAt`
   - Max 14-elapsed-day preliminary incident-specific screening hold from `authorizedAt`
   - Max 30-elapsed-day qualified-evidence retention from the same authorization, inclusive of screening; earlier when purpose ends
   - Automatic purge at expiry; clocks never reset on retries/delayed completion/partial failures/late reports/moderator reopening/restore
   - Ordinary deletion runs in parallel; no account-wide hold; evidence isolation, qualification and audit trail
   - Quarantine **DO NOT IMPLEMENT** — blocked pending affirmative legal, engineering, disclosure and separate production approval

6. **Username reservation and verified email reuse (D9):**
   - Reserve old usernames (smallest justifiable identifier)
   - Allow freshly verified email reuse with new internal ID
   - Prevent old profile URLs from rebinding to new accounts

---

## Proposed Approach (Stage A Deliverables)

**Deliverable 1:** ✅ **Data inventory** (this document's companion) — revised per PO review (2026-11-24)
- 24 of 27 models mapped with user references, current behavior, policy gaps
- Every claim labeled ✅ verified runtime / 📋 schema-only / ⚠️ legacy
- Retention analyses: TermsAcceptance, VoteLog, UserReputation/`conductScore`
- Backup questionnaire for founder/infra (verified: no in-repo backups exist)
- Policy mapping matrix (D1–D9 per model)
- Dependencies and cross-references

**Deliverable 2:** **Authorization/security assessment** — draft `02-authorization-security-assessment.md` under review; D7 amendment coverage added 2026-12-23; #818 not accepted or implemented
- Map existing auth patterns against D2 requirements
- Identify missing fresh-login checks, email-link tokens, session revocation
- Assess CSRF protection, rate limiting, audit logging
- Assess amended D7 evidence isolation, permissions, trusted UTC `authorizedAt`, 14/30 elapsed-day limits and blocked quarantine

**Deliverable 3:** **Conditional deletion state machine/runbook** — draft `03-deletion-state-machine.md` revised for amended D7 2026-12-23; under review; #819 not accepted or implemented
- Design workflow: fresh auth → confirmation → email link → access revocation → per-domain operations → verification → receipt
- Mark each step as implemented/manual/proposed
- Document idempotency, retries, failure recovery
- No executable production commands

**Deliverable 4:** **Retention and GDPR analysis** — newly drafted `04-data-retention-privacy-compliance.md` 2026-12-23; under review; #820 not accepted or implemented
- Active/archived/backup/security-legal-hold data
- Special-category implications (civic posts/votes = Article 9 opinions)
- Username reservation justification
- Current backup schedules and proposed retention
- Quarantine legal/engineering gates listed; implementation remains blocked

**Deliverable 5:** **Synthetic-data fixtures and QA plan** — pending, remains with its assignee (#821); not complete
- Test scenarios for D1–D9 with synthetic accounts
- Distinguish executed tests from proposed tests
- Edge cases: day 0/8/15/29/30 expiry boundaries, pending reports, late reports, restore replay, blocked-quarantine fail-closed checks, late DM reports

**Deliverable 6:** **Privacy Notice readiness assessment** — pending (#822)
- Which claims are demonstrably supported now
- Which require implementation
- Which require legal review
- Coordinate with #566 / PR #569

---

## Open Questions for Founder/Legal

**Questions answered by the essay/founder decisions:**

- ✅ **GDPR Article 9 implications** — Civic posts/votes may disclose special-category opinions. Essay explicitly flags this as "requiring particular analysis." The 30-day policy does not establish GDPR compliance by itself. Legal analysis still needed, but the issue is acknowledged.
- ✅ **"Deleted member" anonymization** — Essay explicitly states: "'Deleted member' is disassociation, not a guarantee of GDPR anonymization." Text content remains identifying; third-party copies exist. This limitation is acknowledged.
- ✅ **D7 timing and quarantine policy** — Founder amendment (2026-12-16): preliminary screening is at most **14 elapsed days (14 × 24h)** and qualified evidence at most **30 elapsed days (30 × 24h)** from valid deletion authorization (trusted server UTC `authorizedAt`), inclusive of screening, with clocks never reset by retries, delayed completion, partial failures, late reports, moderator reopening or backup restore. Author-deleted public-text quarantine is conditionally approved only and **DO NOT IMPLEMENT** pending legal, engineering, disclosure and separate production approval. This supersedes earlier D7 timing, timezone and completion-anchor wording.

**Questions still open:**

1. **TermsAcceptance retention** — analysis drafted (2026-11-24): the record retains `userId`, `termsVersion`, SHA-256 `termsHash`, `acceptedAt`, `source` (no IP/UA); it exists to prove which Terms version a member accepted; candidate GDPR Art. 6(1)(c) contractual record. Awaiting legal sign-off: retain-disassociated vs. delete with account.

2. **VoteLog retention** — analysis drafted (2026-11-24): never written by the current backend; legacy token-economy audit log with no active consumer; the "financial record" claim is weak. Recommendation: treat as deletable personal data unless legal says otherwise.

3. **Backup retention** — verified (2026-11-24) that **no backup mechanism exists in the repository** (externally hosted DB; no scripts/cron/dumps). Schedule, retention, restore testing, and deletion-replay policy must be confirmed by the founder/infra operator (questionnaire in the data inventory).

4. **Legacy models** — **answered by verification (2026-11-24):** `DirectMessage` is dead (no Mongoose model, no GraphQL exposure, no frontend usage). `Roster` is read-only legacy: GraphQL-exposed, read by 4 frontend components, zero runtime writes, with an idempotent backfill to BuddyRelationship/UserBlock. Remaining founder decision: run backfill as a deletion-workflow prerequisite vs. retire after UI weaning; confirm whether legacy production rows exist.

5. **UserReputation/`conductScore`** — verified the current backend never writes it, but reads stored legacy rows or **computes the score on the fly** (displayed on profiles). Founder decision: delete stored rows with the account **and** retire the on-the-fly calculation, or keep the concept.

6. **D7 timing anchor and remaining gates** — **policy anchor resolved by the 2026-12-16 amendment:** both ordinary D7 clocks start at **valid deletion authorization** (trusted server UTC `authorizedAt`), not verified completion: max **14 elapsed days** preliminary screening and max **30 elapsed days** qualified evidence inclusive of screening. The earlier essay cross-check wording is superseded historical context only. Open items are implementation/legal gates (trusted UTC clock and immutable `authorizedAt`/ledger, incident-scoped isolated store, qualification/audit, automatic expiry, restore replay, lawful-exception process) and the separate quarantine legal/engineering/disclosure/production gates; quarantine remains blocked/not implemented.

---

## Next Steps

1. ~~PO review of Deliverable 1~~ **Complete (2026-11-24)** — corrections applied; **#817 accepted/closed 2026-12-01**
2. **Deliverable 2: authorization/security assessment** — **draft under review** (`02-authorization-security-assessment.md`; D7 amendment coverage added 2026-12-23; #818 not accepted/implemented)
3. **Deliverable 3: state machine/runbook** — **draft revised for amended D7 (2026-12-23), under review** (`03-deletion-state-machine.md`; #819 not accepted/implemented)
4. **Deliverable 4: retention and GDPR analysis** — **new draft under review** (`04-data-retention-privacy-compliance.md`, 2026-12-23; #820 not accepted/implemented; legal/founder decisions still open)
5. **Founder/legal decisions** on the refined open questions above (D7 policy anchor resolved; implementation/legal gates open)
6. **Continue with Deliverables 5–6** — Deliverable 5 (#821) remains with its assignee, not complete; Deliverable 6 (#822) pending
7. **Stage A exit gate:** inventory, code-backed behavior map, proposed runbook, synthetic QA plan, identified risks, and targeted follow-up tickets reviewed (without declaring production readiness)

**Stage A exit does not authorize production deletion.** A separate production exit gate requires founder/policy and legal review, implemented behavior passing synthetic tests, and an assigned responsible operator.

---

## Technical Detail

For the full technical inventory with model-by-model analysis, current deletion behavior, policy mapping matrix, and dependencies, see:

**`docs/issue-576-account-deletion/01-data-inventory.md`**

For the D2 authorization/security assessment (Deliverable 2):

**`docs/issue-576-account-deletion/02-authorization-security-assessment.md`**

For the conditional deletion state machine and runbook (Deliverable 3):

**`docs/issue-576-account-deletion/03-deletion-state-machine.md`**

For the retention and GDPR analysis (Deliverable 4):

**`docs/issue-576-account-deletion/04-data-retention-privacy-compliance.md`**

---

## References

- [Issue #576: Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)
- [Issue #566 / PR #569: Privacy Notice](https://github.com/QuoteVote/quotevote-next/issues/566)
- [Issue #565 / #573: Terms of Service](https://github.com/QuoteVote/quotevote-next/issues/565)
- [Issue #508 / #169: Social-model migration](https://github.com/QuoteVote/quotevote-next/issues/508)
- Founder's essay: *What the Room Remembers* (attached to issue)
