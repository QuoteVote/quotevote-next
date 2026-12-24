# Stage A: Documentation and Audit Roadmap

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Branch:** originating umbrella `issue-576-account-deletion-audit`; current #818/#819 work branch `issue-818-authorization-security`
**Purpose:** Inspect, document, and design — without production mutation  
**Exit Gate:** All deliverables reviewed (does not authorize production deletion)

---

## 📋 Deliverable 1: Evidence-Linked Data Inventory

- [x] Map all Prisma models with user references
- [x] Document current deletion behavior per model
- [x] Identify existing soft-delete flags and mutations
- [x] Map denormalized arrays (followingIds, userIds, readBy)
- [x] Document legacy models (DirectMessage, Roster)
- [x] Create policy mapping matrix (D1–D9 per model)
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

**Status:** ✅ Revised — PO review corrections applied (2026-11-24); ✅ upgraded for **#817** (2026-11-30); ✅ **revalidated against current `main` and accepted — #817 closed as completed (2026-12-01)**. The 2026-11-30 "Vote has no write path" correction was itself corrected by the revalidation (voting is implemented, `voteResolver.ts`); final counts 25 user-referencing models of 28, 20 runtime-active, 5 legacy. Security/privacy findings routed by the reviewer to #851–#855. See the verification logs (2026-11-24, 2026-11-30, 2026-12-01) in `01-data-inventory.md`.

