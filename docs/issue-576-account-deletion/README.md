# Issue #576: Account Deletion Audit — Master Roadmap

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Branch:** `issue-576-account-deletion-audit` (PR #983 — merge last)  
**Baseline reconciled against:** `upstream/main` `620de10a` (2026-12-29)  
**Last Updated:** 2026-12-30

**Status:** In Progress — Stage A deliverables are open PRs under review; D7 wording reconciled to the 2026-12-16 amendment and the 2026-12-25 launch scope update; current state reconciled against `main` (2026-12-29)

---

## 📖 Overview

This roadmap guides the complete implementation of a privacy-respecting account deletion system for Quote.Vote, ensuring compliance with:

- **Founder-approved policy** (D1–D9)
- **GDPR requirements** (where applicable)
- **Privacy Notice accuracy** (don't promise what the house cannot deliver)
- **Essay principles** from *What the Room Remembers* (policy context; the canonical technical policy and open decisions are maintained in #576, not in a versioned `.docx` draft in this branch)

The roadmap is divided into **4 stages**, each with detailed checklists and exit gates. **As of the 2026-12-25 launch scope update, v2.0 does not wait for Stages B–D:** closure and eligible deletion requests are handled by the manual email process the live Privacy Notice describes, tracked in #819. Stages B–D remain the plan for the self-service flow and its verification.

**Scope discipline (PO, 2026-11-24):** #576 stays documentation, architectural audit, and verification plan only. Implementation issues are created separately after Stage A review. The final deliverable of this issue is the reviewed document set + founder decision record + filed follow-up issues + documented exit gate — no production mutation, no deployed feature.

**Launch scope update (2026-12-25, recorded at the top of #576) — controlling where it narrows the earlier text:**

- For v2.0, account closure and eligible deletion requests use the **manual email process** in #566; the published Privacy Notice (`/privacy`, live since #970 on 2026-12-24) tells members to email `admin@quote.vote` and promises a reply within 30 days. Intake, operator handling and the request log are tracked in **#819**; the self-service flow (D2) stays tracked in #576 for later delivery.
- The **14-day screening window and 30-day ordinary maximum** apply, in future incident-evidence design, **only to credible reports of serious misconduct or safety issues**: retain only the specific reported item and necessary context, restrict access, and remove the evidence when review ends, subject to any applicable legal requirement. These limits are **design criteria until they are enforceable and verified**.
- Any separate **quarantine for member-deleted content is out of release and current implementation scope.** The earlier conditional proposal is historical context; it does not authorize implementation or changes to live retention.

---

## 🧭 PO Review Direction (2026-11-24)

The PO approved the Stage A direction with refinements. These directives govern the remaining work:

1. **Inventory corrections** — the 2026-11-24 verified count was **24 of 27** user-referencing models (the executive summary previously said 22). Every claim must be labeled: ✅ verified runtime behavior (file:line), 📋 schema-based assumption, or ⚠️ legacy/dead model. *(Historical directive. The count was revised at the #817 revalidation on 2026-12-01 and again on `main` `620de10a`; the current figure is **26 of 29** — see "Model count" under Current Progress.)*
2. **Out-of-policy items removed** — quotation-notification and dedicated removal-request workflows were intentionally excluded from the approved policy; they are removed from the missing-features lists. *(Historical directive. The 2026-12-25 launch scope update makes the manual email request process the v2.0 workflow, tracked in #819.)*
3. **Retention analyses required** — TermsAcceptance and VoteLog: document what is retained, why it exists, and its actual legal or financial purpose. Retention decisions follow the analysis and legal review.
4. **Verified investigations** — backup schedules (not answerable from the repo; infra question), legacy DirectMessage and Roster usage, and UserReputation — especially `conductScore`, given concerns about persistent reputation tracking. *(Historical directive. 2026-12-30: the backup tooling is now in the repo — deployed schedule and storage remain infra questions, O7; `getRoster` is removed and the frontend is on the Buddy/UserBlock APIs, so Roster is down to its legacy rows, O4.)*
5. **Continue with Deliverables 2 and 3** — with explicit design for partial-deletion failure handling and the timing of moderation-retention windows.

---

## 🗺️ Roadmap Structure

### 📄 [Stage A: Documentation and Audit](stage-a-roadmap.md)

**Purpose:** Inspect, document, and design — without production mutation

**Deliverables:**
1. Evidence-linked data inventory
2. Authorization/security assessment
3. Conditional deletion state machine/runbook
4. Retention and GDPR analysis
5. Synthetic-data fixtures and QA plan
6. Privacy Notice readiness assessment

**Exit Gate:** All deliverables reviewed (does not authorize production deletion)

**Status:** ⏳ Deliverable 1 **In Progress** (#984 open, draft — #817 closed as completed 2026-12-02, but the reconciled inventory is not merged) | ⏳ Deliverables 2–4 and 6 **In Progress** (#985/#987/#988/#989 open, draft — #818/#819/#820/#822 not accepted or implemented) | ⏳ Deliverable 5 (#821) **In Progress** — PR #972 open, approved, not merged

---

### 📄 [Stage B: Implementation](stage-b-roadmap.md)

**Purpose:** Build the actual account deletion feature

**Phases:**
1. Database schema changes
2. Backend core infrastructure (email, sessions, audit logging, moderation)
3. Backend account deletion workflow
4. Backend per-domain deletion operations (D3–D9)
5. Backend read-only enforcement
6. Frontend implementation
7. Infrastructure and operations

**Exit Gate:** Feature implemented, synthetic tests passing, ready for staging deployment

**Status:** ⏳ Not Started (blocked by Stage A; v2.0 ships the manual email process instead — 2026-12-25 launch scope update)

---

### 📄 [Stage C: Testing and Validation](stage-c-roadmap.md)

**Purpose:** Verify implementation against D1–D9 policy requirements

**Phases:**
1. Unit testing
2. Integration testing
3. End-to-end testing (synthetic accounts)
4. Security testing
5. Privacy testing
6. Backup and restoration testing
7. Performance testing

**Exit Gate:** All tests passing, security/privacy validated, ready for production deployment

**Status:** ⏳ Not Started (blocked by Stage B)

---

### 📄 [Stage D: Production Deployment](stage-d-roadmap.md)

**Purpose:** Deploy account deletion feature to production safely

**Phases:**
1. Pre-deployment preparation
2. Staging deployment
3. Production deployment
4. Post-deployment monitoring
5. Ongoing operations
6. Issue closure

**Exit Gate:** Feature live in production, monitoring active, operations team trained, issue #576 closed

**Status:** ⏳ Not Started (blocked by Stage C; v2.0 runs the manual email process already — 2026-12-25 launch scope update, tracked in #819)

---

## 🎯 Key Policy Requirements

### D1 — Account Lifecycle
- Member-facing states: **active** or **permanently deleted**
- No hibernation, pause, or reactivation
- Deletion is irreversible

### D2 — Deletion Authorization
- Fresh authentication required
- Consequence disclosure and explicit confirmation
- Single-use email verification link (30-min TTL)
- Session revocation on valid link
- Post-completion receipt email

### D3 — Public Contributions
- Surviving posts/comments/quotes show "Deleted member"
- Unwithdrawn votes remain in aggregate totals
- Voter-to-account link severed

### D4 — Post/Chat
- Deleted post leaves stable permalink placeholder
- Post-chat becomes read-only
- Independent quote-and-responses survive source deletion
- Chat message tombstone: "Message deleted by its author"

### D5 — Direct Messages
- No DM deletion, unsend, or hide
- Recipient retains DM history after sender deletion
- DM room becomes read-only

### D6 — Social Graph
- Remove all Buddy/Follow/Block relationships
- Cancel pending requests
- Shared DM rooms survive independently

### D7 — Moderation Evidence (2026-12-16 amendment, narrowed by the 2026-12-25 launch scope update)
- **Scope (2026-12-25):** for future incident-evidence design, the limits below apply **only to credible reports of serious misconduct or safety issues**, not to every unresolved report. They are **design criteria until they are enforceable and verified** — not current behavior.
- Preliminary incident-specific screening: max **14 elapsed days (14 × 24h)** from valid deletion authorization; trusted server UTC `authorizedAt`
- Qualified incident evidence: max **30 elapsed days (30 × 24h)** from the same valid authorization, inclusive of screening; earlier when purpose ends; longer only under a separate documented lawful exception
- Retain only the **specific reported item and necessary context**, restrict access, and **remove the evidence when review ends**, subject to any applicable legal requirement; reviewer qualification/audit
- Clocks never reset from retries, delayed completion, partial failures, late reports, moderator reopening, or backup restore
- Ordinary account deletion continues in parallel; no account-wide hold
- Author-deleted public-text quarantine: **out of release and current implementation scope (2026-12-25)**. The earlier conditional proposal (blocked, DO NOT IMPLEMENT) is **historical context only**; it does not authorize implementation or changes to live retention

### D8 — Fulfillment
- Verified completion of every operation
- Post-completion receipt explaining what remains and why
- No blanket claim of universal instantaneous erasure
- *Current state:* `StaffAction` is an append-only staff audit log and the moderator `disableUser`/`enableUser` write path shipped in #835, but no per-deletion verification ledger and no completion receipt exist on `main`

### D9 — Identifier Reuse
- Old usernames reserved (cannot be reused)
- Email can register new account (new ID, no inherited data)
- Old profile URLs resolve to "Deleted member"

---

## 📚 Key Essay Principles

1. **Privacy Notice is a promise document** — don't promise what the house cannot deliver
2. **Deletion is irreversible** — no hibernation or reactivation
3. **"Deleted member" is disassociation** — not a guarantee of anonymization
4. **Conversational stewardship** — does not establish joint copyright
5. **Distinguish live-system completion** — from backup/processor expiration
6. **Founder policy vs. GDPR compliance** — separate analyses
7. **No blanket claims** — of anonymization or GDPR compliance
8. **Only verified outcomes** — appear in public copy

---

## 🔗 Related Issues

- [#566: Privacy Notice](https://github.com/QuoteVote/quotevote-next/issues/566) — closed as done: published at `/privacy` with 2.0 on 2026-12-25 by PR #970 (merged 2026-12-24, `3a65562b`; effective date December 25, 2026, January 30, 2027 for existing accounts per #1000)
- [#565: Terms of Service](https://github.com/QuoteVote/quotevote-next/issues/565) — closed: published at `/terms` by PR #970; versioned acceptance tracked in #573
- [#819: Manual intake, operator handling and request log](https://github.com/QuoteVote/quotevote-next/issues/819) — open; the v2.0 path for closure and eligible deletion requests (2026-12-25 launch scope update)
- [#977: One-time policy notice email](https://github.com/QuoteVote/quotevote-next/pull/977) — merged 2026-12-24; added `PolicyNoticeSend`
- [#978: Closed-account sign-in reply](https://github.com/QuoteVote/quotevote-next/pull/978) — merged 2026-12-24; `disabled` is now also the closed state for deletion requests
- [#508: Social-model migration](https://github.com/QuoteVote/quotevote-next/issues/508) — closed; PR #582 merged 2026-11-09 (frontend uses the Buddy and UserBlock APIs); #900 removed `getRoster` (#851 closed)
- [#959: Reputation/invitation erasure utility](https://github.com/QuoteVote/quotevote-next/pull/959) — merged 2026-12-21 (from #944): the one operator-only per-account erasure tool on `main`
- [#85: End-to-End Feature Testing](https://github.com/QuoteVote/quotevote-next/issues/85)
- [#182: Deploy to Staging and Run Smoke Tests](https://github.com/QuoteVote/quotevote-next/issues/182)
- [#183: Deploy to Production and Monitor Performance](https://github.com/QuoteVote/quotevote-next/issues/183)

---

## 📋 Current Progress

### Stage A: Documentation and Audit

The parent issue was split into tracked sub-issues (#817–#822, November 2026). Status per sub-issue as of 2026-12-30:

| Sub-issue | Deliverable | PR | Status | What "done" would mean |
|---|---|---|---|---|
| **#817** — Audit Account Data Inventory and Existing Deletion Behavior | 1 — `01-data-inventory.md` | #984 (open, draft) | **In Progress** | #817 was closed as completed on 2026-12-02 after acceptance of the first inventory. The reconciled file is still an open draft whose own header reads "In Progress"; it carries review changes requested on 2026-12-25 and has not been re-accepted or merged |
| **#818** — Assess Account Deletion Authorization and Security | 2 — `02-authorization-security-assessment.md` | #985 (open, draft) · #986 (open, draft, code) | **In Progress** | Assessment not accepted or merged; `[branch]` prerequisites live in #986 and remain separate from `upstream/main` |
| **#819** — Document the Account Deletion Operator Runbook | 3 — `03-deletion-state-machine.md` | #987 (open, draft) | **In Progress** | Runbook not accepted or merged. It also owes the launch-day manual intake and response checklist from #819, which is the v2.0 workflow under the 2026-12-25 scope update |
| **#820** — Assess Data Retention and Privacy Compliance | 4 — `04-data-retention-privacy-compliance.md` | #988 (open, draft) | **In Progress** | Analysis not accepted or merged; legal/founder decisions remain open (O1/O2/O7 and others) |
| **#821** — Develop Synthetic Account Deletion Verification and QA | 5 — `docs/backend/account-deletion-qa.md` + baseline tests | #972 (open) | **In Progress** | Assignee `sandy4242`. The PR was approved on 2026-12-25 and CI is green, but it is **not merged** and #821 is open |
| **#822** — Assess Privacy Notice Readiness for Account Deletion | 6 — `05-privacy-notice-readiness.md` | #989 (open, draft) | **In Progress** | Assessment not accepted or merged. It is being reframed from publication gates to corrections of the **live** notice (#970 published the Privacy Notice and Terms on 2026-12-24) |

**Model count (reconciled 2026-12-30 against `main` `620de10a`):** the Prisma schema has **29 models** and **26** of them reference users (`PolicyNoticeSend` / `policy_notice_sends` was added by #977). Of the 26, **21 are runtime-active or operator-written and 5 are legacy** with no runtime write path (VoteLog, DirectMessage, Roster, UserReputation, Collection). `Content`, `Creator` and `Domain` have no user reference. The "24 of 27" (2026-11-24) and "25 of 28" (2026-12-01) figures in older text are superseded; `01-data-inventory.md` still carries 25 of 28 until #984 merges.

**Current state on `main` (verified 2026-12-30, `620de10a`):**
- **Legal copy is live:** `/privacy` and `/terms` are published (#970, `3a65562b`, 2026-12-24; #566 closed as done). The notice tells members to email `admin@quote.vote` for closure or deletion and promises a reply within 30 days (`quotevote-frontend/src/app/privacy/page.tsx:573-582`, `:585-591`).
- **Manual closure is the v2.0 workflow:** staff close an account with `disableUser`, which sets `accountStatus: 'disabled'` and writes a `user_disabled` `StaffAction` (`userResolver.ts:1288-1323`); since #978 the sign-in reply "This account is closed…" appears only after the password matches (`authentication.ts:272-286`). Nothing on `main` removes profile fields, posts, votes, social edges or other content for a closed account except the #959 reputation/invitation erasure utility.
- **Deletion of content is not author-only:** `deletePost` lets admins, and moderators on a post someone else reported whose author is not staff, remove a post and logs a `content_removed` `StaffAction` (`postsResolver.ts:56-70,594-617`); `deleteComment`, `deleteQuote` and `deleteVote` allow admins (`commentResolver.ts:182`, `quoteResolver.ts:157`, `voteResolver.ts:496`). `deleteMessage` remains author-only (`chatResolver.ts:441`).
- **Backups are in the repo:** #870 shipped `scripts/db-backup.ts`, `scripts/db-restore.ts`, `scripts/backup-job.sh`, `Dockerfile.backup` and `app/data/utils/databaseBackup.ts`; encrypted archives are pruned after `BACKUP_KEEP_DAYS` (14 by default, `databaseBackup.ts:58-72`). The deployed schedule, effective keep period, archive storage location and restore tests are ops facts the repo cannot answer (O7).
- **Security/privacy findings from the audit — #851 to #855 are all closed:** #851 `getRoster` email exposure (`getRoster` removed by #900), #852 public post-chat read receipts (#876 made them private, #943 stopped recording them; older `readBy` rows stay until `pnpm chat:clear-public-reads` is run), #853 presence/Invisible (#871, commit `046ceafe`, hides an Invisible member's activity times from others), #854 recipient addresses in logs (#858), #855 bookmark visibility (#872, viewer-only). Open issues: **#616** (moderator and invite-approver roles; the `StaffAction` audit log) and **#944** (wire reputation/invitation erasure into account deletion; the utility itself shipped in #959).

**Process rule (added 2026-12-04, from the #817 review):** every deliverable branch merges current `main` **before** verification — findings must describe the tree the review will check against, not the tree the branch started from. *(2026-12-30: none of the seven PRs #983–#989 carries current `main`; #983 is based on `620de10a` (2026-12-29) and was verified against it, but the deliverable PRs still pin older baselines — 2026-12-01 for #984, `0ae2d2df` for #985, `f2264343` for #987–#989 — and owe a rebase. The accounts in this section were checked against `620de10a` in this worktree; they are source statements, not proof of what is deployed.)*

### Stage B: Implementation
- [ ] Phase 1: Database Schema Changes
- [ ] Phase 2: Backend Core Infrastructure
- [ ] Phase 3: Backend Account Deletion Workflow
- [ ] Phase 4: Backend Per-Domain Deletion Operations
- [ ] Phase 5: Backend Read-Only Enforcement
- [ ] Phase 6: Frontend Implementation
- [ ] Phase 7: Infrastructure and Operations

### Stage C: Testing and Validation
- [ ] Phase 1: Unit Testing
- [ ] Phase 2: Integration Testing
- [ ] Phase 3: End-to-End Testing
- [ ] Phase 4: Security Testing
- [ ] Phase 5: Privacy Testing
- [ ] Phase 6: Backup and Restoration Testing
- [ ] Phase 7: Performance Testing

### Stage D: Production Deployment
- [ ] Phase 1: Pre-Deployment Preparation
- [ ] Phase 2: Staging Deployment
- [ ] Phase 3: Production Deployment
- [ ] Phase 4: Post-Deployment Monitoring
- [ ] Phase 5: Ongoing Operations
- [ ] Phase 6: Issue Closure

---

## 📁 Document Index

| Document | Purpose | PR | Status |
|----------|---------|-----|--------|
| [00-executive-summary.md](00-executive-summary.md) | PO-facing summary | #983 (this PR) | ⏳ Draft — reconciled 2026-12-30 to the 2026-12-25 launch scope update and `main` `620de10a`; under review |
| `01-data-inventory.md` — [read in PR #984](https://github.com/QuoteVote/quotevote-next/pull/984) ([path after merge](01-data-inventory.md)) | Deliverable 1 — technical deep-dive | #984 (open, draft) | ⏳ **In Progress** — reconciled inventory, not merged; #817 closed 2026-12-02 against the earlier text |
| `02-authorization-security-assessment.md` — [read in PR #985](https://github.com/QuoteVote/quotevote-next/pull/985) ([path after merge](02-authorization-security-assessment.md)) | Deliverable 2 — D2 security assessment | #985 (open, draft) | ⏳ **In Progress** — under review; #818 not accepted or implemented |
| `03-deletion-state-machine.md` — [read in PR #987](https://github.com/QuoteVote/quotevote-next/pull/987) ([path after merge](03-deletion-state-machine.md)) | Deliverable 3 — deletion state machine/runbook | #987 (open, draft) | ⏳ **In Progress** — under review; #819 not accepted or implemented |
| `04-data-retention-privacy-compliance.md` — [read in PR #988](https://github.com/QuoteVote/quotevote-next/pull/988) ([path after merge](04-data-retention-privacy-compliance.md)) | Deliverable 4 — retention and GDPR analysis | #988 (open, draft) | ⏳ **In Progress** — under review; #820 not accepted or implemented; quarantine out of scope |
| `05-privacy-notice-readiness.md` — [read in PR #989](https://github.com/QuoteVote/quotevote-next/pull/989) ([path after merge](05-privacy-notice-readiness.md)) | Deliverable 6 — Privacy Notice readiness assessment | #989 (open, draft) | ⏳ **In Progress** — under review; #822 not accepted or implemented; assessed against the live notice |
| `docs/backend/account-deletion-qa.md` — [read in PR #972](https://github.com/QuoteVote/quotevote-next/pull/972) | Deliverable 5 — synthetic fixtures and QA plan (#821) | #972 (open, approved) | ⏳ **In Progress** — approved 2026-12-25, not merged; lives outside this folder |
| [founder-decision-requests.md](founder-decision-requests.md) | Consolidated O1–O7 decision packet for founder/legal/infra | #983 (this PR) | ⏳ Updated 2026-12-30 — O6 policy anchor resolved by the 2026-12-16 amendment and narrowed by the 2026-12-25 launch scope update; O1–O5 and O7 open |
| [stage-a-roadmap.md](stage-a-roadmap.md) | Stage A checklist | #983 (this PR) | ⏳ Tracking — Deliverables 1–4 and 6 in open PRs; 5 approved but unmerged |
| [stage-b-roadmap.md](stage-b-roadmap.md) | Stage B checklist | #983 (this PR) | ⏳ Not started — D7 criteria aligned to the 2026-12-25 launch scope update; quarantine out of scope |
| [stage-c-roadmap.md](stage-c-roadmap.md) | Stage C checklist | #983 (this PR) | ⏳ Not started — D7 test criteria aligned to the 2026-12-25 launch scope update; quarantine out of scope |
| [stage-d-roadmap.md](stage-d-roadmap.md) | Stage D checklist | #983 (this PR) | ⏳ Not started — D7 operations criteria aligned to the 2026-12-25 launch scope update; quarantine out of scope |
| [README.md](README.md) | This document | #983 (this PR) | ✅ Working roadmap — statuses, counts and scope reconciled 2026-12-30 |

**Merge order:** #983 **merges last**. The folder paths for `01`–`05` resolve on `main` only once #984, #985, #987, #988 and #989 have merged. Until then the primary links above point at each PR, and the "path after merge" links are the targets inside the repository (the same rule applies to the paths listed in `00-executive-summary.md`).

**Branch layout (split on 2026-12-24; verified 2026-12-30 by listing `docs/issue-576-account-deletion/` on each branch):** this umbrella branch carries only the shared/umbrella docs in the table above. Deliverables 1–4 and 6 live one file each on their own per-issue branch of the fork, based on `upstream/main`, so reviewers should read each document through its PR (or check out the corresponding branch):

| Deliverable | File | Issue branch | Pull request |
|---|---|---|---|
| 1 | `01-data-inventory.md` | `issue-817-account-data-inventory` | #984 (open, draft) |
| 2 | `02-authorization-security-assessment.md` | `issue-818-docs-only` | #985 (open, draft) |
| — | *(no file in this folder)* | `issue-818-authorization-security` | #986 (open, draft) — account-status hardening code and tests for #818 |
| 3 | `03-deletion-state-machine.md` | `issue-819-operator-runbook` | #987 (open, draft) |
| 4 | `04-data-retention-privacy-compliance.md` | `issue-820-retention-gdpr` | #988 (open, draft) |
| 5 | `docs/backend/account-deletion-qa.md` + baseline tests | `issue#821` | #972 (open, approved) |
| 6 | `05-privacy-notice-readiness.md` | `issue-822-privacy-notice-readiness` | #989 (open, draft) |
| Umbrella | the seven files in this folder | `issue-576-account-deletion-audit` | #983 (open, draft) — merges last |

(`issue-818-docs-only` is the branch the repository's own checkout used before this reconciliation; it carries the same Deliverable 2 file as #985.)

Deliverable 5 (#821, assignee `sandy4242`) is not carried in this folder. All seven PRs of this set (#983–#989) are open; #983–#989 carry a `CHANGES_REQUESTED` review from 2026-12-25 and are being updated. #972 is approved and waiting to merge. Nothing here is merged or implemented on the strength of this README.

---

## 🎓 How to Use This Roadmap in Obsidian

1. **Open this README** as your navigation hub
2. **Click through** to individual stage roadmaps using the links
3. **Check off items** as you complete them using `- [x]` syntax
4. **Track progress** using the "Current Progress" section above
5. **Add notes** in the 📝 Notes section of each stage
6. **Link to related issues** using Obsidian's wiki-style links: `[[issue-576]]`
7. **Tag items** with Obsidian tags: `#gdpr`, `#security`, `#privacy`, `#d1`, `#d2`, etc.

### Obsidian Tips

- Use **Graph View** to visualize relationships between stages
- Use **Tags** to filter checklists (e.g., `#blocked`, `#ready`, `#complete`)
- Use **Templates** for recurring tasks (e.g., monitoring reviews)
- Use **Daily Notes** to track progress and blockers
- Use **Backlinks** to see which documents reference each stage

---

## 🚀 Next Steps

1. ~~Apply PO-review corrections to Deliverable 1~~ **Complete (2026-11-24)**; **#817 accepted/closed 2026-12-02 against the earlier inventory text**. The reconciled `01-data-inventory.md` (#984) is still an open draft and must be re-accepted before Deliverable 1 is called done (earlier wording of this line, 2026-12-24: "#817 accepted/closed 2026-12-01" — the close date on GitHub is 2026-12-02)
2. **Land the Stage A PRs in order** — address the 2026-12-25 reviews and merge in this order: **#986** (account-status code), **#985** and **#984**, then **#987**, **#988**, **#989**, and **#983 last**; **#972** (Deliverable 5) once merged closes #821. No deliverable is accepted or implemented until its PR is merged
3. **Deliverable 2** (#818, PR #985) — re-pin citations to current `main` and to #986; D7 wording follows the 2026-12-25 launch scope update
4. **Deliverable 3** (#819, PR #987) — add the launch-day manual intake and response checklist from #819; this is the runbook the published 30-day promise relies on today
5. **Deliverable 4** (#820, PR #988) — restate retention against the live notice and the in-repo backup job
6. **Founder decisions** on the remaining open questions — consolidated in [founder-decision-requests.md](founder-decision-requests.md) (O1–O5 and O7, each marked pending founder/infra confirmation): TermsAcceptance/VoteLog retention (O1/O2, after legal review), user-record tombstone design (O3), legacy `rosters` rows — drop or keep (O4; the UI, `getRoster` and #582 questions are already settled on `main`), UserReputation/`conductScore` (O5), and the deployed backup facts — schedule, effective keep period, archive storage location, restore tests (O7; the tooling itself shipped in #870). **O6 needs no founder answer:** the D7 policy anchor was resolved by the 2026-12-16 amendment and narrowed by the 2026-12-25 launch scope update (14/30 elapsed days only for credible reports of serious misconduct or safety issues, as design criteria until enforceable and verified; no account-wide hold; quarantine out of release and implementation scope)
7. **Deliverable 6** (#822, PR #989) — reframe from publication gates to corrections of the live notice, ranked by risk. **Deliverable 5 (#821)** is in PR #972: approved, not merged
8. **Compile follow-up implementation issues** for separate filing after Stage A review. They start from the D8 verification ledger — disabled-account refusal and the moderator `disableUser`/`enableUser` write path shipped in #835 — plus the six critical gaps; member-deleted-content quarantine is not an implementation candidate (out of release and current implementation scope)

---

## 📞 Support

**Questions?** Refer to the detailed checklists in each stage roadmap.

**Blockers?** Document in the 📝 Notes section and escalate to PO/founder.

**Decisions needed?** Add to the "Open Questions for Founder/Legal" section in Stage A roadmap.

---

## 🎉 Success Criteria

When all stages are complete, you will have:

✅ A privacy-respecting account deletion system  
✅ Verified compliance with D1–D9 policy  
✅ Verified GDPR compliance (where applicable)  
✅ Accurate Privacy Notice promises  
✅ Trained operators and documented procedures  
✅ Monitoring and alerting active  
✅ Responsible operators assigned  
✅ Member trust protected  

**You've ensured the house can deliver on its promises.**

---

**Remember:** *Privacy Notice is a promise document. Don't promise what the house cannot deliver.*
