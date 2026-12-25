# Issue #576: Account Deletion Audit — Master Roadmap

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Branch:** `issue-576-account-deletion-audit`  
**Last Updated:** 2026-12-24

**Status:** In Progress — Stage A drafts under review; D7 policy wording reconciled to the 2026-12-16 amendment

---

## 📖 Overview

This roadmap guides the complete implementation of a privacy-respecting account deletion system for Quote.Vote, ensuring compliance with:

- **Founder-approved policy** (D1–D9)
- **GDPR requirements** (where applicable)
- **Privacy Notice accuracy** (don't promise what the house cannot deliver)
- **Essay principles** from *What the Room Remembers* (policy context; the canonical technical policy and open decisions are maintained in #576, not in a versioned `.docx` draft in this branch)

The roadmap is divided into **4 stages**, each with detailed checklists and exit gates.

**Scope discipline (PO, 2026-11-24):** #576 stays documentation, architectural audit, and verification plan only. Implementation issues are created separately after Stage A review. The final deliverable of this issue is the reviewed document set + founder decision record + filed follow-up issues + documented exit gate — no production mutation, no deployed feature.

---

## 🧭 PO Review Direction (2026-11-24)

The PO approved the Stage A direction with refinements. These directives govern the remaining work:

1. **Inventory corrections** — verified count is **24 of 27** user-referencing models (executive summary previously said 22). Every claim must be labeled: ✅ verified runtime behavior (file:line), 📋 schema-based assumption, or ⚠️ legacy/dead model.
2. **Out-of-policy items removed** — quotation-notification and dedicated removal-request workflows were intentionally excluded from the approved policy; they are removed from the missing-features lists.
3. **Retention analyses required** — TermsAcceptance and VoteLog: document what is retained, why it exists, and its actual legal or financial purpose. Retention decisions follow the analysis and legal review.
4. **Verified investigations** — backup schedules (not answerable from the repo; infra question), legacy DirectMessage and Roster usage, and UserReputation — especially `conductScore`, given concerns about persistent reputation tracking.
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

**Status:** ✅ Deliverable 1 accepted (#817 closed 2026-12-01) | ⏳ Deliverables 2–4 and 6 drafts under review (#818/#819/#820/#822 not accepted or implemented) | ⏳ Deliverable 5 (#821) remains with its assignee and is not complete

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

**Status:** ⏳ Not Started (blocked by Stage A)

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

**Status:** ⏳ Not Started (blocked by Stage C)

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

### D7 — Moderation Evidence (2026-12-16 amendment)
- Preliminary incident-specific screening: max **14 elapsed days (14 × 24h)** from valid deletion authorization; trusted server UTC `authorizedAt`
- Qualified incident evidence: max **30 elapsed days (30 × 24h)** from the same valid authorization, inclusive of screening; earlier when purpose ends; longer only under a separate documented lawful exception
- Clocks never reset from retries, delayed completion, partial failures, late reports, moderator reopening, or backup restore
- Ordinary account deletion continues in parallel; no account-wide hold; evidence isolation (incident-specific only) and reviewer qualification/audit
- Author-deleted public-text quarantine: **conditionally approved direction only, DO NOT IMPLEMENT** — blocked pending legal, engineering, disclosure and separate production approval; if ever approved, item-level max **30 elapsed days** from trusted content-deletion event (never later account deletion), earliest applicable ordinary expiry on overlap

### D8 — Fulfillment
- Verified completion of every operation
- Post-completion receipt explaining what remains and why
- No blanket claim of universal instantaneous erasure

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

- [#566 / PR #569: Privacy Notice](https://github.com/QuoteVote/quotevote-next/issues/566)
- [#565 / #573: Terms of Service](https://github.com/QuoteVote/quotevote-next/issues/565)
- [#508 / #169: Social-model migration](https://github.com/QuoteVote/quotevote-next/issues/508)
- [#582: Frontend buddy-mutation contract (legacy Roster arguments)](https://github.com/QuoteVote/quotevote-next/issues/582)
- [#85: End-to-End Feature Testing](https://github.com/QuoteVote/quotevote-next/issues/85)
- [#182: Deploy to Staging and Run Smoke Tests](https://github.com/QuoteVote/quotevote-next/issues/182)
- [#183: Deploy to Production and Monitor Performance](https://github.com/QuoteVote/quotevote-next/issues/183)

---

## 📋 Current Progress

### Stage A: Documentation and Audit

The parent issue was split into tracked sub-issues (#817–#822, November 2026). Status per sub-issue:

- [x] **#817** — Audit Account Data Inventory and Existing Deletion Behavior ✅ **Closed as completed (2026-12-01, reviewer-accepted after the main-baseline revalidation)** — `01-data-inventory.md` (25 user-referencing models of 28; 20 runtime-active, 5 legacy; per-model owner/provenance/visibility/retention fields). Security/privacy findings from the audit are tracked by the owner under **#851–#855** (getRoster email, read receipts, presence/Invisible, log redaction — #854 already fixed via #858 — and bookmark visibility, founder-approved private in #855)
- [ ] **#818** — Assess Account Deletion Authorization and Security → `02-authorization-security-assessment.md` draft **under review**; D7 2026-12-16 amendment coverage added 2026-12-23; not accepted or implemented; `[branch]` prerequisites remain separate from `upstream/main` baseline
- [ ] **#819** — Document the Account Deletion Operator Runbook → `03-deletion-state-machine.md` draft **revised 2026-12-23 for the amended D7** (14/30 elapsed days from valid deletion authorization; quarantine blocked); under review; not accepted or implemented
- [ ] **#820** — Assess Data Retention and Privacy Compliance → `04-data-retention-privacy-compliance.md` **newly drafted 2026-12-23**, under review; not accepted or implemented. Open legal/founder decisions remain (O1/O2/O7 and others), and the quarantine is blocked/not implemented
- [ ] **#821** — Develop Synthetic Account Deletion Verification and QA → remains with its assignee; not complete
- [ ] **#822** — Assess Privacy Notice Readiness for Account Deletion → `05-privacy-notice-readiness.md` **newly drafted 2026-12-24**, under review; not accepted or implemented; no publication or legal-copy change authorized. It records that current #569/#970 heads postdate the historical #822 defect description and flags remaining P0 copy/process gates

**Process rule (added 2026-12-04, from the #817 review):** every deliverable branch merges current `main` **before** verification — findings must describe the tree the review will check against, not the tree the branch started from.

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

| Document | Purpose | Status |
|----------|---------|--------|
| [00-executive-summary.md](00-executive-summary.md) | PO-facing summary | ✅ Draft — D7 amendment reconciliation applied 2026-12-24; under review |
| [01-data-inventory.md](01-data-inventory.md) | Technical deep-dive | ✅ **Accepted — #817 closed as completed (2026-12-01)** after the main-baseline revalidation; D7 policy wording reconciled 2026-12-24 |
| [02-authorization-security-assessment.md](02-authorization-security-assessment.md) | Deliverable 2 — D2 security assessment | ⏳ Draft under review — D7 amendment coverage added 2026-12-23; #818 not accepted or implemented |
| [03-deletion-state-machine.md](03-deletion-state-machine.md) | Deliverable 3 — deletion state machine/runbook | ⏳ Draft under review — revised 2026-12-23 for amended D7; #819 not accepted or implemented |
| [04-data-retention-privacy-compliance.md](04-data-retention-privacy-compliance.md) | Deliverable 4 — retention and GDPR analysis | ⏳ Newly drafted 2026-12-23 — under review; #820 not accepted or implemented; quarantine blocked |
| [05-privacy-notice-readiness.md](05-privacy-notice-readiness.md) | Deliverable 6 — Privacy Notice readiness assessment | ⏳ Newly drafted 2026-12-24 — under review; #822 not accepted or implemented; no legal-copy publication authorized |
| [founder-decision-requests.md](founder-decision-requests.md) | Consolidated O1–O7 decision packet for founder/legal/infra | ⏳ Updated 2026-12-24 — O6 policy anchor resolved by 2026-12-16 amendment; other asks open |
| [stage-a-roadmap.md](stage-a-roadmap.md) | Stage A checklist | ⏳ Tracking — Deliverables 2–4 and 6 drafts under review; 5 remains with assignee |
| [stage-b-roadmap.md](stage-b-roadmap.md) | Stage B checklist | ⏳ Not started — D7 criteria aligned to amendment; quarantine blocked |
| [stage-c-roadmap.md](stage-c-roadmap.md) | Stage C checklist | ⏳ Not started — D7 test criteria aligned to amendment; quarantine blocked |
| [stage-d-roadmap.md](stage-d-roadmap.md) | Stage D checklist | ⏳ Not started — D7 operations criteria aligned to amendment; quarantine blocked |
| [README.md](README.md) | This document | ✅ Working roadmap — statuses reconciled 2026-12-24 |

**Branch layout (split on 2026-12-24):** This umbrella branch carries only the shared/umbrella docs above. Deliverables 1–4 and 6 live on their own per-issue branches based on `upstream/main`, so reviewers should check out the corresponding branch (or stack them) to read/edit the full document:

| Deliverable | File | Issue branch |
|---|---|---|
| 1 | `01-data-inventory.md` | `issue-817-account-data-inventory` |
| 2 | `02-authorization-security-assessment.md` | `issue-818-docs-only` |
| 3 | `03-deletion-state-machine.md` | `issue-819-operator-runbook` |
| 4 | `04-data-retention-privacy-compliance.md` | `issue-820-retention-gdpr` |
| 6 | `05-privacy-notice-readiness.md` | `issue-822-privacy-notice-readiness` |

Deliverable 5 (#821) remains with assignee `sandy4242` (PR #972) and is not included here. No PR is opened for any branch yet.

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

1. ~~Apply PO-review corrections to Deliverable 1~~ **Complete (2026-11-24)**; **#817 accepted/closed 2026-12-01**
2. **Deliverable 2** — `02-authorization-security-assessment.md` draft under review; D7 amendment coverage added 2026-12-23; #818 not accepted or implemented
3. **Deliverable 3** — `03-deletion-state-machine.md` draft revised 2026-12-23 for amended D7; under review; #819 not accepted or implemented
4. **Deliverable 4** — `04-data-retention-privacy-compliance.md` newly drafted 2026-12-23; under review; #820 not accepted or implemented
5. **Founder decisions** on refined open questions — consolidated in [founder-decision-requests.md](founder-decision-requests.md) (O1–O7; updated 2026-12-24): TermsAcceptance/VoteLog retention (after legal review), backup durations (infra; principle already approved by the essay), UserReputation/`conductScore` decision, Roster prerequisite, user-record tombstone design. **O6 D7 policy anchor resolved by the 2026-12-16 amendment** (14/30 elapsed days from valid deletion authorization; no account-wide hold; quarantine conditionally approved only and blocked/DO NOT IMPLEMENT)
6. **Deliverable 6** — `05-privacy-notice-readiness.md` newly drafted 2026-12-24; under review; #822 not accepted or implemented. **Deliverable 5 (#821)** remains with its assignee and is not complete
7. **Compile follow-up implementation issues** for separate filing after Stage A review; quarantine is not an implementation candidate while blocked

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