**PO-review rework checklist (2026-11-24):**
- [x] Correct model count in executive summary: 22 → **24 of 27** user-referencing models
- [x] Add evidence labels throughout: ✅ verified runtime (file:line) / 📋 schema-only / ⚠️ legacy-dead
- [x] Remove quotation-notification and dedicated removal-request items from gap lists (intentionally out of policy; voluntary removal via DMs stays)
- [x] Add TermsAcceptance retention analysis — retained fields (`userId`, `termsVersion`, SHA-256 `termsHash`, `acceptedAt`, `source`; no IP/UA), purpose (proof of which terms version accepted), Art. 6(1)(c) contractual-record candidacy; see `docs/backend/terms-acceptance.md`
- [x] Add VoteLog retention analysis — verified: never written by the current backend, no GraphQL exposure, no frontend usage; legacy token-economy audit log; the "financial record" claim is weak
- [x] Add UserReputation/`conductScore` analysis — verified: never written by the current backend (tests/scripts only); stored legacy rows read raw, or computed on the fly and **not saved**; `conductScore` (baseline 300/500, vote-ratio + content-count adjustments, 40% weight) exposed on profile queries; `getUserReputation` query declared with **no resolver**
- [x] Reclassify Roster: ⚠️ legacy — ~~GraphQL-exposed and read by 4 frontend components~~ **superseded:** the frontend moved to `GET_BUDDY_LIST` (2026-12-01), nested type-field resolvers are dropped at schema build (#842), and #851 (`cc0e2b66`) removed `getRoster`. No live roster-data read resolver remains; legacy Prisma/Mongoose records and script-only audit/backfill still require inventory/deletion decisions. Zero current runtime writes; idempotent `roster:backfill` writes BuddyRelationship/UserBlock and never mutates rosters
- [x] Reclassify DirectMessage: ⚠️ dead model — schema + Prisma relation only; no Mongoose model, no GraphQL type, no resolver, no frontend usage (`ChatList.tsx`'s `isDirectMessage` is an unrelated local helper)
- [x] Document backup situation: the original no-tooling finding was superseded by #870/#902/#919 (encrypted backup/restore scripts, pruning and a scheduled-job image); deployed schedule, effective retention, operational restore evidence and deletion replay remain founder/infra questions, not inferred answers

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

**Initial investigation (2026-11-24; historical findings feeding the write-up):** these bullets preserve the original audit trail, not the current upstream state. The revalidated [main]/[branch] distinctions and resolved findings are in `02-authorization-security-assessment.md`.
- Stateless JWT auth: 15-min access tokens, 7-day refresh tokens; no session store, no revocation list, no token version — D2 "session revocation" has no existing mechanism
- GraphQL context hydration selects `accountStatus` but **never checks it** — a disabled account retains full mutation access ≤15 min (new follow-up issue candidate)
- No write path anywhere sets `accountStatus: 'disabled'` — the field is enforcement-read but not admin-writable
- Refresh path does re-check the DB (disabled/missing user rejected) — killing refresh is immediate
- SendGrid fully wired (invites, investor contact, password reset); password-reset flow (1-hour single-use JWT + password fingerprint, rate-limited 3/hour per email) is the precedent for the D2 30-min single-use deletion link
- MongoDB-backed rate limiter (atomic upserts, TTL index, restart- and cross-instance-safe, fail-open) already enforced on messages (10/min), invites (10/hour), contact form, password reset — proven pattern for a deletion-mutation limit
- ~~No CSRF middleware — largely moot: auth is Bearer-header, not cookie; CORS single-origin with credentials~~ **Revalidated 2026-12-16 ([main]):** Apollo's built-in CSRF prevention remains enabled and #107/#918 tests reject simple non-JSON GraphQL/REST requests. Backend API auth uses a Bearer token read from frontend `localStorage`, but the frontend also writes JavaScript-readable `qv-token`/`qv-refresh` cookies (`SameSite=Lax`) for Next.js proxy routing/renewal. CORS, SameSite and cookie/localStorage cleanup are separate controls; none supplies deletion-token replay protection. See assessment §1.1a and §1.5.
- Authorization pattern: `requireUserId` + ownership compare + admin override (`context.user.admin === true` bypasses every ownership check)
- No audit-log infrastructure beyond winston file logs — D8's verification ledger must be new (proposed, not existing)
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
  - [x] Handle pending reports (amended D7 parallel screening track; 14/30 elapsed days from valid deletion authorization)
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

**Status (2026-12-24):** newly drafted as `04-data-retention-privacy-compliance.md` (2026-12-23); **under review — #820 not accepted or implemented**. Legal/founder decisions remain open; checklist items stay unchecked pending review/resolution. Author-deleted public-text quarantine remains **conditionally approved direction only, blocked/DO NOT IMPLEMENT**.

- [ ] Inventory active data (what's in the database)
- [ ] Inventory archived data (what's been soft-deleted)
- [ ] Document current backup schedules
- [ ] Document current backup retention periods
- [ ] Inventory security data (logs, audit trails, rate-limit counters)
- [ ] Inventory legal hold data (pending reports, qualified evidence)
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
- [ ] D7 (2026-12-16 amendment): "The preliminary 14-day screening window and 30-day ordinary maximum are policy choices, not GDPR statutory deadlines; legal review remains required"
- [ ] D7 (2026-12-16 amendment): conditional quarantine is blocked/DO NOT IMPLEMENT pending legal, engineering, disclosure and separate production approval
- [ ] D7: "Posts and votes may disclose Article 9 special-category opinions, requiring particular analysis"
- [ ] D7: "'Deleted member' is disassociation, not a guarantee of GDPR anonymization"
- [ ] D7: "The 30-day policy by itself does not establish GDPR compliance"
- [ ] D8: "Minimize and justify any post-deletion email-address processing"
- [ ] D9: "Implement the smallest justifiable reservation identifier, subject to GDPR lawful-basis and retention review"
- [ ] "Identify exact current backup schedules and propose a justified retention schedule for founder/legal review"
- [ ] "Verify restored-backup deletion replay before restored data becomes available to ordinary application use"

**Essay Principles:**
- [ ] "GDPR compliance and several exceptional workflows still require technical and legal review"
- [ ] "The 30-day policy by itself does not establish GDPR compliance"
- [ ] "No blanket claim of anonymization or GDPR compliance"
- [ ] "Founder policy vs. GDPR compliance are separate analyses"

---

## 📋 Deliverable 5: Synthetic-Data Fixtures and QA Plan

- [ ] Design synthetic account fixture: account with posts, comments, quotes, votes
- [ ] Design synthetic account fixture: account with DMs (sender and recipient)
- [ ] Design synthetic account fixture: account with social relationships (Buddy/Follow/Block)
- [ ] Design synthetic account fixture: account with pending reports (reporter and reported)
- [ ] Design synthetic account fixture: account with legacy data (Roster, DirectMessage)
- [ ] Design test scenario: D1 account state transitions (active → deleted)
- [ ] Design test scenario: D2 fresh auth, email link, cancellation before activation
- [ ] Design test scenario: D3 disassociation of public contributions, aggregate preservation
- [ ] Design test scenario: D4 post deletion tombstone, chat read-only enforcement
- [ ] Design test scenario: D5 DM preservation, read-only enforcement
- [ ] Design test scenario: D6 social graph cleanup, count updates
- [ ] Design test scenario: D7 max 14-elapsed-day preliminary screening and max 30-elapsed-day qualified retention from valid deletion authorization (`authorizedAt`), automatic expiry, non-reset/restore behavior, and blocked quarantine fail-closed checks
- [ ] Design test scenario: D8 idempotent execution, partial-failure recovery
- [ ] Design test scenario: D9 username reservation, freshly verified email reuse with new ID
- [ ] Design edge case: pending reports at valid deletion authorization (ordinary deletion parallel, no account-wide hold)
- [ ] Design edge case: elapsed-day boundaries (day 0/8/14/15/29/30), late reports, retries/delayed completion/partial failures, restore replay
- [ ] Design edge case: quarantine attempted while blocked (must fail closed; no quarantine retention/claim)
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

**Status (2026-12-24):** newly drafted as `05-privacy-notice-readiness.md`; **under review — #822 not accepted or implemented**. No legal copy published; PR #569/#970 publication, counsel, operator and technical-verification gates remain open. Checklist items stay unchecked pending review/resolution.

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

**Issue Requirements:**
- [ ] Privacy Notice readiness assessment deliverable
- [ ] "Identify which claims are demonstrably supported now, which require implementation, and which require legal review"
- [ ] "Coordinate with Draft and publish an accurate Privacy Notice at /privacy #566 / PR #569"
- [ ] "No publication or legal-copy change is authorized by this issue"

**Essay Principles:**
- [ ] "Privacy Notice is a promise document. Don't promise what the house cannot deliver"
- [ ] "Only verified outcomes appear in public copy"

---

## 🎯 Stage A Exit Gate

- [ ] All 6 deliverables completed
- [ ] PO/stakeholder review of all deliverables
- [ ] Founder decisions on refined open questions (3 answered by essay/founder, 3 answered by verification 2026-11-24; D7 policy timing resolved by the 2026-12-16 amendment; remaining founder/legal/infra decisions still open — see Notes)
- [ ] Legal review of GDPR analysis (Deliverable 4)
- [ ] Approval to proceed to Stage B
- [ ] List of targeted follow-up issues created (specific gaps)
- [ ] Stage A exit documented (does not declare production readiness)
- [ ] Stage A exit documented (does not authorize production deletion)

---

## 📚 References

- [Issue #576](https://github.com/QuoteVote/quotevote-next/issues/576)
- [Issue #566 / PR #569: Privacy Notice](https://github.com/QuoteVote/quotevote-next/issues/566)
- [Issue #565 / #573: Terms of Service](https://github.com/QuoteVote/quotevote-next/issues/565)
- [Issue #508 / #169: Social-model migration](https://github.com/QuoteVote/quotevote-next/issues/508)
- Founder's essay: *What the Room Remembers* (policy context; the canonical technical policy and open decisions are maintained in #576, not in a versioned `.docx` draft)
- [GDPR full text](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/)

---

## 📝 Notes

**Current Progress (updated 2026-12-24):**
- Deliverable 1: ✅ Accepted — `01-data-inventory.md` revised per PO review and **#817 closed as completed (2026-12-01)** after main-baseline revalidation; D7 policy wording reconciled to the 2026-12-16 amendment without changing verified inventory findings/counts/evidence
- Deliverable 2: ⏳ Draft under review — `02-authorization-security-assessment.md` distinguishes [main]/[branch]/[proposed], covers frontend `localStorage` and proxy-cookie handling (including deletion-token type rejection), reconciles CSRF with #107/#918, and added D7 2026-12-16 amendment coverage 2026-12-23. **#818 not accepted or implemented**; branch-only runtime prerequisites remain separate from `upstream/main`
- Deliverable 3: ⏳ Draft under review — `03-deletion-state-machine.md` revised 2026-12-23 for the amended D7 (14/30 elapsed days from trusted server UTC `authorizedAt`; quarantine blocked/DO NOT IMPLEMENT), keeps evidence screening parallel to ordinary deletion, makes receipt delivery independent of completion, and applies [main]/[branch]/[proposed] provenance labels. **#819 not accepted or implemented**
- Deliverable 4: ⏳ Newly drafted under review — `04-data-retention-privacy-compliance.md` (2026-12-23) covers retention, backup/restore replay, GDPR/Article 9 analysis, proposed schedule, and quarantine legal/engineering gates. **#820 not accepted or implemented**; legal/founder decisions still open; quarantine remains blocked/not implemented
- Deliverable 5: ⏳ Pending — remains with its assignee (#821); **not complete**; no synthetic QA plan delivered here
- Deliverable 6: ⏳ Newly drafted under review — `05-privacy-notice-readiness.md` (2026-12-24) reconciles the Privacy Notice drafts, maps claims to verified/proposed/legal/unverified status, flags P0/P1/P2 remediations, and confirms quarantine remains blocked/not implemented; **#822 not accepted or implemented** and no legal copy is published or authorized
- Founder decision packet: ✅ Issued (2026-11-24) and cross-checked against the essay; **O6 D7 policy anchor resolved by the 2026-12-16 amendment** (the earlier retention-clock-boundary wording is superseded historical context); remaining O1–O5/O7 decisions/infra facts remain open
- Working branch: integrated Stage A documentation draft `issue-822-privacy-notice-readiness` (stacked on #818–#820 and D7 reconciliation); documentation only — no runtime code, issue text, legal/public copy, production mutation or self-service deployment

**Questions Already Answered by Essay/Founder:**
1. ~~"Deleted member" anonymization~~ → Disassociation, NOT anonymization (text remains identifying)
2. ~~GDPR Article 9 implications~~ → Flagged as requiring particular analysis
3. ~~D7 timing/timezone rules~~ → **Superseded by the 2026-12-16 D7 amendment:** elapsed 24-hour periods (max 14 elapsed days preliminary screening; max 30 elapsed days qualified evidence from the same valid deletion authorization, inclusive of screening) from trusted server UTC `authorizedAt`; no timezone or holiday-calendar arithmetic applies; clocks never reset on retries, delayed completion, partial failures, late reports, moderator reopening or restore; quarantine is conditionally approved only and blocked/not implemented anywhere

**Questions Answered by Verification (2026-11-24):**
1. ~~Legacy model usage~~ → **Roster:** read-only legacy — GraphQL-exposed, read by 4 frontend components (`BuddyListWithPresence`, `MessageSend`, `MessageBox`, `UserSearchResults`), zero runtime writes, idempotent backfill to BuddyRelationship/UserBlock exists. **DirectMessage:** dead model (schema only; no Mongoose model, no GraphQL exposure, no frontend usage). BuddyRelationship fully replaced Roster in runtime writes.
2. ~~UserReputation persistence~~ → Current backend never writes it; reads stored legacy rows or computes on the fly (not saved); `conductScore` exposed on profile queries via `User.reputation` field resolver; `getUserReputation` query declared with no resolver
3. ~~Session revocation capability — none exists; user-record deletion is the only immediate session killer; disabled accounts retain ≤15 min GraphQL access~~ → **Superseded by #835 on [main]:** disabled accounts are rejected on new HTTP requests immediately and at subscription establishment, with periodic WS checks normally closing within 60 seconds. A failed WS status lookup leaves the socket open until the independent JWT-expiry timer (normally the remaining 15-minute access-token life), and already-running work is not cancelled. Refresh rejects disabled accounts; deletion-specific active close, fail-closed/reconciled behavior, and in-flight fencing remain [proposed]

**Open Questions for Founder/Legal (refined):**
1. TermsAcceptance retention basis — analysis drafted from `docs/backend/terms-acceptance.md`; needs legal sign-off
2. VoteLog retention basis — verified legacy-only (never written by current backend); recommend treating as deletable personal data unless legal says otherwise
3. Current backup schedules and retention periods — not answerable from the repo; infra confirmation required
4. UserReputation/`conductScore` — delete stored rows with the account **and** retire the on-the-fly calculation path, or keep? (Founder policy decision, persistent-reputation concern)
5. ~~D7 timing anchor~~ → **Policy anchor resolved by the 2026-12-16 D7 amendment:** both ordinary clocks start at **valid deletion authorization** (trusted server UTC `authorizedAt`), not verified completion — max **14 elapsed days (14 × 24h)** preliminary incident-specific screening and max **30 elapsed days (30 × 24h)** qualified evidence inclusive of screening, with earlier erasure when purpose ends and automatic expiry; clocks never reset; ordinary deletion continues in parallel with no account-wide hold. The separate conditionally approved author-deleted public-text quarantine is **blocked/DO NOT IMPLEMENT** pending legal, engineering, disclosure and separate production approval. Remaining open items are implementation/legal gates (trusted UTC clock/ledger, evidence isolation/qualification/audit, automatic expiry, restore replay, lawful exceptions) and the quarantine gates — not an unresolved policy anchor.

→ **Cross-checked against the founder's essay (2026-11-25), then amended by the founder on 2026-12-16.** The remaining decisions (plus the user-record tombstone choice and Roster sequencing) are consolidated with options, evidence, and recommendations in [`founder-decision-requests.md`](founder-decision-requests.md) (O1–O7). **O6 is resolved at policy level by the 2026-12-16 amendment** — do not treat the superseded historical retention-clock-boundary wording as open policy. Answers to the remaining asks unblock Deliverable 4 finalization and Stage B design.

**Questions Answered by the Essay (2026-11-25 cross-check; D7 item superseded 2026-12-16):**
1. ~~D7 timing anchors (essay cross-check)~~ **Superseded by the 2026-12-16 D7 amendment:** both ordinary clocks start at valid deletion authorization (trusted server UTC `authorizedAt`); max 14 elapsed days preliminary screening and max 30 elapsed days qualified evidence inclusive; the earlier completion-anchor wording is superseded historical context only. Unqualified holds expire; ordinary deletion continues in parallel; there is no account-wide hold. Quarantine remains blocked/DO NOT IMPLEMENT.
2. ~~Backup principle~~ → approved in three parts (active systems clean; backups isolated until documented expiration; deletions reapplied before restore re-enters normal use). Only **exact durations** remain open (Appendix C).
3. Design constraint on "Deleted member": **no reconstructible per-member voting history** — a single shared sentinel identifier across a member's votes is forbidden.

**Follow-up Issue Candidates (file after Stage A review; NOT part of #576):**

*Routed (2026-12-01; status refreshed 2026-12-16):* the audit's security/privacy findings are tracked by the reviewer under **#851–#855** — do not re-file: #851 getRoster email exposure (closed — `getRoster` removed by `cc0e2b66`), #852 public read receipts (closed — public post-chat filtering by #876; stored receipts remain deletion-inventory data), #853 presence/Invisible (closed with a new lastSeen defect found), #854 recipient emails in logs (closed — fixed by #858), #855 bookmark visibility (closed — founder-approved private).

1. ~~Enforce `accountStatus` in GraphQL context hydration~~ **resolved for `disabled` on [main] by #835** (immediate on new HTTP requests; subscription establishment plus periodic checks normally ≤60 s, qualified by lookup failure until JWT expiry and by in-flight work; `disableUser`/`enableUser` exist, moderator-gated)
2. ~~Add an admin mutation to set `accountStatus`~~ **resolved by #835** (`disableUser`/`enableUser`)
3. D8 audit/verification ledger infrastructure — partially unblocked: `StaffAction` (#835) is an append-only staff audit precedent, but a per-deletion verification ledger still does not exist
4. ~~Social-graph cleanup depends on the #582 frontend buddy-mutation contract fix~~ **resolved on current `main`** (frontend no longer sends Roster-shaped writes)
5. Roster legacy-collection outcome and script-only migration plan (frontend weaned; `getRoster` removed by #851; O4 now concerns retained legacy rows) and DirectMessage schema removal
6. Per Critical Gaps 1–6: deletion workflow (D2), "Deleted member" disassociation (D3–D5), read-only enforcement (D4–D5), social-graph cleanup (D6), amended D7 evidence workflow (14/30 elapsed days from valid deletion authorization; no account-wide hold) plus separate legal/engineering gates for blocked quarantine, username reservation and freshly verified email reuse as a new, non-inheriting internal identity **implementation** (D9 — policy already established)

**Critical Gaps Identified:**
1. No account deletion workflow (D2)
2. No "Deleted member" disassociation (D3, D4, D5)
3. No read-only enforcement (D4, D5)
4. No social graph cleanup (D6)
5. No moderation evidence workflow (D7)
6. No username reservation or enforced new-identity boundary for freshly verified email reuse (D9)
