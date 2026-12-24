# Stage A — Deliverable 3: Conditional Deletion State Machine / Runbook

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)
**Sub-issue:** [#819 Document the Account Deletion Operator Runbook](https://github.com/QuoteVote/quotevote-next/issues/819)
**Date:** 2026-11-24 (revised 2026-12-23 for #819 under the 2026-12-16 amended D7)
**Pinned source baseline:** `upstream/main` 2026-12-23 at `f2264343` (including #944, #908, #876, #877, #918, #919 and later main changes), plus explicitly labeled branch-prerequisite work pending separate implementation review
**Status:** Stage A revised design; #819 review pending (no production mutation, no self-service deployment, no quarantine implementation)

**Constraints:**
- This is a **design document**. It contains **no executable production commands**.
- Every step is marked: ✅ implemented · 🔧 manual (operator procedure) · 📐 proposed (Stage B implementation).
- Provenance is explicit:
  - **[main]** = behavior verified in this worktree at `upstream/main` `f2264343` with exact file:line evidence. It is a source-code statement, not a claim about a deployed environment or production data.
  - **[branch-prerequisite]** = isolated prerequisite hardening on the `issue-818-authorization-security` branch (verified at commit `56bed9d4`), **not present in `upstream/main` at `f2264343`**, not deployed, and subject to separate implementation review. Branch-only citations are prefixed `issue-818 branch:`. It is not Stage B authorization.
  - **[proposed]** = Stage B requirement or conditional design, not implemented behavior.
- D8 governs fulfillment: “complete” requires verification of every required active-system operation and appropriate retained-record outcome. A button click, closed session, soft-delete flag, or request-accepted event is **insufficient**.
- D1 governs lifecycle: member-facing states are **active** or **permanently deleted**; deletion is irreversible; there is no self-service recovery period.
- **D7 (2026-12-16 amendment):** the approved clocks start at **valid deletion authorization (email-link activation)**, recorded by a trusted server UTC timestamp, not at verified deletion completion. Preliminary incident screening is at most **14 elapsed days (14 × 24 hours)** from that authorization; qualified incident evidence is at most **30 elapsed days (30 × 24 hours)** from the same authorization, inclusive of screening. Retries, delayed completion, partial failures and backup restoration never reset either clock. Ordinary account deletion continues in parallel with incident-evidence isolation; there is no account-wide hold.
- **Author-deleted public-text quarantine is conditionally approved policy direction only: DO NOT IMPLEMENT.** It is blocked from implementation, retention or activation until the legal, engineering, disclosure and separate production approvals below are satisfied.
- Receipt delivery is independent of verified deletion completion: receipt failure never changes `completed`.

---

## Table of Contents

1. [Member-Visible Lifecycle (D1)](#member-visible-lifecycle-d1)
2. [State Machine](#state-machine)
3. [Runbook Steps](#runbook-steps)
4. [Access-Revocation Ordering](#access-revocation-ordering)
5. [Per-Domain Operation Ledger](#per-domain-operation-ledger)
6. [Partial-Deletion Failure Design](#partial-deletion-failure-design)
7. [Moderation-Retention Timing (D7, 2026-12-16 Amendment)](#moderation-retention-timing-d7-2026-12-16-amendment)
8. [Cancellation Semantics](#cancellation-semantics)
9. [Completion Evidence (D8)](#completion-evidence-d8)
10. [Privacy Controls](#privacy-controls)
11. [Preflight Checks](#preflight-checks)
12. [Unresolved Implementation Details](#unresolved-implementation-details)
13. [Implementation Status Summary](#implementation-status-summary)
14. [Open Decisions Feeding Stage B](#open-decisions-feeding-stage-b)

---

## Member-Visible Lifecycle (D1)

| State | Member-visible behavior |
|---|---|
| `active` | Normal account. [main] shows a **disabled** “Delete account” row in settings with “Account deletion isn't available yet” and sends nothing (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`); 📐 the working deletion entry point lives there once Stage B is approved. |
| `deletion in progress` (internal) | Account is blocked from sign-in and ordinary use while the job runs. **Not** a voluntary pause or recovery state, and never a member-selectable state. [main] has no deletion status; [branch-prerequisite] adds only the enum value (`issue-818 branch:quotevote-backend/prisma/schema/enums.prisma:3-9`), with no redemption path setting it. |
| `permanently deleted` | No sign-in. Old profile URLs resolve to “Deleted member” (D9). Username reserved. Receipt delivery is attempted afterward and may still be retrying if it failed. |

The member never manages intermediate job states; they see request accepted → email authorization (30-minute link, scanner-safe confirmation page, explicit confirmation) → done or cancelled. A receipt delivery failure does not make a verified deletion incomplete.

---

## State Machine

### Account/job track

```
requested ── fresh auth + disclosure + link issued ──▶ email_pending ── explicit non-GET atomic redemption ──▶ authorized
    │                           │                                      │
    │                           ├─ cancel/expiry ─▶ cancelled         │ immediate irreversible invocation
    └─ cancel ─▶ cancelled      │                  (no data deleted)  ▼
                                                               in_progress (ordinary ledger
                                                               + parallel D7 track)
                                                                 │       ▲
                                                                 │       │ resume
                                                                 ▼       │
                                                               failed ───┘
                                                                 │
                                                                 ▼ all ordinary ops + appropriate
                                                               retained-record outcomes + final sweep verified
                                                               completed
                                                                 │
                                                                 ▼ start independent receipt job
                                                       receipt_pending ──▶ sent
                                                              │
                                                              └─▶ delivery_failed / retry/alert
                                                                  (deletion stays completed)

Mail-preview GET: read-only confirmation page; no redemption, no token consumption, no data change.
```

| State | Entry condition | Exit conditions | Cancellable |
|---|---|---|---|
| `requested` | Actual current-password presentation + explicit disclosure confirmation (📐) | Link issued → `email_pending`; cancel | ✅ |
| `email_pending` | Current token generation stored; delivery pending or attempted (📐) | Atomic redemption → `authorized`; expiry/cancel | ✅ |
| `authorized` | Token consumed, `deletion_in_progress` committed, and immutable trusted server UTC `authorizedAt` recorded in one atomic unit (📐) | Start per-domain work immediately → `in_progress` | ❌ |
| `in_progress` | Ledger-driven ordinary deletion and parallel D7 evidence processing (📐) | All required ordinary operations and appropriate retained-record outcomes verified → `completed`; failure → `failed` | ❌ |
| `failed` | Step/verification failure after retries (📐) | Operator resume → `in_progress`; never → `active`; explicit unfinished state | ❌ |
| `completed` | Final sweep and retained-record outcomes verified (📐) | Terminal for deletion; independent receipt job starts | — |
| `cancelled` | Conditional cancellation before redemption (📐) | Terminal; token invalidated; nothing deleted | — |

**Terminology boundary:** `authorized` means **email-link authorization has been verified and `authorizedAt` recorded**. It is **not** “verified account deletion” or D8 `completed`. The D7 retention clocks start at `authorizedAt` (valid deletion authorization), while verified completion happens later only after the final sweep. An `in_progress` or `failed` job is explicitly unfinished; receipt status is separate from both.

### Parallel D7 evidence track

```
pending incident report at valid deletion authorization (authorizedAt)
        │ isolate minimum incident evidence only; ordinary account deletion continues
        ▼
evidence_screening (max 14 × 24h from authorizedAt; trusted server UTC deadline)
        │
        ├─ unqualified or unreviewed by day 14 ─▶ evidence_purge_pending ─▶ evidence_purged (verified)
        │                                              │
        │                                              └─ overdue/unverified = explicit unfinished state
        │
        └─ designated reviewer records credible safety or serious/material suspected ToS concern
             ─▶ evidence_qualified (max 30 × 24h from the SAME authorizedAt,
                                    inclusive of the 14-day screening period; earlier when purpose ends)
                    │
                    ▼ day 30 / early conclusion ─▶ evidence_purge_pending ─▶ evidence_purged (verified)

Longer retention requires a separate documented lawful exception with specifically scoped evidence,
designated approval, access controls, and its own expiration/review/termination rule.
Retries, delayed completion, partial failures, late reports, moderator reopening, and backup restores
never reset either clock; restored copies reapply completed deletion and expiry outcomes before ordinary use.
```

### Gated author-deleted public-text quarantine track — DO NOT IMPLEMENT

```
quarantine_blocked (DO NOT IMPLEMENT / approval-gated — current state)
        │  No implementation, additional retention, or activation until:
        │  formal lawful-basis/necessity assessment + qualified legal approval
        │  + verified engineering/security feasibility + founder approval of deployable architecture
        │  + updated member disclosures + separate production approval.
        │
        │  Author-deleted public text follows ordinary deletion/tombstone behavior
        │  (Post/Comment/Quote/Message soft-delete fields below); no item enters quarantine.
        ▼
quarantine_isolated (future only if all gates are satisfied; not authorized today)
        │  item-level clock starts at trusted server-recorded content-deletion event;
        │  max 30 × 24h, NEVER from subsequent account deletion; excludes whole account,
        │  credentials, profiles, social graph, voter history, and DMs.
        ├─ restricted access request ─▶ quarantine_access_review (only specific credible
        │                               serious-misconduct concern; reviewer identity, items,
        │                               purpose, access and outcome logged; broad searches prohibited)
        ├─ overlapping deletion-authorization window ─▶ apply earliest applicable ordinary expiry
        └─ day 30 / earlier legal or purpose end ─▶ quarantine_purge_pending ─▶ quarantine_purged (verified)

Late report, new account deletion, or moderator opening an investigation does not reset the item clock.
No report revives expired evidence. Automatic expiry is independent of staff action.
```

| Gated state | Meaning |
|---|---|
| `quarantine_blocked` | **Current and only authorized state.** No quarantine code, store, TTL, access path, extra retention or switch may be enabled. Author-deleted text remains under ordinary deletion/tombstone behavior. |
| `quarantine_isolated` | Future state only after all legal/engineering/disclosure/production gates: item-level restricted copy created from the trusted content-deletion event; not discoverable through ordinary APIs/feeds/search/exports/analytics/routine moderation. |
| `quarantine_access_review` | Future restricted access only after a designated reviewer records a specific credible serious-misconduct concern, identifies item(s)/necessary context and logs identity, purpose, access and outcome. |
| `quarantine_purge_pending` / `quarantine_purged` | Explicit unfinished vs verified purge states; expiry at the original item-level deadline or earlier, never reset by later events. |
| `quarantine_overlap_earliest_expiry` | Future overlap rule: earliest applicable ordinary expiry governs unless a separately documented lawful exception justifies different treatment; windows are never pooled into extra retention. |

---

## Runbook Steps

### Step 0 — Preflight checks 🔧/📐

Before any job is accepted (all 📐 except where noted):

1. Session is authenticated; target account resolved **only** from trusted authentication context—never a client-supplied target ID. [main] Hydration derives `context.user`/`userId` from the verified Bearer token (`quotevote-backend/app/context.ts:39-70,115-153`); the self-service flow must bind issuance and redemption to `context.userId` plus the job record.
2. Account is `active` and has no existing deletion job. Moderation `disabled` is not reused as a deletion marker (D1/D2). [main] `AccountStatus` has only `active`, `disabled`, `suspended`, `pending` (`quotevote-backend/prisma/schema/enums.prisma:3-8`) and Mongoose has only `active`/`disabled` (`quotevote-backend/app/data/models/User.ts:33-37`); [branch-prerequisite] adds `deletion_in_progress` only on the issue-818 branch (`issue-818 branch:quotevote-backend/prisma/schema/enums.prisma:3-9`) and is not on main. A standard verified self-service request proceeds without discretionary administrator approval (D2).
3. Current email ownership is verified. [main] `emailVerified` defaults to `false` (`quotevote-backend/prisma/schema/user.prisma:25`; `quotevote-backend/app/data/models/User.ts:25`), setup-created admins are written `true` after syntax validation with no inbox challenge (`quotevote-backend/app/setup/instanceSetup.ts:22-36,58-69`), invite completion does not set the flag (`quotevote-backend/app/data/resolvers/userInviteResolver.ts:919-939`), and email changes are refused (`quotevote-backend/app/data/resolvers/userResolver.ts:834-844`). [branch-prerequisite] sets `emailVerified` after address-bound invite completion and clears it on email change (`issue-818 branch:quotevote-backend/app/data/resolvers/userInviteResolver.ts:877,925-930`; `issue-818 branch:quotevote-backend/app/data/resolvers/userResolver.ts:837-888`), but is not on main. On either baseline the flag alone is insufficient for setup-created admins, legacy/provenance-unknown accounts, and addresses without current verification evidence; those require a current-address verification challenge before deletion or export delivery (Deliverable 2 §1.3 and §6.3).
4. Pending-report scan is available. [main] `reportUser` has a runtime write path deriving the reporter from context and creating a pending `UserReport` (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`; model `quotevote-backend/prisma/schema/social.prisma:80-101` ✅); the D7 isolation/screening/qualification/purge workflow is still 📐 and quarantine is DO NOT IMPLEMENT.
5. Deletion issuance rate limits and fail-closed/degraded-mode policy are available. [main] rate limiting exists but fails open on database error (`quotevote-backend/app/data/utils/rateLimiter.ts:107-115`).
6. Trusted server UTC clock and immutable `authorizedAt` capture are available for redemption, so D7 deadlines can be computed without relying on JWT `iat`, client time, or verified completion.
7. Reliable job/token/ledger storage, restricted evidence store and audit/expiry mechanism are available for any pending report. If they are not, acceptance fails closed rather than entering an undocumented hold.
8. Legacy `SolidConnection` records (if any) remain a Deliverable 1 production-data question. [main] has no live Solid runtime/model (`quotevote-backend/app/data/models/index.ts:4-26`; no `SolidConnection` in `quotevote-backend/prisma/schema/`), so no live disconnect preflight exists; Solid is deferred to v2.1.
9. [main] settings “Delete account” button is present but disabled and sends nothing (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`); no self-service deletion mutation exists to accept yet.

### Step 1 — Fresh authentication + informed consequence disclosure 📐

- Require `currentPassword` in the deletion request and compare it with the stored hash using the [main] `confirmCurrentPassword` pattern (`quotevote-backend/app/data/resolvers/userResolver.ts:165-188`). Access-token renewal is not credential presentation: [main] refresh rechecks user existence, status and password fingerprint but never compares the current password (`quotevote-backend/app/data/utils/authentication.ts:421-472`).
- Present the material and irreversible consequences: what is removed; what survives (“Deleted member” public contributions, independent quotations, aggregate votes, recipient-held DMs); the absence of a recovery period; the actual implemented scope of restricted retention (including that quarantine is **not implemented**); backup/processor limitations (D2/D8/D7 amendment).
- Offer the member the opportunity to delete eligible own posts, public post-chat messages and votes before closing the account (D2). [main] single-content soft-delete operations exist (`quotevote-backend/app/data/resolvers/postsResolver.ts:575-620`; `quotevote-backend/app/data/resolvers/chatResolver.ts:431-457`; `quotevote-backend/app/data/resolvers/voteResolver.ts:476-534`), but no account-closing workflow exists.
- Record the disclosure version, actor/context identity and explicit confirmation in a reliably persisted job record before issuing a link. Apply per-account/email and guarded IP rate limits with generic errors (Deliverable 2 §1.4).
- Do not make deletion conditional on accepting revised Terms; rights paths stay available outside the Terms gate (Deliverable 2 §1.7a).

### Step 2 — Email authorization link 📐

- Send a **single-use, account/action-bound** token to the currently verified address, expiring after **30 minutes**. [main] reset and invite links are limited-purpose precedents (`quotevote-backend/app/data/utils/authentication.ts:29-168`), and [main] `verifyToken` rejects invite/reset/refresh token types (`:481-501`); a new deletion type and DB-backed record are still required.
- Store a server-side job/token generation and only a keyed hash or equivalent verifier. JWT claims may include `account_deletion`, `jobId`, `userId`, `generation`, and `jti`; the DB record decides currency and redemption. The deletion token uses only its own verifier and must never authorize GraphQL/WebSocket sessions, `/auth/refresh`, password reset, invite signup, or export downloads.
- Resend repeats Step 1 (fresh `currentPassword`) and atomically increments generation/replaces the token hash while `state = email_pending`. Old generations and token hashes fail. A timestamp-only `iat` comparison is insufficient.
- Opening the link is a **read-only confirmation-page load**. Email scanners, previews, and crawlers must not consume the token or authorize deletion. Only the member's explicit JSON non-GET confirmation through the existing Apollo preflight/CORS boundary redeems it (Deliverable 2 §1.5; `quotevote-backend/app/apolloServer.ts:21-39`; `quotevote-backend/__tests__/integration/csrf.integration.test.ts:32-112`).
- [main] the Next.js route-session parser currently checks signature/expiry without an access-token-type allowlist (`quotevote-frontend/src/lib/auth/jwtSession.ts:121-149`); any future deletion token must be explicitly rejected there as well as by backend `verifyToken`.
- Delivery failure leaves the job `email_pending` with retry/backoff; no data has changed. Cancellation remains available only before redemption.

### Step 3 — Explicit redemption + immediate irreversible revocation/deletion initiation 📐

On the member's explicit JSON non-GET confirmation:

1. In **one atomic conditional transition**, verify token type, job/user binding, generation, token hash, expiry, and `state = email_pending`; consume the token; set `accountStatus = deletion_in_progress`; and record immutable trusted server UTC `authorizedAt`. Exactly one concurrent request wins.
2. Persist the redemption, `authorizedAt`, state transition and initial ledger entry in the same atomic unit, failing closed. There must be no “token used but account active”, “account blocked without ledger”, or “authorization recorded without trusted timestamp” partial state. D7 clocks are anchored to this `authorizedAt`, not to later completion.
3. Revoke access immediately: reject new HTTP, refresh, password-reset and subscription authentication because only `active` accounts are usable. [main] enforces this only for `disabled` (`quotevote-backend/app/data/utils/authentication.ts:272-279,446-448`; `quotevote-backend/app/context.ts:124-126`; `quotevote-backend/app/subscriptions.ts:95-127`); [branch-prerequisite] generalizes rejection to every present non-active status (`issue-818 branch:quotevote-backend/app/data/utils/authentication.ts:272-289,431-477`; `issue-818 branch:quotevote-backend/app/context.ts:124-127`; `issue-818 branch:quotevote-backend/app/subscriptions.ts:95-137`) but is not on main and is pending separate implementation review.
4. Close existing WebSocket connections and define fail-closed or equivalent revocation reconciliation. [main] `watchSession` rechecks account status every 60 seconds (`quotevote-backend/app/data/utils/wsSession.ts:25,65-77`) but **leaves the connection open when lookup fails**, until a later successful check or the independent JWT-expiry timer (normally up to the remaining 15-minute access-token life; `quotevote-backend/app/data/utils/wsSession.ts:56-77`; `quotevote-backend/app/data/utils/authentication.ts:262`). The guard also has no socket registry/redemption-triggered close. Active close and fail-closed/reconciled behavior remain 📐.
5. Fence new member writes with the deletion job/status generation and drain or bound already-running operations before destructive work. Current status hydration affects new requests only; already-running resolvers/subscriptions are not cancelled by a later status write (Deliverable 2 §1.1a, §1.7; 📐 fencing/draining).
6. No staff mutation may cancel or overwrite deletion. [main] `disableUser` writes `disabled` and `enableUser` writes `active` without a previous-status or deletion-state predicate (`quotevote-backend/app/data/resolvers/userResolver.ts:1288-1355`). [branch-prerequisite] makes both staff writes conditional: `disableUser` refuses `deletion_in_progress` and `enableUser` permits only `disabled → active` (`issue-818 branch:quotevote-backend/app/data/resolvers/userResolver.ts:1315-1414`), but that is not main behavior.
7. Keep backend status enforcement authoritative even if an unexpired `qv-token` still passes the Next.js proxy's route check. The proxy renews only `qv-token` from `qv-refresh` (`quotevote-frontend/src/proxy.ts:38-49`) while browser renewal rewrites stored tokens/cookies (`quotevote-frontend/src/lib/auth/session.ts:45-95`). Immediately after confirmed redemption, use shared comprehensive cleanup—not inline handlers that remove only `localStorage['token']` (`quotevote-frontend/src/components/CustomButtons/SettingsIconButton.tsx:30-39`; `quotevote-frontend/src/components/Sidebar/Sidebar.tsx:90-100`; `quotevote-frontend/src/components/settings/SettingsContent.tsx:252-260`)—to remove both stored tokens and expire both cookies as best-effort hygiene. The shared helper exists (`quotevote-frontend/src/lib/auth.ts:59-67`), but revocation and completion never depend on cleanup in every browser/device; ordinary logout paths should be consolidated separately.
8. Enter `in_progress` immediately and begin ordinary per-domain work; if pending incident reports exist, the parallel D7 evidence track starts from the same immutable `authorizedAt`. Do not introduce a voluntary grace or recovery period.

### Step 4 — Parallel moderation-evidence processing (conditional) 📐/🔧

- If an unresolved incident-specific report exists at valid deletion authorization, isolate **only** the reported incident and minimum necessary context while Step 5 proceeds immediately. Ordinary account deletion is never paused by an evidence hold; there is no account-wide 30-day hold.
- **Preliminary screening:** at most **14 elapsed days (14 × 24 hours) from `authorizedAt`**, using a trusted server UTC deadline. Only a designated moderator/administrator with explicit moderation permissions may qualify a credible safety concern or credible serious/material suspected Terms violation, recording reviewer identity, timestamp and written incident-specific justification. A report is an allegation; report volume or minor violations are insufficient. Preserve distinctions among allegations, evidence, preliminary findings, final findings and actions.
- **If unqualified or unreviewed at day 14:** the isolated copy expires automatically at the deadline absent a separately documented lawful obligation or applicable lawful exception; erase earlier when no justified necessity remains. A report alone does not convert the record into a 30-day qualified hold.
- **If affirmatively qualified:** retain only the narrowly scoped evidence for a maximum of **30 elapsed days (30 × 24 hours) from the same `authorizedAt`**, inclusive of the 14-day preliminary period. Erase automatically at the cap even when moderation is backlogged, and earlier when the justified investigation concludes. Record a verified purge event in the ledger.
- **Longer retention:** only a separately documented lawful exception with specifically scoped evidence, designated approval, access controls and its own expiration/review/termination rule. Retries, delayed completion, partial failures, late reports, moderator reopening and backup restoration never reset or extend either clock.
- If there are no pending incident reports at `authorizedAt`, no evidence track is created and no delay is added.
- **Quarantine is not part of this step:** author-deleted public text is not retained under a separate quarantine while `quarantine_blocked` applies (DO NOT IMPLEMENT; see “Moderation-Retention Timing (D7)” below).

### Step 5 — Per-domain ordinary deletion 📐

Execute the checkpoint ledger below. Each operation is state-achieving and idempotent. D7 evidence isolation/retention is a parallel exception track, not a prerequisite for unrelated operations. [main] contains some manual per-domain helpers—including the #944 reputation/invitation erasure utility—but no account-wide orchestrator (see ledger rows 17 and 20 and implementation status).

### Step 6 — Independent verification sweep 📐

- Re-run every ledger verification query as a final pass; all required invariants must hold simultaneously.
- Cross-store checks: surviving public contributions display “Deleted member” (D3); unwithdrawn aggregate vote totals unchanged (D3); DM rooms read-only with recipient history retained (D5); deleted-post chats read-only while own-message deletion and vote withdrawal remain possible (D4); deleted individual post-chat messages leave in-place tombstones (D4); incoming/outgoing Buddy/Follow/Block edges and pending requests removed (D6); username reserved and old URLs inert (D9); no query path reattaches the deleted identity (D9).
- Verify retained-record outcomes: ordinary data removed; eligible D7 evidence isolated with narrow scope and original-deadline expiry anchored to `authorizedAt`; unqualified/unreviewed evidence purged by day 14 when due; qualified evidence capped at day 30 inclusive and earlier when purpose ends; any longer retention has a documented lawful exception with scope/approval/access/termination; no undocumented indefinite hold exists; no quarantine data exists or is claimed while blocked.
- Verify trusted timestamps/deadlines survive resume, retry, crash recovery and restore checks; an overdue/unverified evidence purge is an explicit unfinished state that withholds `completed`.

### Step 7 — Terminal record + completed transition 📐

- User record: hard delete (with `username` moved to a reservation record, D9) or replace with a minimal tombstone — **open decision O3**; [main] required Prisma relations (`quotevote-backend/prisma/schema/post.prisma:35,75,101,126`; `quotevote-backend/prisma/schema/messaging.prisma:32`) make the sentinel/nullable schema choice explicit.
- Preserve the job ledger as completion evidence, then handle it under the approved retention schedule.
- Transition to `completed` only after every required active-system operation and appropriate retained-record outcome passes verification. Receipt delivery is not part of this predicate, and an `in_progress`, `failed`, or evidence-purge-pending state is never `completed`.

### Step 8 — Independent completion receipt 📐

- Only after `completed`, start a separate `receipt_pending` job to the former verified address using minimized, separately justified post-deletion email processing (O8).
- [main] SendGrid transport exists and current logging redacts recipient addresses and provider errors (`quotevote-backend/app/data/utils/send-grid-mail.ts:92-125,225-267`); historical logs and provider-side retention remain unverified (O7). The receipt job/status does not exist yet.
- Assemble receipt content only from verified ledger outcomes: what was removed; surviving “Deleted member” contributions, independent quotations, aggregate votes and recipient-held DMs; lawful restricted-evidence scope and purge timing; the actual implemented scope (never claim quarantine retention/erasure while blocked); and backup/processor limitations without claiming universal instantaneous erasure or purged isolated backups.
- Delivery success sets `receipt_status = sent`; failure sets/retains `delivery_failed` with independent retry/alert. Neither changes `deletion_status = completed` and neither restores data.

---

## Access-Revocation Ordering

Verified session findings force a specific ordering and a qualified guarantee:

1. **Revoke before cleanup:** a half-deleted account must not accept new work. The [proposed] `deletion_in_progress` state—not moderation `disabled`—blocks future authentication while cleanup runs. [main] lacks the state; [branch-prerequisite] has only the enum/gates pending separate implementation review.
2. **Fence and drain before destructive steps:** current status hydration affects new requests only. An already-running resolver/export/subscription task is not cancelled by a later status write. Stage B must fence writes with job/status generation and drain or bound old work; otherwise “inert throughout” is not proven.
3. **Close sockets actively and reconcile failures:** the [main] guard normally rechecks every 60 seconds but leaves a connection open when account lookup fails, until a later successful check or the independent JWT-expiry timer—normally up to the remaining 15-minute access-token life (`quotevote-backend/app/data/utils/wsSession.ts:25,56-77`; `quotevote-backend/app/data/utils/authentication.ts:262`). That bounded delay still violates prompt D2 revocation. Redemption must actively close the member's sockets and define fail-closed or equivalent revocation reconciliation rather than relying on expiry.
4. **Remove the user record last:** [main] context hydration requires the user row (`quotevote-backend/app/context.ts:39-70,115-153`), but early removal would complicate dependent cleanup and verification. Blocking first and terminal record handling last keeps retries resumable.
5. **Do not overclaim current behavior:** [main] `disabled` enforcement is a useful precedent, not proof that deletion revocation, in-flight fencing, or absolute WebSocket termination is implemented. Backend token/status checks remain authoritative; proxy redirects and browser cleanup are not distributed revocation. [branch-prerequisite] deletion-state gates remain isolated prerequisites, not deployed behavior or Stage B authorization.

---

## Per-Domain Operation Ledger

Each row describes the desired state, safe retry semantics, and verification. All operations are 📐 unless marked. Legacy models (⚠️) need the relevant founder/inventory decision before inclusion. The “Policy” column maps the row to D1–D9.

| # | Policy | Domain | Operation (state-achieving) | Idempotency | Verification |
|---|---|---|---|---|---|
| 1 | D1, D2, D8 | Credentials/sessions | `deletion_in_progress` + non-active auth denial + active socket close + write fence/drain + immutable `authorizedAt` | conditional transition; re-run no-op | sign-in/refresh/context/WS denied; no pre-redemption write can commit; original clock preserved |
| 2 | D2, D3, D5, D6 | User profile | Clear PII fields (email, name, bio, location, website, companyName, avatar) — exact form O3 (`quotevote-backend/prisma/schema/user.prisma:4-41`) | re-run no-op | no PII fields remain except separately justified receipt/evidence records |
| 3 | D6 | BuddyRelationship | Remove incoming/outgoing rows; cancel pending (`quotevote-backend/prisma/schema/social.prisma:25-41`) | `deleteMany` by OR | count = 0 |
| 4 | D6 | UserBlock | Remove rows on either side (`quotevote-backend/prisma/schema/social.prisma:43-55`) | `deleteMany` | count = 0 |
| 5 | D6 | Roster ⚠️ | Remove legacy rows or complete prerequisite retirement/backfill decision (O4); model remains (`quotevote-backend/prisma/schema/social.prisma:3-23`), no runtime resolver on [main] | `deleteMany` | count = 0; no stale UI/API result |
| 6 | D6 | Denormalized social graph | Remove user from `followingIds`/`followerIds`/`blockedUserIds` (`quotevote-backend/prisma/schema/user.prisma:33-35`) | array pull | no occurrence |
| 7 | D3, D4 | Post | Attribution → “Deleted member”; aggregate counts untouched; soft-delete flag remains (`quotevote-backend/prisma/schema/post.prisma:3-57`; individual `deletePost` exists `postsResolver.ts:575-620`) | conditional `updateMany` | no original identity; totals preserved |
| 8 | D3, D4 | Comment, Quote | Attribution → “Deleted member”; deleted flags retained per D4 (`quotevote-backend/prisma/schema/post.prisma:60-109`) | same | same |
| 9 | D3, D6 | Votes | Sever voter-to-account attribution without a stable deleted-voter pseudonym; existing single `deleteVote` adjusts only explicit withdrawal (`quotevote-backend/app/data/resolvers/voteResolver.ts:476-534`); schema `quotevote-backend/prisma/schema/post.prisma:111-134` | per D3 schema decision | no reconstructable history; unwithdrawn totals preserved; withdrawn votes not resurrected |
| 10 | D3, D4, D5 | Message | Attribution → “Deleted member”; recipient DM history retained; public post-chat tombstones (`quotevote-backend/prisma/schema/messaging.prisma:14-41`; `deleteMessage` `chatResolver.ts:431-457`) | `updateMany` | messages render neutral attribution; DM delete still forbidden (`chatResolver.ts:440`) |
| 11 | D4, D5 | MessageRoom | DM rooms read-only; remove departed participant access; sanitize `lastSeenMessages` (`quotevote-backend/prisma/schema/messaging.prisma:58-83`) | flag + array pull | sends rejected in mutation/subscription paths |
| 12 | D5 | Message receipts | Remove user from `readBy`/`readByDetailed`/`deliveredTo` as policy requires (`quotevote-backend/prisma/schema/messaging.prisma:23-25`) | array pull | no occurrence; visibility handling does not replace storage cleanup |
| 13 | D4 | Deleted-post chat | Rooms of posts this user deleted become read-only; existing `deleteMessage` permits author deletion on a closed post (`quotevote-backend/app/data/resolvers/chatResolver.ts:437-441`) | flag | new engagement rejected; own old-message deletion/vote withdrawal still follows D4 |
| 14 | D6 | Notifications | Delete or disassociate rows for/by user (`quotevote-backend/prisma/schema/messaging.prisma:85-108`) | delete/update | no prohibited identity/content preview remains |
| 15 | D3, D6 | Activity | Delete or disassociate rows (`quotevote-backend/prisma/schema/activity.prisma:3-23`) | delete/update | no prohibited identity reference remains |
| 16 | D5 | Presence / Typing | Hard-delete rows (`quotevote-backend/prisma/schema/realtime.prisma:11-45`) | `deleteMany` | count = 0 |
| 17 | D3, D6 | UserReputation ⚠️/✅ manual | [main] #944 operator utility deletes stored old/new score rows and embedded score and refreshes inviters (`quotevote-backend/app/data/utils/reputationErasure.ts:1-24,76-205`; `scripts/erase-account-reputation.ts:1-12`); still verify terminal profile/on-the-fly calculation path (`quotevote-backend/app/data/resolvers/utils/reputation.ts:422-435`; `userResolver.ts:1360-1365`) per O3/O5; wiring into job pending | re-run matches only remaining links; dry-run default | required score/record outcome verified; no reconstructable score returned |
| 18 | D2, D8 | TermsAcceptance | Retain-disassociated or delete — legal decision O1 (`quotevote-backend/prisma/schema/user.prisma:81-93`) | per decision | outcome documented in receipt |
| 19 | D3, D8 | VoteLog ⚠️ | Delete (recommended) or retain-disassociated — O2 (`quotevote-backend/prisma/schema/post.prisma:136-159`) | per decision | required outcome verified |
| 20 | D6, D9 | UserInvite | Disassociate `invitedById` and `acceptedById`; clear email; cancel pending; recompute affected inviters; [main] `acceptedById` captured at signup (`quotevote-backend/app/data/resolvers/userInviteResolver.ts:910-917`) and #944 operator utility implements the erasure (`reputationErasure.ts:76-205`); job wiring pending (#944 open) | operator utility is re-runnable; dry-run default | no live invite references identity; residual invitation statistics documented |
| 21 | D7 | BotReport | Apply incident-specific D7 screening; process non-held rows (`quotevote-backend/prisma/schema/social.prisma:103-119`) | per D7 | retained/purged outcome verified |
| 22 | D7 | UserReport | [main] runtime write path exists ✅ (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`; `social.prisma:80-101`); add incident binding, restricted isolation, qualification, 14/30-day authorizedAt clocks, lawful exception and purge 📐 | per D7 | only eligible evidence retained; expiry/audit/restore verified |
| 23 | D2, D9 | Legacy SolidConnection ⚠️ | No live v2.0 disconnect; inventory any legacy rows and apply approved outcome | per inventory decision | production presence verified by authorized inventory; no unsupported absence claim |
| 24 | D1, D3, D9 | UserRecord / identifiers | Reserve username (`quotevote-backend/prisma/schema/user.prisma:6-7`); release email only for fresh-verified new identity; old URLs inert | insert-once reservation | username rejected for reuse; no historic reattachment |
| 25 | D5 | Legacy DirectMessage ⚠️ | Confirm authorized production inventory, then apply approved schema/data outcome (`quotevote-backend/prisma/schema/messaging.prisma:43-56`; no runtime resolver on main) | n/a | empty/dropped/retained outcome explicitly verified |
| 26 | D7 gated | Author-deleted public text quarantine | **DO NOT IMPLEMENT.** No retention/isolation of author-deleted public text (`quotevote-backend/prisma/schema/post.prisma:29,69,95`; `messaging.prisma:26`) until legal/engineering/disclosure/production gates; if ever approved: item-level max 30 × 24h from trusted content-deletion event, never account deletion, restricted credible-report-only access with audit, excludes whole account/credentials/profiles/social graph/voter history/DMs | n/a while blocked | `quarantine_blocked` verified; no extra data retained; no production switch |

Prisma-relation constraint (📋): required relations on Post/Comment/Quote/Vote/Message/etc. mean “Deleted member” attribution requires either a sentinel or nullable relations — an explicit O3 schema decision, not a runtime-only change (`quotevote-backend/prisma/schema/post.prisma:35,75,101,126`; `quotevote-backend/prisma/schema/messaging.prisma:32`).

---

## Partial-Deletion Failure Design

### Invariants

1. **Forward-only after redemption.** No step can un-delete, reactivate, or cancel.
2. **No new member work after redemption.** Status enforcement blocks new requests; fencing/draining addresses old work before destructive operations.
3. **State-achieving operations.** Re-running converges instead of duplicating effects; there is no blind restart from scratch.
4. **Reliable ledger dependency.** No operation or completion transition is treated as done without persisted verification evidence.
5. **Ordinary deletion continues during evidence screening.** Only the isolated incident copy follows the D7 exception track; there is no account-wide hold.
6. **Clocks never reset.** `authorizedAt` and both D7 deadlines are immutable for the job; retries, delayed completion, partial failures, late reports, moderator reopening and backup restoration preserve or reapply them.

### Checkpoint ledger (📐 — new infrastructure)

One `DeletionJob` per attempt: `jobId`, `userId`, state, disclosure version, current-email verification evidence, token generation/hash metadata (never raw token), `requestedAt`, `expiresAt`, `redeemedAt`, immutable trusted server UTC `authorizedAt`, plus per-operation `{step, status, attempts, lastError, verifiedAt, verificationEvidence}`. Evidence records carry `{evidenceId, jobId, incidentScope, isolatedAt, screeningDeadline = authorizedAt + 14×24h, qualifiedAt?, qualifiedBy?, justification?, qualifiedDeadline = authorizedAt + 30×24h, lawfulException?, purgeDueAt, purgeVerifiedAt, auditRef}`. Receipt status is a separate record/field, never part of deletion completion. Quarantine fields exist only as a blocked design placeholder, not an implemented store.

Execution loop (📐):

1. Claim the next `pending` ordinary-deletion step while any D7 evidence track proceeds independently.
2. Mark `running`; execute the state-achieving operation under the job/status fence.
3. Run its verification query; only a passing persisted result marks `done`.
4. Failure → `failed` with sanitized `lastError`; retry with exponential backoff (PROPOSED: 5 attempts).
5. Exhausted retries → job `failed` plus operator alert; account remains inaccessible and no completion receipt is sent as a success receipt.
6. On resume/retry/reload, recover the original `authorizedAt` and deadlines; never recompute from resume time.

### Failure modes and recovery

| Failure | Detection | Required response | Member impact |
|---|---|---|---|
| Email delivery failure before redemption | SendGrid error | Stay `email_pending`; retry/backoff; resend needs fresh password and rotates generation | No data changed |
| Link expired / scanner opened link | TTL / read-only GET | Expire unused job or leave valid for explicit member redemption; no deletion on GET | No data changed |
| Redemption racing cancellation or resend | Conditional state/generation write count ≠ 1 | Only one legal transition wins; loser performs no mutation. After redemption, neither cancellation nor resend can commit | Deterministic single outcome |
| Two resends race | Job/generation serialization or stale-generation rejection | Serialize accepted resends so each receives a distinct generation/hash; only latest committed generation valid; stale request rejected or retried with fresh auth | Earlier links invalid; no ambiguous current token |
| DB/ledger failure during redemption | Transaction/conditional write failure | Roll back/no commit; never leave token consumed with account active, account blocked without ledger, or `authorizedAt` unrecorded | Still cancellable if redemption did not commit |
| Trusted UTC timestamp missing or clock error | Pre-write validation/clock check | Fail closed; do not substitute JWT `iat`, client time or completion time | Still cancellable; no ambiguous clock |
| Running operation predates redemption | Fence/generation check or drain timeout | Prevent late commit; alert if drain bound exceeded; do not proceed destructively until safe | Account blocked; cleanup delayed safely |
| WS status lookup repeatedly fails | Guard error/reconciliation check | Active close plus fail-closed or equivalent revocation reconciliation; do not claim ≤60 s termination or rely on independent JWT-expiry backstop (`wsSession.ts:56-77`) | No socket access retained until token expiry; prompt revocation required |
| Transient DB error mid-step | Operation throws | Retry from checkpoint; account remains `deletion_in_progress`; original deadlines unchanged | No recovery/reactivation |
| Crash/deploy between steps | Job reload | Ledger-driven resume; verified `done` steps skipped; original `authorizedAt`/deadlines restored | Account remains blocked |
| Verification mismatch | Verification query fails | Retry/operator review; never mark done on mutation success alone | Completion withheld |
| Evidence unreviewed/unqualified at day 14 | Preliminary expiry timer against original deadline | Purge isolated copy automatically and verify purge absent separate documented lawful grounds; ordinary deletion was never paused; overdue purge is an explicit unfinished state | No automatic 30-day hold; completion withheld if purge/outcome unverified |
| Qualified evidence reaches day 30 or backlogged | Qualified deadline timer against original deadline | Automatic purge/verified event inclusive of screening; earlier when purpose ends; no extension from retries, completion delay, backlog or restore | Ordinary deletion unaffected; no indefinite retention |
| Backup restored after deletion/expiry | Restore pipeline/pre-use replay check | Reapply completed deletion, evidence expiry and tombstones before restored data becomes available to ordinary application use; original clocks never reset | No resurrection of deleted/expired data |
| Quarantine requested/attempted while blocked | Feature/approval gate check | Refuse/fail closed in `quarantine_blocked`; no additional retention or activation; escalate legal/engineering only through approved gates | Ordinary deletion/tombstone behavior unchanged |
| Ledger store unavailable | Write fails | Halt associated transition fail-closed; resume when store returns | No unverified progress |
| Receipt delivery fails after completion | Provider error/bounce | Independent retry/alert and `receipt_status = delivery_failed`; deletion remains `completed` | No data restoration or false incompletion |

### Why this satisfies D8

`completed` is defined as every required ordinary operation and appropriate retained-record outcome having a passing persisted verification, plus the final sweep. Receipt content comes only from that evidence. No click, token consumption, status flag, email dispatch, or accepted-request event counts as completion. Authorization timing is tracked separately as immutable `authorizedAt`; verified completion timing does not move the D7 clocks.

### Operator runbook (🔧 manual until Stage B)

On a `failed` alert: read the ledger; locate the failed verification; classify transient vs integrity/evidence/timestamp issue; resume transient work; investigate integrity issues without reactivating the account; verify D7 deadlines against the original `authorizedAt` (never restart or recompute from now); confirm no unapproved quarantine retention exists; rerun the final sweep; transition to `completed` only when every predicate passes. Operator actions themselves are appended reliably to the restricted audit record. No executable production deletion commands are prescribed here; the #944 reputation/invitation utility is an operator-only, dry-run-by-default tool pending integration into the Stage B ledger (`quotevote-backend/scripts/erase-account-reputation.ts:1-12`).

---

## Moderation-Retention Timing (D7, 2026-12-16 Amendment)

The founder-approved **2026-12-16 D7 amendment** governs this document and supersedes all earlier D7 timing or timezone formulations. The approved 14-day and 30-day numbers are organizational policy choices, not GDPR statutory deadlines; legal review remains required.

### Authorization timestamp versus verified completion

- **Valid deletion authorization** is the member's explicit activation/redeeming of the valid single-use email link (Step 3). At that atomic transition the server records an immutable trusted server UTC timestamp **`authorizedAt`**. It is never the request time, token issuance time, link-delivery time, scanner GET time, client time, JWT `iat`, or verified completion time.
- **Verified completion** is D8 `completed`: every required active-system operation and appropriate retained-record outcome has passed verification and the final sweep passes. It may occur asynchronously later and has no effect on either D7 clock.
- **Non-resetting clocks:** retries, delayed completion, partial failures, resumed jobs, late reports, moderator reopening and backup restoration must not reset or extend either D7 clock. Deadlines remain `authorizedAt + 14×24h` and `authorizedAt + 30×24h`; restored copies reapply completed deletion and expiry outcomes before becoming available to ordinary application use.

### Approved windows from valid deletion authorization

| Track/window | Approved anchor | Maximum and required behavior |
|---|---|---|
| Preliminary incident screening (Window A) | Valid deletion authorization—`authorizedAt`, trusted server UTC | At most **14 elapsed days (14 × 24 hours)**. Only the reported incident and minimum necessary context may be isolated. Unqualified/unreviewed evidence expires **automatically at day 14** absent a separately documented legal obligation or applicable lawful exception; erase earlier when no justified necessity remains. A report is only an allegation and does not by itself qualify evidence for the longer window. |
| Qualified incident evidence (Window B) | The **same** valid deletion authorization—immutable `authorizedAt`, trusted server UTC | At most **30 elapsed days (30 × 24 hours)**, **inclusive of the 14-day screening period**. Requires a designated reviewer with explicit moderation permissions and a documented credible safety concern or credible serious/material suspected Terms violation (reviewer identity, timestamp, written incident-specific justification). Must expire automatically at day 30 even if moderation is backlogged; erase earlier when the justified investigation concludes; verified purge event required. |
| Longer retention exception | Separately documented legal obligation or applicable lawful justification | Not an automatic extension. Requires specifically scoped evidence, designated approval, access controls, its own expiration/review criteria and a termination rule. |
| Gated author-deleted public-text quarantine (Window C — **DO NOT IMPLEMENT**) | Trusted server-recorded **content-deletion event**, item-level; **never** subsequent account deletion | Conditionally approved design only: maximum **30 elapsed days (30 × 24 hours)** per item if ever approved. Hidden from ordinary display; restricted access only for a specific credible serious-misconduct report with audit; excludes entire accounts/credentials/profiles/social graph/voter history/DMs; late report/new account deletion/moderator opening investigation never resets; overlaps use earliest applicable ordinary expiry; requires legal and engineering approval gates and updated disclosures. |

### Mandatory D7 controls

1. **Isolation:** only the reported item and strictly necessary surrounding context, report reason, relevant timestamps and minimum incident identifiers may be set aside; exclude unrelated posts, vote history, profiles and unrelated private correspondence. If the reported item is a DM, restrict the evidence copy to that message and essential context. Ordinary account deletion continues immediately and never waits for a report hold.
2. **Qualification:** only a designated reviewer may qualify credible safety or serious/material suspected Terms misconduct with reviewer identity, trusted timestamp and written incident-specific justification. Preserve distinctions among allegations, evidence, preliminary findings, final findings and actions. Report volume and minor violations are insufficient.
3. **Automatic expiry independent of staff:** unqualified/unreviewed evidence expires at day 14; qualified evidence self-purges by day 30 inclusive, and earlier when necessity ends. Expiry must run automatically from trusted server UTC deadlines, not depend on staff action, and produce a verified ledger event; an overdue/unverified purge is an explicit unfinished state.
4. **Lawful exception:** retention longer than the default caps requires a separately documented lawful obligation or applicable lawful exception with narrow scope, authorized approval, access controls and its own termination/expiry rule. A pending report, delayed completion or restore never supplies one implicitly.
5. **Late reports:** a credible late report may be evaluated only using still-lawfully-available material (e.g. surviving public contributions, recipient-held DMs, or—if quarantine were ever approved—item-level quarantined text within its remaining lifetime). A report arriving after the original 14-day screening boundary receives **no renewed automatic 14-day hold**; qualification and any restricted access must fit within the existing 30-day maximum unless independently authorized by a separate lawful exception. No report revives expired evidence, restores an old account or reconstructs erased content.
6. **Overlaps:** where evidence is subject to both a deletion-authorization window and an item-level quarantine deadline (only if quarantine is later approved), apply the **earliest applicable ordinary expiry** unless a separately documented lawful exception justifies different treatment. Never pool windows into an additional 30 days.
7. **Backup/processor controls:** automatic expiry must also constrain backup/processor copies and restore behavior; restored data must reapply completed deletion and expiry tombstones before ordinary availability. Do not claim data is purged from isolated backups/independent recipients when it has not.
8. **Rights:** apply the member's applicable erasure, objection and access rights case by case, including any right requiring earlier elimination of retained evidence. Blanket quarantine is a material privacy intervention requiring scrutiny of civic/political content and proof that a less intrusive approach is insufficient.
9. **Reviewer governance:** restricted access is role-restricted, individually logged and periodically auditable; no permanent cross-account offender tracking is authorized; record actor identity, trusted timestamp, incident, purpose, access and outcome.

### Conditionally approved author-deleted public-text quarantine — DO NOT IMPLEMENT

**Approval state: founder policy direction only. DO NOT implement, retain additional data, or switch on quarantine until every gate below is satisfied.** Author-deleted public text continues to follow ordinary deletion/tombstone behavior while `quarantine_blocked` applies.

- **Gates required before any implementation:** a data inventory of author-deleted public-text categories actually confirmed in the active system; formal lawful-basis and necessity/proportionality assessment; qualified legal approval covering applicable GDPR/other-law scope, processing lawful basis (Article 6), special-category safeguards/conditions where relevant (Article 9), data minimization/storage limitation (Article 5), erasure/exception handling (Article 17), purpose compatibility and notice/consent requirements, and less intrusive alternatives; verified engineering/security feasibility and storage-cost/access controls; founder approval of the deployable architecture; updated member disclosures in the account-deletion flow, Privacy Notice (#566 / PR #569) and completion receipt; synthetic tests for day 0/8/15/29/30 boundaries, overlap, concurrent deletion, pending/unreviewed reports, late reports, restores and legally required early removal; and separate production approval.
- **Scope if ever approved:** candidate scope is member-deleted public text (original public posts, public post-chat messages and other author-deleted public text actually confirmed). The exact categories must be justified before implementation. The content disappears from ordinary public display immediately. Quarantined text is **not discoverable** through members' accounts, public/admin feeds, ordinary APIs, search/indexes, routine moderation browsing, exports or analytics. It **excludes** entire accounts, credentials, general profiles, social graphs, voter histories and DMs, except where independently justified under existing D5/D7 incident-evidence policy.
- **Item-level clock:** starts at the trusted server-recorded **content-deletion event**; maximum **30 elapsed days (30 × 24 hours)**, expiring automatically and earlier where required by law or when no purpose remains. **Subsequent account deletion, a late report, or a moderator opening an investigation does not reset this clock.**
- **Restricted access only:** a designated reviewer must record a specific credible concern of serious misconduct, identify the relevant item(s) and necessary context, and log identity, purpose, access and outcome. Broad searches or exploratory browsing of departed members' activity, reporting-volume-based profiling, and internal reputation scores drawn from quarantine are prohibited.
- **No extra retention by default:** while blocked there is no quarantine store, no item-level TTL implementation, and no data may be set aside under this track. Any proposal to implement it requires the gates above and separate authorization; this runbook does not enable it.

### Edge cases

- **Cancellation before redemption:** no irreversible deletion or evidence hold starts; no `authorizedAt` is recorded.
- **Reports after departure:** late reports do not restart either clock, generate a renewed automatic preliminary hold, or automatically authorize a new persistent copy. Review only lawfully surviving material or (only if ever approved) item-level quarantined text still within its remaining lifetime; no report revives expired evidence.
- **Late DM reports:** recipient-retained history may support a lawful review without restoring erased account data; confidential reporter and third-party protections still apply; any evidence copy is limited to the reported message and essential context.
- **Clock math:** all windows are elapsed 24-hour periods from trusted server UTC `authorizedAt` (or content-deletion event for the blocked quarantine track). No timezone or holiday-calendar arithmetic applies. Test day 0/8/15/29/30 boundaries, overlap, concurrent deletion, pending reports, unreviewed queues, late reports, retries, delayed completion, partial failures and restore scenarios in the synthetic QA plan (#821).
- **Restored backups:** completed deletions, evidence-expiry outcomes and legal-exception records must be replayed before restored data becomes available to ordinary application use; clocks remain anchored to the original trusted timestamps.
- **Unfinished/overdue evidence:** an evidence purge that is due but not verified, or a missing trusted timestamp, is an explicit unfinished/failed state—not `completed`—while ordinary deletion work may already be done.
- **Quarantine blocked:** any attempt to create/access/extend quarantine data before approval fails closed in `quarantine_blocked`; no member-facing or receipt copy may claim quarantine is implemented.

---

## Cancellation Semantics

- Allowed only in `requested` and `email_pending`, before redemption, and only for the authenticated job owner resolved from context/server-side job—never a client-selected target ID.
- Cancellation is a conditional state transition that invalidates the current token generation. Redemption and cancellation cannot both succeed.
- Cancellation performs no data deletion, records no valid deletion authorization, starts no D7 clock and records an auditable event.
- After redemption commits: no cancellation, recovery, `enableUser` reactivation, or staff overwrite (D1). [main] `enableUser` lacks a previous-status/deletion predicate (`quotevote-backend/app/data/resolvers/userResolver.ts:1325-1355`); [branch-prerequisite] conditional staff writes are not on main and pending review. This consequence is disclosed before issuance.

---

## Completion Evidence (D8)

A deletion is **complete** iff:

1. Every required ordinary ledger row is `done` with passing verification and the final sweep passes.
2. Every retained-record outcome is appropriate and verified: eligible D7 evidence has authorized scope, reviewer qualification and expiry anchored to the original immutable `authorizedAt` (day 30 inclusive max, earlier when purpose ends); unqualified/unreviewed evidence is purged at day 14 when due; any longer retention has a documented lawful exception with scope/approval/access/termination; no overdue purge or undocumented indefinite hold exists; no quarantine data exists or is claimed while blocked.
3. Username reservation and inert historical references satisfy D9.
4. The reliable ledger preserves the completion evidence, including the trusted server UTC `authorizedAt`, disclosure version, redemption evidence and per-step verification results; restore/backup outcomes do not silently extend or revive deletion/evidence.

**Not a completion condition:** receipt dispatch or delivery. An `in_progress`, `failed`, evidence-`purge_pending`/overdue state, or blocked quarantine implementation is not `completed`; the quarantine track is not a deletion-completion blocker while it is not implemented. After completion, an independent receipt job states what was removed; surviving “Deleted member” contributions and aggregate votes; independent quotations; recipient-held DMs; lawful restricted evidence and purge timing; TermsAcceptance/VoteLog outcomes per legal decision; actual implemented retention scope; and backup/processor limitations without claiming universal instantaneous erasure. Receipt delivery failure never reverses `completed` and never restores data.

---

## Privacy Controls

- **Public evidence hygiene:** no real PII, tokens or secrets in public issues/docs/tests; use synthetic data only for verification; operator evidence prints counts/identifiers only as approved.
- **Least privilege and restricted audit:** the deletion ledger, D7 evidence store and access audit are role-restricted, individually logged and periodically auditable. Reviewer identity, trusted timestamp, incident, purpose, access and outcome are recorded; audit failure must not silently authorize restricted access. No permanent cross-account offender tracking is authorized.
- **Token secrecy:** store only a keyed hash/equivalent verifier for deletion tokens; never return raw tokens in GraphQL responses, logs, analytics or referrers; use generic errors; send only to the currently verified address; apply per-account/email and guarded IP rate limits with explicit fail-closed/degraded policy (O7/implementation).
- **Evidence minimization:** only reported material, minimum necessary surrounding context, report reason, relevant timestamps and incident identifiers; exclude unrelated posts, vote history, profiles and private correspondence; DM evidence copies limited to the reported message and essential context; no broad browsing or quarantine profiling while blocked.
- **Logging and processors:** [main] SendGrid logging redacts recipient addresses and provider errors (`quotevote-backend/app/data/utils/send-grid-mail.ts:92-125,225-267`), but historical local/provider logs and retention remain unverified (O7); avoid tokens, message text and unnecessary identifiers in new deletion/D7 logs; no general per-user operation log exists.
- **Receipt privacy:** minimize and justify post-deletion email-address processing (O8); state only verified outcomes and actual implemented retention scope; do not expose reporter identities where confidentiality is justified; do not claim purged isolated backups/independent recipients when unverified.
- **Rights and disclosures:** apply erasure/objection/access requests case by case, including earlier elimination of retained copies; disclose the actual implemented restricted-retention scope in the deletion flow, Privacy Notice (#566 / PR #569) and receipt; quarantine must not be described as implemented or promised; no publication/legal-copy change is authorized by this issue.
- **Browser hygiene:** token/cookie cleanup is best-effort client hygiene, not a server revocation guarantee; server-side status/token enforcement remains authoritative.

---

## Preflight Checks

Before a job may be accepted: authenticated trusted context identity (`quotevote-backend/app/context.ts:39-70,115-153`); direct current-password presentation (`quotevote-backend/app/data/resolvers/userResolver.ts:165-188`); account `active` with no deletion job; current email ownership verified with challenge/provenance where the flag is insufficient (setup-admin/legacy/new-address; Deliverable 2 §1.3); disclosure recorded; issuance limits with explicit failure policy available; pending-report scan executable (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`); reliable job/token/ledger storage available; trusted server UTC clock for immutable `authorizedAt` available; D7 evidence isolation/expiry/audit capable of automatic deadlines from `authorizedAt`; quarantine remains `quarantine_blocked`/DO NOT IMPLEMENT. Legacy `SolidConnection`, Roster, DirectMessage and other production-data questions remain separate; SendGrid delivery is retried without treating the link as redeemed. [main] settings Delete account button remains disabled (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`).

---

## Unresolved Implementation Details

These are engineering/implementation choices or separate approvals, not unresolved D7 policy anchors:

1. **Terminal user representation (O3):** Prisma required relations on Post/Comment/Quote/Vote/Message (`quotevote-backend/prisma/schema/post.prisma:35,75,101,126`; `quotevote-backend/prisma/schema/messaging.prisma:32`) require a sentinel vs nullable-relation schema decision; user hard-delete vs minimal tombstone; username reservation record design; old profile URL/mention handling (D9).
2. **Atomicity/ledger storage:** transaction/conditional-write design across token consumption, status transition, immutable trusted `authorizedAt` and ledger entry; fail-closed ledger; token generation/hash storage; concurrency race/crash recovery; audit retention schedule.
3. **Trusted time and expiry automation:** authoritative server UTC clock source, monotonic scheduling/lease ownership, automatic expiry worker independent of staff, verified purge events, restore replay, and tests for day 0/8/15/29/30, overlaps, delayed completion, retries, partial failure and restored backups.
4. **Revocation and fencing:** active socket registry/close, fail-closed/reconciled WS account lookup (`quotevote-backend/app/data/utils/wsSession.ts:56-77`), in-flight operation fencing/draining bound, deletion-token rejection in Next.js proxy `resolveJwtSession` (`quotevote-frontend/src/lib/auth/jwtSession.ts:121-149`) and backend `verifyToken` (`quotevote-backend/app/data/utils/authentication.ts:481-530`), and consolidation of browser logout/cleanup paths (`quotevote-frontend/src/lib/auth.ts:59-67` vs inline handlers). [branch-prerequisite] deletion-state/email hardening still requires separate implementation review and is absent from main.
5. **`emailVerified` lifecycle:** [main] setup-created admins get `true` without an inbox challenge (`quotevote-backend/app/setup/instanceSetup.ts:58-69`), invite completion does not set the flag (`quotevote-backend/app/data/resolvers/userInviteResolver.ts:919-939`), and email changes are refused (`quotevote-backend/app/data/resolvers/userResolver.ts:834-844`); [branch-prerequisite] flag maintenance (`issue-818 branch:userInviteResolver.ts:877,925-930`; `userResolver.ts:837-888`) is not on main. Current-address challenge, verification provenance and non-bulk legacy/setup-admin handling remain required.
6. **D7 evidence infrastructure:** incident binding, minimal-context capture, restricted/encrypted evidence store, separate reviewer permission model, qualification/lawful-exception records, tamper-evident access/use audit, automatic purge verification, backup/processor controls and restore replay. Current models have no isolated hold store (`quotevote-backend/prisma/schema/social.prisma:80-119`); report creation exists (`userResolver.ts:1198-1286`). See Deliverable 2 §7.
7. **Quarantine gates (blocked):** exact author-deleted public-text data categories, formal lawful-basis/Article 5/6/9/17 necessity-proportionality assessment, less intrusive alternatives, engineering feasibility/isolation/audit/TTL/storage cost, synthetic tests, updated disclosures (#566/PR #569) and separate production approval. **No implementation work is authorized while `quarantine_blocked`.**
8. **#944 utility integration:** [main] includes an operator-only, dry-run-by-default reputation/invitation erasure utility (`quotevote-backend/app/data/utils/reputationErasure.ts:1-24,76-205`; `scripts/erase-account-reputation.ts:1-12`) and captures `acceptedById` on signup (`userInviteResolver.ts:910-917`), but it is not wired into an account-deletion job and issue #944 remains open (including ambiguous legacy matches, concurrent redemption/closure, retries, cached profiles, restore replay and residual invitation-statistics policy). O5 remains partially open.
9. **Receipt/backup/processor unknowns:** minimized post-deletion email processing (O8); deployed backup schedule/storage/effective retention, SendGrid delivery-log retention and restore replay (O7). [main] has backup/restore tooling (`quotevote-backend/scripts/db-backup.ts:1-19`; `scripts/db-restore.ts:1-15`; `scripts/backup-job.sh:1-22`) but deployed scheduler, retention and D8 deletion/expiry replay are unverified.
10. **Other open records:** TermsAcceptance retention (O1); VoteLog retention (O2); Roster legacy production-data outcome (O4); legacy SolidConnection and DirectMessage production inventories; exact operator evidence/audit format and restricted access controls.

---

## Implementation Status Summary

| Step | Status |
|---|---|
| 0 Preflight | 📐 partial: [main] `reportUser` write path ✅ (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`); current-password primitive ✅ (`userResolver.ts:165-188`); settings Delete account shown **disabled**, sends nothing (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`); [main] `emailVerified` not maintained on invite completion and setup-admin writes `true` without challenge (`instanceSetup.ts:58-69`; `userInviteResolver.ts:919-939`; email change refused `userResolver.ts:834-844`); [branch-prerequisite] invite/email-change flag maintenance ✅ not on main; setup-admin/legacy challenge ❌; job/token/ledger store ❌; trusted UTC clock ❌; D7 evidence workflow ❌; quarantine DO NOT IMPLEMENT/blocked |
| 1 Fresh auth + disclosure | 📐 [main] current-password primitive ✅ (`quotevote-backend/app/data/resolvers/userResolver.ts:165-188`); deletion request/disclosure ❌ |
| 2 Email link | 📐 [main] reset/invite limited-purpose precedents ✅ (`quotevote-backend/app/data/utils/authentication.ts:29-168,481-501`); deletion generation/hash/scanner-safe explicit redemption ❌; proxy token-type rejection ❌ (`quotevote-frontend/src/lib/auth/jwtSession.ts:121-149`) |
| 3 Access revocation | 📐 partial: [main] disabled-only request/refresh/context/subscription gates ✅ (`authentication.ts:272-279,446-448`; `context.ts:124-126`; `subscriptions.ts:95-127`); [branch-prerequisite] non-active gates, distinct deletion enum and conditional staff writes ✅ but absent from main/pending separate implementation review; redemption into the state ❌; immutable `authorizedAt` persistence ❌; active socket close ❌; fail-closed/reconciled lookup ❌ (`wsSession.ts:56-77`); in-flight fencing/draining ❌; proxy deletion-token rejection and browser cleanup ❌ |
| 4 Parallel evidence processing | 📐 [main] report model/write path ✅ (`quotevote-backend/prisma/schema/social.prisma:80-101`; `userResolver.ts:1198-1286`); 14/30 elapsed-day clocks anchored to `authorizedAt`, isolation, authorization, qualification, auto-expiry, lawful exception, audit and restore replay ❌; quarantine DO NOT IMPLEMENT/`quarantine_blocked` |
| 5 Per-domain operations | 📐 [main] individual content operations exist (`postsResolver.ts:575-620`; `chatResolver.ts:431-457`; `voteResolver.ts:476-534`); #944 operator utility for reputation/invite erasure exists ✅ (`reputationErasure.ts:76-205`) but is not wired into an account-wide job (issue #944 open); account-wide idempotent workflow ❌ |
| 6 Verification sweep | 📐 reliable deletion ledger and final verification ❌ |
| 7 Terminal/completed | 📐 O3 schema decision and username reservation ❌; #944 script expects account closure and is operator-only (`scripts/erase-account-reputation.ts:1-12`); receipt independent of completion |
| 8 Receipt | 📐 [main] SendGrid ✅ (`quotevote-backend/app/data/utils/send-grid-mail.ts:92-125,225-267`); post-completion receipt job/status ❌ |

---

## Open Decisions Feeding Stage B

| # | Decision | Owner | Blocking |
|---|---|---|---|
| O1 | TermsAcceptance: retain-disassociated vs delete | Legal | Ledger row 18; receipt copy |
| O2 | VoteLog: delete (recommended) vs retain-disassociated | Legal | Ledger row 19 |
| O3 | User record/tombstone; “Deleted member” sentinel vs nullable relations | Founder + Stage B schema design | Rows 2, 7–10, 24; schema relation decision |
| O4 | Roster legacy production-data outcome/retirement (frontend no longer uses it; no runtime resolver on [main]) | Founder | Row 5 |
| O5 | UserReputation/`conductScore` outcome: #944 [main] now erases stored/embedded scores and refreshes inviters (`reputationErasure.ts:76-205`), but terminal profile removal vs on-the-fly calculation (`reputation.ts:422-435`; `userResolver.ts:1360-1365`) and residual score policy remain open | Founder | Row 17; receipt copy |
| O6 | **Resolved at policy level by the 2026-12-16 D7 amendment:** valid deletion authorization (`authorizedAt`, trusted server UTC) anchors both the 14-elapsed-day preliminary screening and the 30-elapsed-day qualified-evidence maximum inclusive of screening; verified completion is not the anchor and clocks never reset on retry/completion delay/restore. Quarantine remains **DO NOT IMPLEMENT** with item-level 30-elapsed-day max from content deletion if ever approved | Founder/legal policy approved; Stage B engineering implementation pending | Retention-clock policy anchor is resolved; implementation tasks remain (trusted UTC clock, immutable `authorizedAt`/ledger, expiry jobs, restore replay). Quarantine legal/engineering gates remain separately blocking implementation |
| O7 | Backup schedules, processor copies/log retention, and deletion/expiry-replay policy; [main] backup/restore tooling exists (`scripts/db-backup.ts:1-19`; `scripts/db-restore.ts:1-15`; `scripts/backup-job.sh:1-22`) but deployed schedule/retention/restore evidence is unverified | Founder/infra | Receipt copy; Deliverable 4; restore replay |
| O8 | Receipt-destination minimization and retention after account erasure | Founder/legal + infra | Step 8; D8 post-deletion email processing |
