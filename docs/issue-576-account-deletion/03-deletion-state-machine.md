# Stage A — Deliverable 3: Conditional Deletion State Machine / Runbook

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)
**Sub-issue:** [#819 Document the Account Deletion Operator Runbook](https://github.com/QuoteVote/quotevote-next/issues/819)
**Date:** 2026-11-24 (revised 2026-12-23 for #819 under the 2026-12-16 amended D7; 2026-12-29: manual intake and response checklist, and an account of the tools on `main`)
**Pinned source baseline:** `upstream/main` `620de10a` (2026-12-29; includes #970, #977, #978, #944, #908, #876, #870, #919 and #1000), plus explicitly labeled branch-prerequisite work pending separate implementation review
**Status:** Stage A revised design; #819 review pending (no production mutation, no self-service deployment, no quarantine implementation)
**Constraints:**
- This is a **design document**. It contains **no executable production commands**. Where an existing repository script is named, the reader is pointed at that script's own usage header instead of a command being reproduced here.
- Every step is marked: ✅ implemented · 🔧 manual (operator procedure) · 📐 proposed (Stage B implementation).
- Provenance is explicit:
  - **[main]** = behavior verified in this worktree at `upstream/main` `620de10a` with exact file:line evidence. It is a source-code statement, not a claim about a deployed environment or production data.
  - **[branch-prerequisite]** = isolated prerequisite hardening on the `issue-818-authorization-security` branch (open PR [#986](https://github.com/QuoteVote/quotevote-next/pull/986), head `bc033540`, verified in this worktree), **not present in `upstream/main` at `620de10a`**, not deployed, and subject to separate implementation review. Branch-only citations are prefixed `issue-818 branch:`. It is not Stage B authorization.
  - **[proposed]** = Stage B requirement or conditional design, not implemented behavior.
- D8 governs fulfillment: “complete” requires verification of every required active-system operation and appropriate retained-record outcome. A button click, closed session, soft-delete flag, or request-accepted event is **insufficient**.
- D1 governs lifecycle: member-facing states are **active** or **permanently deleted**; deletion is irreversible; there is no self-service recovery period.
- **D7 (2026-12-16 amendment):** the approved clocks start at **valid deletion authorization (email-link activation)**, recorded by a trusted server UTC timestamp, not at verified deletion completion. Preliminary incident screening is at most **14 elapsed days (14 × 24 hours)** from that authorization; qualified incident evidence is at most **30 elapsed days (30 × 24 hours)** from the same authorization, inclusive of screening. Retries, delayed completion, partial failures and backup restoration never reset either clock. Ordinary account deletion continues in parallel with incident-evidence isolation; there is no account-wide hold. **2026-12-25 launch-scope update on #576:** for v2.0, closure and eligible deletion requests use the manual email process in the Privacy Notice; the 14-day and 30-day limits are future design criteria limited to credible reports of serious misconduct or safety issues; any quarantine of member-deleted content is out of release and implementation scope, and the earlier conditional proposal is historical context.
- **Author-deleted public-text quarantine is out of scope for release and implementation: DO NOT IMPLEMENT.** The earlier conditional proposal (recorded in the 2026-12-16 amendment) is historical context. Implementation, retention and activation stay blocked until the launch-scope update is changed and the legal, engineering, disclosure and separate production approvals below are satisfied.
- Receipt delivery is independent of verified deletion completion: receipt failure never changes `completed`.

---

## Table of Contents

1. [Today's Manual Process (v2.0)](#todays-manual-process-v20)
2. [Tools Available on `main` Today](#tools-available-on-main-today)
3. [Member-Visible Lifecycle (D1)](#member-visible-lifecycle-d1)
4. [State Machine](#state-machine)
5. [Runbook Steps](#runbook-steps)
6. [Access-Revocation Ordering](#access-revocation-ordering)
7. [Per-Domain Operation Ledger](#per-domain-operation-ledger)
8. [Partial-Deletion Failure Design](#partial-deletion-failure-design)
9. [Moderation-Retention Timing (D7, 2026-12-16 Amendment)](#moderation-retention-timing-d7-2026-12-16-amendment)
10. [Cancellation Semantics](#cancellation-semantics)
11. [Completion Evidence (D8)](#completion-evidence-d8)
12. [Privacy Controls](#privacy-controls)
13. [Preflight Checks](#preflight-checks)
14. [Unresolved Implementation Details](#unresolved-implementation-details)
15. [Implementation Status Summary](#implementation-status-summary)
16. [Open Decisions Feeding Stage B](#open-decisions-feeding-stage-b)

---

## Today's Manual Process (v2.0)

**This section is the procedure an operator follows now.** It is 🔧 manual. 2.0 shipped with the settings “Delete account” button switched off ([main] `quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`; unit test `quotevote-frontend/src/__tests__/app/dashboard/settings/page.test.tsx:176`), so members send their requests by email. The live Privacy Notice says so: closure and deletion requests are made to `admin@quote.vote` (`quotevote-frontend/src/app/privacy/page.tsx:573-583`), the request is emailed “from the address on your account”, the operator will “verify your request, close your account, and confirm by email what was deleted and what remains”, and “We will respond within 30 days. If we need more time, we will tell you why and when we expect to finish” (`:585-591`). The Terms point to the same address (`quotevote-frontend/src/app/terms/page.tsx:420-435`). #576's launch-scope update of 2026-12-25 names #819 as the intake, operator handling and request log for v2.0.

**Effective dates on the live page.** The notice on `main` is dated “Effective December 25, 2026”, and its preface says that “For accounts created before December 25, 2026, this version takes effect on January 30, 2027. Until then, the previous version continues to apply.” (`quotevote-frontend/src/app/privacy/page.tsx:14,30`; moved by #1000). `main` does not carry the earlier text, so what that earlier version promised about closure has not been verified in this worktree. The 30-day response commitment and the address to write to are in the current text, and the same `admin@quote.vote` address is already used by the Terms and the policy-notice email (`quotevote-frontend/src/app/terms/page.tsx:426-431`; `quotevote-backend/app/data/utils/policyNotice.ts:36`). Whether replies to requests from accounts created before December 25, 2026 should repeat the same commitment is for the mailbox owner to confirm (`⟨to confirm⟩`). The checklist below follows the current text either way.

This checklist is #819's “Launch-day manual runbook deliverable”. The proposed self-service flow further down is 📐 Stage B and is not deployed.

**Authority boundary (from #819):** no production mutation or real-account deletion is authorized by this document; verification is done with synthetic data only. It contains no real member data and no executable production deletion commands. The values left as `⟨to confirm⟩` are operational facts that #819 requires to be confirmed before publication (see “Confirm before publication” below); they are tracked privately, not in this public repository.

### Manual intake and response checklist 🔧

1. **Receive and open a case.** Receive the request at `admin@quote.vote`. Open a case in the restricted request log with:
   - a case reference;
   - the date received;
   - the response due date (date received + 30 days);
   - the assigned operator.
2. **Confirm account ownership.** Confirm ownership of the account through the approved verification method (`⟨to confirm: approved verification method⟩`). Escalate when the sender cannot send from the email address on the account, when a request comes from a third party (for example a legally authorized representative), or whenever ownership is uncertain. Keep verification artifacts and identifying details inside the restricted workflow only: never in this repository, in public issues, or in the `staff_actions` log, which every admin can read (`quotevote-backend/app/data/resolvers/staffResolver.ts:98-116`). The Privacy Notice asks members to write “from the address on your account” and says “We may request information reasonably necessary to verify that you are authorized to make the request” (`quotevote-frontend/src/app/privacy/page.tsx:581,585-590`). #576 D2 also allows a documented manual identity-verification procedure where email access is lost.
3. **Close the account and handle applicable deletion.** Use the available administrative process described in [Tools Available on `main` Today](#tools-available-on-main-today) to close the account and carry out whatever deletion the tools support. Verify the outcome independently. Record in the restricted case log what was removed, what remains and why. Escalate every step that the available tools or the operator's permissions cannot complete, including a request from an account that the tool refuses to close. Do not report a step as done unless it has been verified (D8).
4. **Reply to the member.** Email the member a response within **30 days of receipt**.
   - While the case is open, give the reason and the expected finish date.
   - At completion, confirm what was deleted and what remains, and why.
   - Log the response date, the completion date and the case status in the restricted request log.

A request that asks for more than closure (for example removal of particular posts, comments, quotes or votes) is handled case by case under the Privacy Notice (“Any applicable erasure or other privacy request is evaluated individually”, `quotevote-frontend/src/app/privacy/page.tsx:607`; “We will tell you if any part of your request cannot be fulfilled and why”, `:632`). Distinguish in the reply what was removed, what remains and why (`:623`). The same page says that one-to-one direct-message history may remain available to the surviving recipient (`:607,612`; Terms `quotevote-frontend/src/app/terms/page.tsx:448`), which matches D5, and that information previously copied or shared outside Quote.Vote may remain beyond its control (`:628`).

### Case record (restricted request log) 🔧

| Field | Recorded when |
|---|---|
| Case reference | Intake |
| Date received | Intake |
| Response due date (received + 30 days) | Intake |
| Assigned operator | Intake |
| Ownership verification method used and outcome (artifacts stay in the restricted workflow) | After verification |
| Account reference as needed to act on the case (kept restricted) | After verification |
| Actions taken with the available tools (counts only) and their evidence | As each step is done |
| What was removed, what remains and why | After verification of the outcome |
| Escalations raised, to whom and when | As needed |
| Response date and kind (interim / completion) | On each reply |
| Completion date and case status (`open` / `escalated` / `completed`) | On each change |

Case status vocabulary: `open` (received, work or a reply outstanding) · `escalated` (waiting on the escalation contact; a reply with reason and expected finish date has been sent) · `completed` (outcome verified and completion email sent) · `withdrawn` (the member withdrew the request before closure; no change was made).

**Restricted:** the case log, its access list and the verification artifacts are maintained outside this repository (`⟨to confirm: restricted request log location and who can access it⟩`).

### Escalation 🔧

Escalate to the escalation contact (`⟨to confirm: escalation contact⟩`) when:
- the sender cannot send from the account email, ownership is uncertain, or a third party makes the request;
- the account is one the closure tool refuses (an admin account) or that is otherwise unreachable with the operator's permissions;
- a requested deletion is not possible with the available tools (see the list of what stays below);
- a lawful obligation or exception is claimed for keeping something;
- the reply cannot be sent within 30 days of receipt (send the interim reason and expected finish date and record the escalation);
- a staff decision that should have been recorded is missing.

### Confirm before publication (from #819) 🔧

Each line must be confirmed by a person with the authority to answer it, and the answer must stay out of this public repository. Only the fact that it was confirmed comes back here.

| Item | Value |
|---|---|
| Owner of the `admin@quote.vote` mailbox | ⟨to confirm⟩ |
| Backup owner of the mailbox | ⟨to confirm⟩ |
| Operator with production access, and the role needed to close accounts | ⟨to confirm⟩ |
| Escalation contact | ⟨to confirm⟩ |
| Approved ownership-verification method | ⟨to confirm⟩ |
| Administrative steps and verification evidence, walked through with synthetic data | ⟨to confirm: not yet done; #821⟩ |
| Who can access the restricted request log | ⟨to confirm⟩ |
| Where the restricted request log is maintained | ⟨to confirm⟩ |

**Observation from [main], for the “operator with production access” line.** The API's `disableUser` / `enableUser` mutations accept the moderator role, and admins hold every role ([main] `quotevote-backend/app/data/resolvers/userResolver.ts:1293,1330`; `quotevote-backend/app/data/utils/requireRole.ts:20-27`). The control panel's “Users” tab renders `UserManagementTab`, which has no close or disable action; only contributor badges (`quotevote-frontend/src/app/(dashboard)/control-panel/ControlPanelClient.tsx:47,118`). In the web interface on `main`, however, `/control-panel` is admin-only ([main] `quotevote-frontend/src/proxy.ts:138-144`; `quotevote-frontend/src/app/(dashboard)/control-panel/ControlPanelClient.tsx:62-79`), and that is the only page that renders the two components calling them (`quotevote-frontend/src/components/Admin/BotListTab.tsx:41-60`). An operator who is a moderator but not an admin therefore has no screen for it. Whether the account-control mutations have been exercised on the running service has not been verified in this worktree (`⟨to confirm with the operator⟩`); #986's review on #986 notes one of them fails for older accounts on that branch. Who actually holds which role in production is not visible from this repository (`⟨to confirm⟩`). If a second admin is ever needed for accounts the closure tool refuses, `setup grant-admin <username>` exists (#1002; [main] `quotevote-backend/app/setup/cli.ts:6,36,126-134`; `docs/backend/instance-setup.md`); using it on a production account is a separate decision.

---

## Tools Available on `main` Today

Everything in this section is [main] behavior verified in this worktree at `620de10a`. It is a source-code statement; it does not say which code is deployed.

### Closing an account: `disableUser` ✅

- **What it does.** `disableUser` sets `accountStatus` to `disabled` on the user record and writes one `user_disabled` row to the `staff_actions` log naming the acting staff member and the target ([main] `quotevote-backend/app/data/resolvers/userResolver.ts:1288-1323`). The log write never fails the mutation; a failed log write is reported in the server log instead, so the operator should check the log entry exists, and that it names the intended account (`quotevote-backend/app/data/utils/staffActions.ts:1-9,22-36`). Admins can read the log through the admin-only `staffActions` query (`quotevote-backend/app/data/resolvers/staffResolver.ts:98-149`). If the user record is already `disabled`, the call still succeeds and writes another row.
- **Who may run it.** The moderator role; admins pass every role check ([main] `quotevote-backend/app/data/resolvers/userResolver.ts:1293`; `quotevote-backend/app/data/utils/requireRole.ts:20-27`). Moderators can close members only; another staff account (moderator or invite approver) can be closed only by an admin (`quotevote-backend/app/data/resolvers/userResolver.ts:97-111,1314`). **It refuses admin accounts outright**, including when an admin is the caller: “Cannot disable admin accounts” (`quotevote-backend/app/data/resolvers/userResolver.ts:1309-1313`).
- **Where it is in the interface.** What follows is read from the source; it has not been exercised, and confirming the steps with synthetic data is one of #819's “Confirm before publication” items. In the code on `main` the mutation is called from two components, and `/control-panel` is the only page that renders either (so the interface is admin-only):
  - `quotevote-frontend/src/components/Admin/BotListTab.tsx:204-228`: the control panel's “Reports” tab, which lists only accounts with at least one bot report (`quotevote-backend/app/data/resolvers/userResolver.ts:449-478`) and gives each a “Disable” or “Enable” button (`:204-228,272-292`);
  - `quotevote-frontend/src/components/Admin/UserReportsTab.tsx:326-352` (the “User Lookup” and “Disable User” flow): the button appears only for an account that has at least one user report (`:242`) and takes its pick list from the newest 100 accounts, searched by username or name (`:78-84`; the `users` query is admin-only and returns at most 100 per page, `quotevote-backend/app/data/resolvers/userResolver.ts:131-133,480-498`). This component is exported from `quotevote-frontend/src/components/Admin/index.ts:9` but **no page on `main` renders it** (`quotevote-frontend/src/app/(dashboard)/control-panel/ControlPanelClient.tsx:26,117-123`; the control panel's “Users” tab renders `UserManagementTab`, which has no disable action, `:47,118`).
  - **Gap:** there is no screen on `main` that finds an arbitrary member and closes it. The fix (an admin/moderator lookup and close action for any member, showing the account's username and status) is an implementation follow-up for #819 and #944.
- **It can be undone.** `enableUser` sets `accountStatus` back to `active` with no previous-status check and writes a `user_enabled` row ([main] `quotevote-backend/app/data/resolvers/userResolver.ts:1325-1355`). Nothing in the resolver tells an admin who calls it whether the account was closed for moderation or for a deletion request. Reopening is therefore something the runbook relies on procedure for, not on the tool. The Reports tab shows “Enable” for disabled accounts (`quotevote-frontend/src/components/Admin/BotListTab.tsx:204-216,272-292`). This matters for D1 and D2: in 2.0 a closed account is `disabled`, so it can be reopened by anyone with the moderator role (see Step 0 item 2 and Step 3 item 6). Moderators cannot reopen a staff account; admins can (`quotevote-backend/app/data/resolvers/userResolver.ts:1346`; admins hold every role, `quotevote-backend/app/data/utils/requireRole.ts:23-27`).
- **What the member experiences** ([main], read from the code and covered by the unit tests in `quotevote-backend/__tests__/unit/authentication.test.ts:399-422` for the sign-in reply):
  - Sign-in (`POST /auth/login`, `quotevote-backend/app/data/utils/authentication.ts:258-286,333-345`) answers a correct password with 403 and “This account is closed. If you think this is a mistake, email admin@quote.vote.”. This check runs only **after** the password matches (`:272-277,279-286`); a wrong password gets the ordinary 401 and learns nothing, and the message deliberately names no reason. The code comment states that accounts are closed “for moderation and on deletion requests” (`:279-280`). So since #978, `disabled` **is** used as the closed state for deletion requests, as well as for moderation suspensions.
  - Token refresh answers 401 “User not found or account disabled.” (`quotevote-backend/app/data/utils/authentication.ts:446-448`).
  - Existing access tokens stop working on the next request: a disabled account is treated as signed out in the GraphQL context (`quotevote-backend/app/context.ts:124-126,135-139`) and refused at subscribe (`quotevote-backend/app/subscriptions.ts:95-104`).
  - Live sockets are closed by `watchSession` within one check interval of 60 seconds, unless the lookup fails, in which case the connection stays open until the token expires (`quotevote-backend/app/data/utils/wsSession.ts:25,65-77`). A token already issued stays valid for any check that does not load the account, normally up to the remaining 15 minutes (`quotevote-backend/app/data/utils/authentication.ts:262`).
  - Password-reset emails are no longer sent and existing reset or invite links stop working (`quotevote-backend/app/data/resolvers/userResolver.ts:575,635,688-691`; `completeSignup` refuses a disabled account, `quotevote-backend/app/data/resolvers/userInviteResolver.ts:876-881`; sending member invites requires an `active` inviter, `:463`).
  - The public `user` query returns nothing for the username and search drops the account (`quotevote-backend/app/data/resolvers/userResolver.ts:313,345-348`). The profile page then shows “Invalid user” (`quotevote-frontend/src/components/Profile/ProfileController.tsx:84-96`; `quotevote-frontend/src/components/Profile/ProfileView.tsx:115-123`). No “Deleted member” placeholder exists.
  - The account is skipped by the one-time policy notice (`quotevote-backend/app/data/utils/policyNotice.ts:152-155`). The setup `grant-admin` step refuses non-active accounts (`quotevote-backend/app/setup/instanceSetup.ts:96-98`).
  - **Replies to a closed account.** Since the login message tells a closed account to email `admin@quote.vote` (`quotevote-backend/app/data/utils/authentication.ts:283`), the mailbox owner can expect “If you think this is a mistake” appeals from members whose account was closed for moderation as well as deletion requests. Those follow the same intake, with the ownership check; the reason for the closure is looked up in the staff log and restricted records before answering.
- **Closure is not erasure.** `disableUser` changes one field and adds one log row; nothing else is removed or reattributed (see “What stays” below). So on `main` a closed account is an account that can no longer sign in, not a deleted one. The Privacy Notice describes closure as “close your account, and confirm by email what was deleted and what remains” (`quotevote-frontend/src/app/privacy/page.tsx:590`) and, under “intended default treatment”, “remove or disassociate account credentials, profile information and related identifiers through verified deletion procedures, except where a narrowly justified lawful retention ground applies” (`:602`). Only the first part is delivered by the tools on `main` (access revoked, plus the #944 utility for reputation and invitation links). The completion reply must therefore state plainly what was removed, what remains and why, and say where the tools could not do what was asked, instead of implying erasure (`:623,632`). The gap between the published wording and the tools on `main` is a finding for the Privacy Notice owner and the founder, recorded here and in the runbook's follow-ups; this issue authorizes no change to the live copy.

### Explicit order for a deletion request 🔧

1. **Close** the account with `disableUser`. Record the `user_disabled` log row (actor, target account id, time) and verify that it exists in the staff log. Verify the outcome (see “Verify the outcome” below).
2. **Take a backup** with the repository's backup script, described in `docs/deployment.md` (“Backups and restore”) and in the usage header of `quotevote-backend/scripts/db-backup.ts`. The account was closed first, so the backup is taken of a closed, sign-in-refusing account. Never restore over the live database.
3. **Dry run** the #944 utility for the account, without its write flag (see below). It changes nothing and prints counts only.
4. **Write:** run the #944 utility for the account with its write flag. It erases reputation and invitation links only; it does not touch votes or posts.
5. **Record the counts** from the dry run and the write run in the restricted case log, together with what was removed, what remains and why, and the remaining open steps or escalations.

If step 1 cannot be done with the available tools (no interface for this member, a refused account), do not improvise another way of writing to the production database; escalate, and reply with an interim reason and expected finish date.

### The #944 utility: reputation and invitation links ✅ (operator tool, not wired into a job)

- **What it is.** `quotevote-backend/scripts/erase-account-reputation.ts`, exposed as the package script `users:erase-reputation` (`quotevote-backend/package.json:34`), with its logic in `quotevote-backend/app/data/utils/reputationErasure.ts`. The usage is in the script's own header (`scripts/erase-account-reputation.ts:3-11`): with the account id alone it is a dry run that prints counts only; with the write flag it makes the changes; an account whose record is already gone can be named by email. The header states: “Part of account deletion: run it as that runbook says, after a backup. Prints counts only.”
- **What it changes** ([main] `quotevote-backend/app/data/utils/reputationErasure.ts:1-23,140-205`): stored score rows in both the old and the current shape; the score embedded on the account record; the link and address on invites the account accepted; the address on older accepted invites found only by email; pending invites to and from the account (set to expired, address cleared); the link to the account on invites it sent. Scores of members who invited the account are recalculated. “Votes and posts are not touched” (`:15-16`).
- **Properties.** Dry run by default; the report holds counts only (`:207-219`); it is safe to run again, including after a restore, because each step matches only records that still carry the account's id or address (`:22-23`). It does not require the account to be closed first. If no address is given and the account record is gone, there is nothing to match by email (`:97`). Issue #944 is still open, including for ambiguous legacy matches, concurrent redemption/closure, retries, cached profiles, restore replay and the residual invitation-statistics policy.
- **Position in the order.** Close → backup → dry run → write → record counts (above). It is not part of closing the account and does not run automatically.

### Verify the outcome (with synthetic data first) 🔧

Verify every step with synthetic accounts on a non-production database before any real request is handled (#819; #821):

- **Closed:** the user record's status is `disabled`; the `user_disabled` staff-log row names the right account id and the acting operator; sign-in with the synthetic account's correct password returns the closed-account message, and a wrong password returns the ordinary invalid-credentials answer.
- **Utility:** the dry run's counts are plausible for the synthetic fixture; the write run reports the same counts; a second run reports zero; profile and reputation queries for the account return no score and no account.
- **Unchanged on purpose:** vote totals and post counts are unchanged before and after.
- **Backup:** the backup's check report exists and a restore test into a separate empty database passes (`docs/deployment.md`, “Restore test”).

### What stays after closing an account on `main`, and why

On `main` the only tools that act on a whole account are `disableUser` and the #944 utility. Nothing on `main` clears profile fields, social edges, votes, activity rows or notifications, and nothing reattributes posts, comments or quotes to “Deleted member” (there is no such attribution anywhere in `quotevote-backend/app` or `quotevote-frontend/src`). There is no account-delete mutation (`quotevote-backend/app/data/type_definition/mutation_definition.ts`) and no script in `quotevote-backend/scripts/` that deletes a member's data other than the #944 utility (the other scripts there are backup, restore, index, audit, repair and seeding tools). For each item, “why” below is the code fact first and the policy position second. Any use of an administrative tool on a real account follows #819's authority boundary and the “Confirm before publication” items; none of it is exercised in this document.

| What stays | Evidence on [main] | Why it stays (code) | Policy position (D1–D9) |
|---|---|---|---|
| Account record: email, username, name, bio, location, website, company name, avatar, password hash, settings, last login, follow and block id arrays, tag membership, counts, and the username and email uniqueness; `emailVerified`, `plan`, `status` (invite state), wallet, favourites and the other fields of the model | `quotevote-backend/prisma/schema/user.prisma:4-39`; no resolver clears them; `quotevote-backend/app/data/resolvers/userResolver.ts:725-848` (`updateUser`) is author-only, and an admin may change only `contributorBadge` (`:746-749`) | `disableUser` writes one field (`quotevote-backend/app/data/resolvers/userResolver.ts:1316-1321`) | D1/D9: the username is to be reserved; D2 and the Privacy Notice (`quotevote-frontend/src/app/privacy/page.tsx:602`) ask for credentials and profile information to be removed or disassociated. Open (O3) |
| Posts, comments and quotes, attributed to the original account | `prisma/schema/post.prisma:3-5,21,60-64,81-84,96-99`; `prisma/schema/post.prisma:35,76,102` require the user; `loadAuthor` (`app/data/resolvers/utils/commentsQuotes.ts:90-100`) reads the account by id with no status check | No tool reattributes anything. Available content deletion only sets `deleted: true` on single items: posts (`quotevote-backend/app/data/resolvers/postsResolver.ts:575-620`; admins any post, moderators a reported post whose author isn't staff, logged as `content_removed` `:50-70,605-614`), comments and quotes (admins, `quotevote-backend/app/data/resolvers/commentResolver.ts:176-193`, `quotevote-backend/app/data/resolvers/quoteResolver.ts:154-171`). The record stays in the database | D3 and the Privacy Notice (`quotevote-frontend/src/app/privacy/page.tsx:607`) intend surviving contributions with “Deleted member” attribution; that is not implemented. Where the relations require it, the text itself is not anonymous |
| Votes and vote logs, and the voter arrays on posts | `prisma/schema/post.prisma:22,115-120,136-146`; `deleteVote` only sets `deleted: true` (`quotevote-backend/app/data/resolvers/voteResolver.ts:476-534`) | No account-level step exists | D3: aggregate totals stay, voter attribution is to be removed. Not implemented |
| Buddy and follow edges, blocks, legacy roster rows | `prisma/schema/social.prisma:3-21`; `prisma/schema/user.prisma:33-35`; `unblockUser` deletes one block made by the signed-in user (`quotevote-backend/app/data/resolvers/userBlockResolver.ts:57-66`) | `removeBuddy` / `declineBuddy` are for the signed-in member (`quotevote-backend/app/data/resolvers/buddyResolver.ts:193-214`); no staff or account-level path exists | D6: Buddy, Follow and Block edges are to be removed. Not implemented. Note: no account-level tool removes follow edges, so a closed account can remain in another member's followers and following lists (`quotevote-backend/app/data/resolvers/userResolver.ts:352-385` drops a closed account from those lists on read, but the ids stay in the arrays) |
| Activity rows | `prisma/schema/activity.prisma:3-10`; one user's activity is a public query (`quotevote-backend/app/data/resolvers/activityResolver.ts:60-62,96-106`) | Nothing deletes `activities` for an account; `quotevote-backend/app/data/resolvers/utils/hydrateActivities.ts:111-134` only drops the vote from the feed when the vote is no longer live | D3/D6. Note: because the account record and its name stay, the feed keeps naming the account. #991 leaves activity on deleted posts out of the profile's activity count but keeps the rows in the database (`quotevote-backend/app/data/resolvers/utils/hydrateActivities.ts:111-134` filters only what is returned) |
| Notifications (received, and those sent by the account) | `prisma/schema/messaging.prisma:85-92` | Only the signed-in member can mark their own notifications read or set them `deleted` (`quotevote-backend/app/data/resolvers/notificationResolver.ts:152-165,172-203`); no row is removed | D6: notifications not directly related to relationships are reviewed separately; no blanket erasure is assumed. Note: the account's own follow notifications to others stay in the recipients' lists |
| Messages, direct-message rooms and their participant lists, direct messages, reactions, presence and typing rows | `prisma/schema/messaging.prisma:14-21,24-37,39-56,58-69,85-108`; `prisma/schema/realtime.prisma:11-45` | `deleteMessage` covers the author's own post-chat messages only (`quotevote-backend/app/data/resolvers/chatResolver.ts:431-442`) | D5 (recipient history retained, room read-only, “Deleted member”), D4, D6. Not implemented |
| Reports and enforcement rows: staff-log rows naming the account, user and bot reports, terms-acceptance records, the policy-notice send row | `prisma/schema/user.prisma:81-108`; `prisma/schema/social.prisma:80-119` | The staff log is append-only (`quotevote-backend/prisma/schema/user.prisma:96-100`); nothing deletes these rows | The Privacy Notice says minimal records may be kept where necessary and lawful for terms acceptance, legal obligations, security or credible moderation investigations (`quotevote-frontend/src/app/privacy/page.tsx:623`). The staff-log row that records the closure itself is needed as evidence. |
| Audit and technical records: server and access logs, rate-limit rows | `app/data/utils/logger.ts:37-58`; `app/data/utils/rateLimiter.ts:27-41` (expiry index) | Logs are kept outside the application | The Privacy Notice: operational and security logs follow provider configuration (`quotevote-frontend/src/app/privacy/page.tsx:528-531`) |
| Backups | `quotevote-backend/scripts/backup-job.sh:10,21`; `quotevote-backend/Dockerfile.backup:43` (`BACKUP_KEEP_DAYS=14`); pruning by file age in `app/data/utils/databaseBackup.ts:70-80` | The scheduled backup job (#870) writes encrypted full-database archives and removes this database's archives older than `BACKUP_KEEP_DAYS` after a good run (default 14 days) | The Privacy Notice says backups may retain information until they expire or are overwritten (`quotevote-frontend/src/app/privacy/page.tsx:552-555`). Whether the job is scheduled in production, the effective keep period and where archives are stored are ⟨to confirm⟩ (O7) |

The reputation score and the account's invitation links are the one part that an operator tool does remove (the #944 utility, above). Everything else in the table stays until Stage B or a further operator tool exists. The Privacy Notice itself already says that an account-closure reply will “distinguish what was removed, what remains, and why” and “tell you if any part of your request cannot be fulfilled and why” (`quotevote-frontend/src/app/privacy/page.tsx:623,632`).

### Limits of today's process 🔧/📐

1. **Reversible closed state.** `disabled` can be switched back to `active` by `enableUser`, so a closed account is not irreversible on `main` (D1). The operator must never reopen an account closed on a deletion request except to correct a documented mistake, and must record it if it happens.
2. **The state does not record the reason.** `disabled` is used both for moderation and for deletion requests (`quotevote-backend/app/data/utils/authentication.ts:279-280`), and the only trace that a closure was for a deletion request is the restricted case log. The `user_disabled` staff-log row has no reason field for this.
3. **Admin accounts cannot be closed with the tool.** `disableUser` refuses them (`quotevote-backend/app/data/resolvers/userResolver.ts:1309-1313`), so a deletion request from an admin account cannot be fulfilled by the manual procedure and must be escalated.
4. **Other members' content stays attributable.** Because the account record and name stay, surviving posts, comments and quotes still resolve to the original account (`quotevote-backend/app/data/resolvers/utils/commentsQuotes.ts:90-100`), and the activity feed keeps its rows.
5. **No automated evidence.** Verification is by the operator's own checks (above) and the restricted case log; the D8 ledger described below is 📐.

---

## Member-Visible Lifecycle (D1)

| State | Member-visible behavior |
|---|---|
| `active` | Normal account. [main] shows a **disabled** “Delete account” row in settings with “Account deletion isn't available yet” and sends nothing (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`); 📐 the working deletion entry point lives there once Stage B is approved. Instead, [main] tells members to email `admin@quote.vote` under the Privacy Notice's manual 30-day process (`quotevote-frontend/src/app/privacy/page.tsx:573-591`; Terms `quotevote-frontend/src/app/terms/page.tsx:420-435`). |
| `closed (manual)` — today's stand-in | Sign-in, refresh, API and live updates are refused and the correct password gets “This account is closed. If you think this is a mistake, email admin@quote.vote.” ([main] `quotevote-backend/app/data/utils/authentication.ts:279-286,446-448`; `quotevote-backend/app/context.ts:124-126`; `quotevote-backend/app/subscriptions.ts:95-104`). The account record and everything in the table above remain, and `enableUser` can reopen it (`quotevote-backend/app/data/resolvers/userResolver.ts:1325-1355`). It is **not** the D1 `permanently deleted` state and is not shown to members as one. |
| `deletion in progress` (internal) | Account is blocked from sign-in and ordinary use while the job runs. **Not** a voluntary pause or recovery state, and never a member-selectable state. [main] has no deletion status; [branch-prerequisite] adds only the enum value (`issue-818 branch:quotevote-backend/prisma/schema/enums.prisma:3-9`), with no redemption path setting it. |
| `permanently deleted` | No sign-in. Old profile URLs resolve to “Deleted member” (D9). Username reserved. Receipt delivery is attempted afterward and may still be retrying if it failed. [main] has no such state: a disabled account's profile shows “Invalid user” (`quotevote-backend/app/data/resolvers/userResolver.ts:313`; `quotevote-frontend/src/components/Profile/ProfileController.tsx:84-96`) and the account record stays with its username and email (`quotevote-backend/prisma/schema/user.prisma:5-6`), so both remain unique to it and cannot be registered again until the record is removed. The member loses access to their account's lists of posts, followers and activity when sign-in is refused; lists held on other records, such as a post's `bookmarkedBy`, are not touched (`quotevote-backend/prisma/schema/post.prisma:22`). |

In the proposed self-service flow the member never manages intermediate job states; they see request accepted → email authorization (30-minute link, scanner-safe confirmation page, explicit confirmation) → done or cancelled. A receipt delivery failure does not make a verified deletion incomplete. Today's manual process has fewer member-facing states: request received → ownership confirmed → closure performed → reply.

**Today's member-facing wording vs D1 and the live notice.** D1 says member-facing states are `active` or `permanently deleted`. The closed-account login message (`quotevote-backend/app/data/utils/authentication.ts:283`) describes the account as “closed”, which is accurate for what the tool does, and it invites the member to write to `admin@quote.vote`. A member who asked for deletion and later sees that message cannot tell whether the account was closed for moderation or for their request; the Privacy Notice says only “close your account” (`quotevote-frontend/src/app/privacy/page.tsx:590`). The reply must therefore not describe the account as deleted. Suggested wording for the completion reply, ⟨to confirm with the Privacy Notice owner⟩: the account is closed and can no longer sign in; the following was removed (verified); the following remains, and why (see the table above, limited to what applies to the member); backups, logs and moderation records may keep some data for the reasons given in the Privacy Notice (`quotevote-frontend/src/app/privacy/page.tsx:493-561`). Whether the live wording “we will … close your account, and confirm by email what was deleted and what remains” (`:590`) is accurate for what the tools do today is for the Privacy Notice owner and the founder to decide; this issue authorizes no change to the live copy.

---

## State Machine

The states below are the 📐 Stage B design. None of them exists on [main]; the 🔧 manual process above has only the case statuses `open` / `escalated` / `completed` in the restricted request log.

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

Per #576's 2026-12-25 launch-scope update this track is **out of release and implementation scope**, and the earlier conditional proposal is historical context. The states below are kept as that historical context and as the record of what stays blocked; they are not authorized today.

```
quarantine_blocked (DO NOT IMPLEMENT / out of release and implementation scope — current state)
        │  No implementation, additional retention, or activation until:
        │  the launch-scope update is changed by the founder, and then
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
| `quarantine_isolated` | Historical conditional proposal. Future state only after the scope change and all legal/engineering/disclosure/production gates: item-level restricted copy created from the trusted content-deletion event; not discoverable through ordinary APIs/feeds/search/exports/analytics/routine moderation. |
| `quarantine_access_review` | Historical conditional proposal. Future restricted access only after a designated reviewer records a specific credible serious-misconduct concern, identifies item(s)/necessary context and logs identity, purpose, access and outcome. |
| `quarantine_purge_pending` / `quarantine_purged` | Explicit unfinished vs verified purge states; expiry at the original item-level deadline or earlier, never reset by later events. |
| `quarantine_overlap_earliest_expiry` | Future overlap rule: earliest applicable ordinary expiry governs unless a separately documented lawful exception justifies different treatment; windows are never pooled into extra retention. |

---

## Runbook Steps

Steps 0 to 8 describe the future **self-service** flow and are 📐 except where a [main] or [branch-prerequisite] fact is cited. For requests arriving today, follow [Today's Manual Process (v2.0)](#todays-manual-process-v20) and [Tools Available on `main` Today](#tools-available-on-main-today).

### Step 0 — Preflight checks 🔧/📐

Before any job is accepted (all 📐 except where noted):

1. Session is authenticated; target account resolved **only** from trusted authentication context—never a client-supplied target ID. [main] Hydration derives `context.user`/`userId` from the verified Bearer token (`quotevote-backend/app/context.ts:39-70,118-153`); the self-service flow must bind issuance and redemption to `context.userId` plus the job record. In today's manual process the target account is the one the verified requester owns; the operator resolves the account id in a trusted staff view and never takes it from the email alone.
2. Account is `active` and has no existing deletion job. **Target design (D1/D2):** moderation `disabled` is **not** to be reused as a deletion marker. **What [main] does instead:** `AccountStatus` has only `active`, `disabled`, `suspended`, `pending` (`quotevote-backend/prisma/schema/enums.prisma:3-8`) and Mongoose has only `active`/`disabled` (`quotevote-backend/app/data/models/User.ts:33-37`), so in 2.0 a closed account is `disabled`. Since #978, sign-in tells a disabled account “This account is closed. If you think this is a mistake, email admin@quote.vote.” and does so only after the password matches (`quotevote-backend/app/data/utils/authentication.ts:272-286`; code comment `:279-280`: accounts are closed “for moderation and on deletion requests”); `disableUser` is the only administrative way on `main` to close an account, and it is what the runbook uses for an emailed request. It writes only `accountStatus: 'disabled'` plus a `user_disabled` staff-log row (`quotevote-backend/app/data/resolvers/userResolver.ts:1288-1323`). The state therefore cannot say whether a closure was for moderation or a deletion request, and `enableUser` can undo it (`:1325-1355`). See [Tools Available on `main` Today](#tools-available-on-main-today). [branch-prerequisite] adds `deletion_in_progress` only on the issue-818 branch (`issue-818 branch:quotevote-backend/prisma/schema/enums.prisma:3-9`), refuses sign-in for it after the password match, and is not on main. A standard verified self-service request proceeds without discretionary administrator approval (D2).
3. Current email ownership is verified. [main] `emailVerified` defaults to `false` (`quotevote-backend/prisma/schema/user.prisma:26`; `quotevote-backend/app/data/models/User.ts:25`), setup-created admins are written `true` after syntax validation with no inbox challenge (`quotevote-backend/app/setup/instanceSetup.ts:22-36,58-69`), invite completion does not set the flag (`quotevote-backend/app/data/resolvers/userInviteResolver.ts:919-939`), and email changes are refused (`quotevote-backend/app/data/resolvers/userResolver.ts:834-844`). [branch-prerequisite] sets `emailVerified` after address-bound invite completion and clears it on email change (`issue-818 branch:quotevote-backend/app/data/resolvers/userInviteResolver.ts:877,925-930`; `issue-818 branch:quotevote-backend/app/data/resolvers/userResolver.ts:837-888`), but is not on main. On either baseline the flag alone is insufficient for setup-created admins, legacy/provenance-unknown accounts, and addresses without current verification evidence; those require a current-address verification challenge before deletion or export delivery (Deliverable 2 §1.3 and §6.3).
4. Pending-report scan is available. [main] `reportUser` has a runtime write path deriving the reporter from context and creating a pending `UserReport` (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`; model `quotevote-backend/prisma/schema/social.prisma:80-101` ✅); the D7 isolation/screening/qualification/purge workflow is still 📐 and quarantine is DO NOT IMPLEMENT.
5. Deletion issuance rate limits and fail-closed/degraded-mode policy are available. [main] rate limiting exists but fails open on database error (`quotevote-backend/app/data/utils/rateLimiter.ts:107-116`).
6. Trusted server UTC clock and immutable `authorizedAt` capture are available for redemption, so D7 deadlines can be computed without relying on JWT `iat`, client time, or verified completion.
7. Reliable job/token/ledger storage, restricted evidence store and audit/expiry mechanism are available for any pending report. If they are not, acceptance fails closed rather than entering an undocumented hold.
8. Legacy `SolidConnection` records (if any) remain a Deliverable 1 production-data question. [main] has no live Solid runtime/model (`quotevote-backend/app/data/models/index.ts:4-26`; no `SolidConnection` in `quotevote-backend/prisma/schema/`), so no live disconnect preflight exists; Solid is deferred to v2.1.
9. [main] settings “Delete account” button is present but disabled and sends nothing (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`); no self-service deletion mutation exists to accept yet. 🔧 Until then, requests arrive by email as described in [Today's Manual Process (v2.0)](#todays-manual-process-v20).

### Step 1 — Fresh authentication + informed consequence disclosure 📐

- Require `currentPassword` in the deletion request and compare it with the stored hash using the [main] `confirmCurrentPassword` pattern (`quotevote-backend/app/data/resolvers/userResolver.ts:165-188`). Access-token renewal is not credential presentation: [main] refresh rechecks user existence, status and password fingerprint but never compares the current password (`quotevote-backend/app/data/utils/authentication.ts:421-472`).
- Present the material and irreversible consequences: what is removed; what survives (“Deleted member” public contributions, independent quotations, aggregate votes, recipient-held DMs); the absence of a recovery period; the actual implemented scope of restricted retention (including that quarantine is **not implemented**); backup/processor limitations (D2/D8/D7 amendment).
- Offer the member the opportunity to delete eligible own posts, public post-chat messages and votes before closing the account (D2). [main] single-content soft-delete operations exist (`quotevote-backend/app/data/resolvers/postsResolver.ts:575-620`; `quotevote-backend/app/data/resolvers/chatResolver.ts:431-457`; `quotevote-backend/app/data/resolvers/voteResolver.ts:476-534`), but no account-closing workflow exists. 🔧 In today's manual process this is offered in the reply before closure where the member can still act, and where the tools allow it.
- Record the disclosure version, actor/context identity and explicit confirmation in a reliably persisted job record before issuing a link. Apply per-account/email and guarded IP rate limits with generic errors (Deliverable 2 §1.4).
- Do not make deletion conditional on accepting revised Terms; rights paths stay available outside the Terms gate (Deliverable 2 §1.7a).

### Step 2 — Email authorization link 📐

- Send a **single-use, account/action-bound** token to the currently verified address, expiring after **30 minutes**. [main] reset and invite links are limited-purpose precedents (`quotevote-backend/app/data/utils/authentication.ts:29-178`), and [main] `verifyToken` rejects invite/reset/refresh token types (`:481-501`); a new deletion type and DB-backed record are still required.
- Store a server-side job/token generation and only a keyed hash or equivalent verifier. JWT claims may include `account_deletion`, `jobId`, `userId`, `generation`, and `jti`; the DB record decides currency and redemption. The deletion token uses only its own verifier and must never authorize GraphQL/WebSocket sessions, `/auth/refresh`, password reset, invite signup, or export downloads.
- Resend repeats Step 1 (fresh `currentPassword`) and atomically increments generation/replaces the token hash while `state = email_pending`. Old generations and token hashes fail. A timestamp-only `iat` comparison is insufficient.
- Opening the link is a **read-only confirmation-page load**. Email scanners, previews, and crawlers must not consume the token or authorize deletion. Only the member's explicit JSON non-GET confirmation through the existing Apollo preflight/CORS boundary redeems it (Deliverable 2 §1.5; `quotevote-backend/app/apolloServer.ts:21-39`; `quotevote-backend/__tests__/integration/csrf.integration.test.ts:32-112`).
- [main] the Next.js route-session parser currently checks signature/expiry without an access-token-type allowlist (`quotevote-frontend/src/lib/auth/jwtSession.ts:121-149`); any future deletion token must be explicitly rejected there as well as by backend `verifyToken`.
- Delivery failure leaves the job `email_pending` with retry/backoff; no data has changed. Cancellation remains available only before redemption.
- 🔧 **Today's stand-in:** the request email is expected to come from the address on the account (`quotevote-frontend/src/app/privacy/page.tsx:585-590`). It is not a single-use link and does not by itself prove ownership when the sender cannot use the account address, which is why the checklist has a separate ownership-confirmation step.

### Step 3 — Explicit redemption + immediate irreversible revocation/deletion initiation 📐

On the member's explicit JSON non-GET confirmation:

1. In **one atomic conditional transition**, verify token type, job/user binding, generation, token hash, expiry, and `state = email_pending`; consume the token; set `accountStatus = deletion_in_progress`; and record immutable trusted server UTC `authorizedAt`. Exactly one concurrent request wins.
2. Persist the redemption, `authorizedAt`, state transition and initial ledger entry in the same atomic unit, failing closed. There must be no “token used but account active”, “account blocked without ledger”, or “authorization recorded without trusted timestamp” partial state. D7 clocks are anchored to this `authorizedAt`, not to later completion.
3. Revoke access immediately: reject new HTTP, refresh, password-reset and subscription authentication because only `active` accounts are usable. [main] enforces this only for `disabled` (`quotevote-backend/app/data/utils/authentication.ts:272-286,446-448`; `quotevote-backend/app/context.ts:124-126`; `quotevote-backend/app/subscriptions.ts:95-127`); [branch-prerequisite] generalizes rejection to every present non-active status (`issue-818 branch:quotevote-backend/app/data/utils/authentication.ts:272-289,431-477`; `issue-818 branch:quotevote-backend/app/context.ts:124-127`; `issue-818 branch:quotevote-backend/app/subscriptions.ts:95-137`) but is not on main and is pending separate implementation review. 🔧 **Today's stand-in:** the manual process revokes access by setting `disabled` (see [Tools Available on `main` Today](#tools-available-on-main-today)). That is enforced at the next request, refresh and subscribe, and the member is told the account is closed only after the password matches; live sockets close within about 60 seconds. In-flight work and already-issued tokens are not fenced (item 5).
4. Close existing WebSocket connections and define fail-closed or equivalent revocation reconciliation. [main] `watchSession` rechecks account status every 60 seconds (`quotevote-backend/app/data/utils/wsSession.ts:25,65-77`) but **leaves the connection open when lookup fails**, until a later successful check or the independent JWT-expiry timer (normally up to the remaining 15-minute access-token life; `quotevote-backend/app/data/utils/wsSession.ts:56-77`; `quotevote-backend/app/data/utils/authentication.ts:262`). The guard also has no socket registry/redemption-triggered close. Active close and fail-closed/reconciled behavior remain 📐.
5. Fence new member writes with the deletion job/status generation and drain or bound already-running operations before destructive work. Current status hydration affects new requests only; already-running resolvers/subscriptions are not cancelled by a later status write (Deliverable 2 §1.1a, §1.7; 📐 fencing/draining).
6. No staff mutation may cancel or overwrite deletion. [main] `disableUser` writes `disabled` and `enableUser` writes `active` without a previous-status or deletion-state predicate (`quotevote-backend/app/data/resolvers/userResolver.ts:1288-1355`). [branch-prerequisite] makes both staff writes conditional: `disableUser` refuses `deletion_in_progress` and `enableUser` permits only `disabled → active` (`issue-818 branch:quotevote-backend/app/data/resolvers/userResolver.ts:1315-1414`), but that is not main behavior. 🔧 **Gap that applies to today's manual process:** in 2.0 an account closed on a deletion request is `disabled`, not `deletion_in_progress`, so the [main] `enableUser` (or [branch-prerequisite]'s `disabled → active`) can reopen it and the state records no reason for the closure, so the account sign-in message says only that the account is closed (`quotevote-backend/app/data/utils/authentication.ts:283`). Nothing on either baseline prevents this; only procedure does (an operator never reopens an account closed on a deletion request without a recorded correction, and the staff log records any reopen as `user_enabled`; D1/D2 gap raised as open question 986-Q1 on #986 and noted on #985).
7. Keep backend status enforcement authoritative even if an unexpired `qv-token` still passes the Next.js proxy's route check. The proxy renews only `qv-token` from `qv-refresh` (`quotevote-frontend/src/proxy.ts:40-49`) while browser renewal rewrites stored tokens/cookies (`quotevote-frontend/src/lib/auth/session.ts:45-95`). Immediately after confirmed redemption, use shared comprehensive cleanup—not inline handlers that remove only `localStorage['token']` (`quotevote-frontend/src/components/CustomButtons/SettingsIconButton.tsx:30-39`; `quotevote-frontend/src/components/Sidebar/Sidebar.tsx:90-100`; `quotevote-frontend/src/components/settings/SettingsContent.tsx:252-260`)—to remove both stored tokens and expire both cookies as best-effort hygiene. The shared helper exists (`quotevote-frontend/src/lib/auth.ts:59-67`), but revocation and completion never depend on cleanup in every browser/device; ordinary logout paths should be consolidated separately.
8. Enter `in_progress` immediately and begin ordinary per-domain work; if pending incident reports exist, the parallel D7 evidence track starts from the same immutable `authorizedAt`. Do not introduce a voluntary grace or recovery period.

### Step 4 — Parallel moderation-evidence processing (conditional) 📐/🔧

- If an unresolved incident-specific report exists at valid deletion authorization, isolate **only** the reported incident and minimum necessary context while Step 5 proceeds immediately. Ordinary account deletion is never paused by an evidence hold; there is no account-wide 30-day hold.
- **Scope (#576, 2026-12-25 launch-scope update):** for future design, the 14-day screening window and the 30-day maximum apply only to **credible reports of serious misconduct or safety issues**; retain only the specific reported item and necessary context, restrict access, and remove the evidence when review ends, subject to any applicable legal requirement. These limits are design criteria until they are enforceable and verified. The wording below is the 2026-12-16 amended D7 direction read in that scope.
- **Preliminary screening:** at most **14 elapsed days (14 × 24 hours) from `authorizedAt`**, using a trusted server UTC deadline. Only a designated moderator/administrator with explicit moderation permissions may qualify a credible safety concern or credible serious/material suspected Terms violation, recording reviewer identity, timestamp and written incident-specific justification. A report is an allegation; report volume or minor violations are insufficient. Preserve distinctions among allegations, evidence, preliminary findings, final findings and actions.
- **If unqualified or unreviewed at day 14:** the isolated copy expires automatically at the deadline absent a separately documented lawful obligation or applicable lawful exception; erase earlier when no justified necessity remains. A report alone does not convert the record into a 30-day qualified hold.
- **If affirmatively qualified:** retain only the narrowly scoped evidence for a maximum of **30 elapsed days (30 × 24 hours) from the same `authorizedAt`**, inclusive of the 14-day preliminary period. Erase automatically at the cap even when moderation is backlogged, and earlier when the justified investigation concludes. Record a verified purge event in the ledger.
- **Longer retention:** only a separately documented lawful exception with specifically scoped evidence, designated approval, access controls and its own expiration/review/termination rule. Retries, delayed completion, partial failures, late reports, moderator reopening and backup restoration never reset or extend either clock.
- If there are no pending incident reports at `authorizedAt`, no evidence track is created and no delay is added.
- **Quarantine is not part of this step:** per #576's 2026-12-25 launch-scope update, quarantine of member-deleted content is out of release and implementation scope and the earlier conditional proposal is historical context (DO NOT IMPLEMENT; see “Moderation-Retention Timing (D7)” below).
- 🔧 **Today:** nothing in this step is implemented on [main]. Reports filed against an account (`userreports`) and bot reports (`botreports`) are not touched by `disableUser` (`quotevote-backend/prisma/schema/social.prisma:80-119`). The Privacy Notice says moderation reports and enforcement records are “held for legitimate review, safety and legal purposes with access restrictions and retention periods appropriate to the particular record and applicable law” (`quotevote-frontend/src/app/privacy/page.tsx:540-543`). The manual reply states that these records remain and why; it does not promise a purge date.

### Step 5 — Per-domain ordinary deletion 📐

Execute the checkpoint ledger below. Each operation is state-achieving and idempotent. D7 evidence isolation/retention is a parallel exception track, not a prerequisite for unrelated operations. [main] contains some manual per-domain helpers—including the #944 reputation/invitation erasure utility and the staff content soft-deletes—and no account-wide orchestrator (see ledger rows 7, 9, 10, 17 and 20 and implementation status). 🔧 What can be done today is listed in [Tools Available on `main` Today](#tools-available-on-main-today); for every ledger row marked “no tool”, the manual reply must say the record remains.

### Step 6 — Independent verification sweep 📐

- Re-run every ledger verification query as a final pass; all required invariants must hold simultaneously.
- Cross-store checks: surviving public contributions display “Deleted member” (D3); unwithdrawn aggregate vote totals unchanged (D3); DM rooms read-only with recipient history retained (D5); deleted-post chats read-only while own-message deletion and vote withdrawal remain possible (D4); deleted individual post-chat messages leave in-place tombstones (D4); incoming/outgoing Buddy/Follow/Block edges and pending requests removed (D6); username reserved and old URLs inert (D9); no query path reattaches the deleted identity (D9).
- Verify retained-record outcomes: ordinary data removed; eligible D7 evidence isolated with narrow scope and original-deadline expiry anchored to `authorizedAt`; unqualified/unreviewed evidence purged by day 14 when due; qualified evidence capped at day 30 inclusive and earlier when purpose ends; any longer retention has a documented lawful exception with scope/approval/access/termination; no undocumented indefinite hold exists; no quarantine data exists or is claimed while blocked.
- Verify trusted timestamps/deadlines survive resume, retry, crash recovery and restore checks; an overdue/unverified evidence purge is an explicit unfinished state that withholds `completed`.

### Step 7 — Terminal record + completed transition 📐

- User record: hard delete (with `username` moved to a reservation record, D9) or replace with a minimal tombstone — **open decision O3**; [main] required Prisma relations (`quotevote-backend/prisma/schema/post.prisma:35,76,102,127`; `quotevote-backend/prisma/schema/messaging.prisma:13,32`) make the sentinel/nullable schema choice explicit.
- Preserve the job ledger as completion evidence, then handle it under the approved retention schedule.
- Transition to `completed` only after every required active-system operation and appropriate retained-record outcome passes verification. Receipt delivery is not part of this predicate, and an `in_progress`, `failed`, or evidence-purge-pending state is never `completed`.
- 🔧 **Today's stand-in:** the manual case is recorded as `completed` only after the operator has verified the outcome (the closed state, the staff-log row, the utility counts if it was run) and sent the completion email. If any requested step could not be done, the case is `escalated` or stays `open`, and the reply says so.

### Step 8 — Independent completion receipt 📐

- Only after `completed`, start a separate `receipt_pending` job to the former verified address using minimized, separately justified post-deletion email processing (O8).
- [main] SendGrid transport exists and current logging redacts recipient addresses and provider errors (`quotevote-backend/app/data/utils/send-grid-mail.ts:91-125,225-267`); historical logs and provider-side retention remain unverified (O7). The receipt job/status does not exist yet.
- Assemble receipt content only from verified ledger outcomes: what was removed; surviving “Deleted member” contributions, independent quotations, aggregate votes and recipient-held DMs; lawful restricted-evidence scope and purge timing; the actual implemented scope (never claim quarantine retention/erasure while blocked); and backup/processor limitations without claiming universal instantaneous erasure or purged isolated backups.
- Delivery success sets `receipt_status = sent`; failure sets/retains `delivery_failed` with independent retry/alert. Neither changes `deletion_status = completed` and neither restores data.
- 🔧 **Today's stand-in:** the operator writes the completion email by hand from the case record. It confirms what was deleted (what was actually removed, verified) and what remains and why; it gives no purge date for backups, logs or moderation records that has not been verified; and it is sent within 30 days of receipt unless an interim reason and expected finish date were given first (`quotevote-frontend/src/app/privacy/page.tsx:585-591,623,632`).

---

## Access-Revocation Ordering

Verified session findings force a specific ordering and a qualified guarantee:

1. **Revoke before cleanup:** a half-deleted account must not accept new work. The [proposed] `deletion_in_progress` state—not moderation `disabled`—blocks future authentication while cleanup runs. [main] lacks the state; [branch-prerequisite] has only the enum/gates pending separate implementation review. 🔧 Today the operator revokes access first by closing the account (step 1 of the explicit order), then works on a closed account.
2. **Fence and drain before destructive steps:** current status hydration affects new requests only. An already-running resolver/export/subscription task is not cancelled by a later status write. Stage B must fence writes with job/status generation and drain or bound old work; otherwise “inert throughout” is not proven.
3. **Close sockets actively and reconcile failures:** the [main] guard normally rechecks every 60 seconds but leaves a connection open when account lookup fails, until a later successful check or the independent JWT-expiry timer—normally up to the remaining 15-minute access-token life (`quotevote-backend/app/data/utils/wsSession.ts:25,56-77`; `quotevote-backend/app/data/utils/authentication.ts:262`). That bounded delay still violates prompt D2 revocation. Redemption must actively close the member's sockets and define fail-closed or equivalent revocation reconciliation rather than relying on expiry.
4. **Remove the user record last:** [main] context hydration requires the user row (`quotevote-backend/app/context.ts:39-70,118-153`), but early removal would complicate dependent cleanup and verification. Blocking first and terminal record handling last keeps retries resumable.
5. **Do not overclaim current behavior:** [main] `disabled` enforcement is a useful precedent and is the state 2.0 uses to close accounts on deletion requests, not proof that deletion revocation, in-flight fencing, or absolute WebSocket termination is implemented. Backend token/status checks remain authoritative; proxy redirects and browser cleanup are not distributed revocation. [branch-prerequisite] deletion-state gates remain isolated prerequisites, not deployed behavior or Stage B authorization.

---

## Per-Domain Operation Ledger

Each row describes the desired state, safe retry semantics, and verification. All operations are 📐 unless marked. Legacy models (⚠️) need the relevant founder/inventory decision before inclusion. The “Policy” column maps the row to D1–D9.

| # | Policy | Domain | Operation (state-achieving) | Idempotency | Verification |
|---|---|---|---|---|---|
| 1 | D1, D2, D8 | Credentials/sessions | `deletion_in_progress` + non-active auth denial + active socket close + write fence/drain + immutable `authorizedAt` | conditional transition; re-run no-op | sign-in/refresh/context/WS denied; no pre-redemption write can commit; original clock preserved. 🔧 today: `disabled` via `disableUser` denies sign-in, refresh, API and subscribe ([Tools Available on `main` Today](#tools-available-on-main-today)) |
| 2 | D2, D3, D5, D6 | User profile | Clear PII fields (email, name, bio, location, website, companyName, avatar) — exact form O3 (`quotevote-backend/prisma/schema/user.prisma:4-41`) | re-run no-op | no PII fields remain except separately justified receipt/evidence records. 🔧 today: **no tool clears profile fields** (`disableUser` writes only `accountStatus`, `quotevote-backend/app/data/resolvers/userResolver.ts:1316-1320`) |
| 3 | D6 | BuddyRelationship | Remove incoming/outgoing rows; cancel pending (`quotevote-backend/prisma/schema/social.prisma:25-41`) | `deleteMany` by OR | count = 0. 🔧 today: **no staff or account-level tool**; `removeBuddy`/`declineBuddy` act for the signed-in member only (`quotevote-backend/app/data/resolvers/buddyResolver.ts:193-214`) |
| 4 | D6 | UserBlock | Remove rows on either side (`quotevote-backend/prisma/schema/social.prisma:43-55`) | `deleteMany` | count = 0. 🔧 today: **no staff or account-level tool**; `unblockUser` removes one block made by the signed-in member (`quotevote-backend/app/data/resolvers/userBlockResolver.ts:57-66`) |
| 5 | D6 | Roster ⚠️ | Remove legacy rows or complete prerequisite retirement/backfill decision (O4); model remains (`quotevote-backend/prisma/schema/social.prisma:3-23`), no runtime resolver on [main] | `deleteMany` | count = 0; no stale UI/API result. 🔧 today: **no tool** |
| 6 | D6 | Denormalized social graph | Remove user from `followingIds`/`followerIds`/`blockedUserIds` (`quotevote-backend/prisma/schema/user.prisma:33-35`) | array pull | no occurrence. 🔧 today: **no tool** |
| 7 | D3, D4 | Post | Attribution → “Deleted member”; aggregate counts untouched; soft-delete flag remains (`quotevote-backend/prisma/schema/post.prisma:3-57`; individual `deletePost` exists `quotevote-backend/app/data/resolvers/postsResolver.ts:575-620`) | conditional `updateMany` | no original identity; totals preserved. 🔧 today: **nothing reattributes a post**; `deletePost` can soft-delete single posts (admins any post; moderators a reported post whose author isn't staff, logged as `content_removed`; `quotevote-backend/app/data/resolvers/postsResolver.ts:50-70,600-614`), which hides the text from ordinary view but keeps the record and its author link |
| 8 | D3, D4 | Comment, Quote | Attribution → “Deleted member”; deleted flags retained per D4 (`quotevote-backend/prisma/schema/post.prisma:60-109`) | same | same. 🔧 today: **nothing reattributes**; admins can soft-delete single comments and quotes (`quotevote-backend/app/data/resolvers/commentResolver.ts:176-193`; `quotevote-backend/app/data/resolvers/quoteResolver.ts:154-171`) |
| 9 | D3, D6 | Votes | Sever voter-to-account attribution without a stable deleted-voter pseudonym; existing single `deleteVote` adjusts only explicit withdrawal (`quotevote-backend/app/data/resolvers/voteResolver.ts:476-534`); schema `quotevote-backend/prisma/schema/post.prisma:111-134` | per D3 schema decision | no reconstructable history; unwithdrawn totals preserved; withdrawn votes not resurrected. 🔧 today: **no account-level step**; votes, vote logs and `votedBy` entries stay |
| 10 | D3, D4, D5 | Message | Attribution → “Deleted member”; recipient DM history retained; public post-chat tombstones (`quotevote-backend/prisma/schema/messaging.prisma:14-41`; `deleteMessage` `quotevote-backend/app/data/resolvers/chatResolver.ts:434-457`) | `updateMany` | messages render neutral attribution; DM delete still forbidden (`quotevote-backend/app/data/resolvers/chatResolver.ts:440`). 🔧 today: **nothing reattributes**; `deleteMessage` covers the author's own post-chat messages only (`:436-442`; direct messages can't be deleted, `:439`) |
| 11 | D4, D5 | MessageRoom | DM rooms read-only; remove departed participant access; sanitize `lastSeenMessages` (`quotevote-backend/prisma/schema/messaging.prisma:58-83`) | flag + array pull | sends rejected in mutation/subscription paths. 🔧 today: **no tool**; rooms and participant lists stay |
| 12 | D5 | Message receipts | Remove user from `readBy`/`readByDetailed`/`deliveredTo` as policy requires (`quotevote-backend/prisma/schema/messaging.prisma:23-25`) | array pull | no occurrence; visibility handling does not replace storage cleanup. 🔧 today: **no tool**; `quotevote-backend/app/data/utils/postChatReads.ts:1-7` records no per-message reads in post chats since #943, so only older rows remain there |
| 13 | D4 | Deleted-post chat | Rooms of posts this user deleted become read-only; existing `deleteMessage` permits author deletion on a closed post (`quotevote-backend/app/data/resolvers/chatResolver.ts:437-441`) | flag | new engagement rejected; own old-message deletion/vote withdrawal still follows D4 |
| 14 | D6 | Notifications | Delete or disassociate rows for/by user (`quotevote-backend/prisma/schema/messaging.prisma:85-108`) | delete/update | no prohibited identity/content preview remains. 🔧 today: **no tool**; only the signed-in member can mark their own notifications read or set them `deleted` (`quotevote-backend/app/data/resolvers/notificationResolver.ts:161-165,178-203`) |
| 15 | D3, D6 | Activity | Delete or disassociate rows (`quotevote-backend/prisma/schema/activity.prisma:3-23`) | delete/update | no prohibited identity reference remains. 🔧 today: **no tool**; rows stay in the database |
| 16 | D5 | Presence / Typing | Hard-delete rows (`quotevote-backend/prisma/schema/realtime.prisma:11-45`) | `deleteMany` | count = 0. 🔧 today: **no tool**; typing rows carry an `expiresAt` written on each change (`prisma/schema/realtime.prisma:27`; `quotevote-backend/app/data/resolvers/typingResolver.ts:100-108`) but their removal depends on the TTL index actually existing (see `docs/backend/model-indexes.md`); presence rows are not removed on closure |
| 17 | D3, D6 | UserReputation ⚠️/✅ manual | [main] #944 operator utility deletes stored old/new score rows and embedded score and refreshes inviters (`quotevote-backend/app/data/utils/reputationErasure.ts:1-23,76-205`; `scripts/erase-account-reputation.ts:1-12`; usage header `:3-11`) — 🔧 available today as step 3–5 of the explicit order (backup, dry run, write, record counts); still verify terminal profile/on-the-fly calculation path (`quotevote-backend/app/data/resolvers/utils/reputation.ts:422-435`; `quotevote-backend/app/data/resolvers/userResolver.ts:1360-1365`) per O3/O5; wiring into job pending | re-run matches only remaining links; dry-run default | required score/record outcome verified (counts only); no reconstructable score returned |
| 18 | D2, D8 | TermsAcceptance | Retain-disassociated or delete — legal decision O1 (`quotevote-backend/prisma/schema/user.prisma:81-93`) | per decision | outcome documented in receipt. 🔧 today: rows stay; the Privacy Notice says they are retained (`quotevote-frontend/src/app/privacy/page.tsx:546-549,623`) |
| 19 | D3, D8 | VoteLog ⚠️ | Delete (recommended) or retain-disassociated — O2 (`quotevote-backend/prisma/schema/post.prisma:136-159`) | per decision | required outcome verified. 🔧 today: rows stay |
| 20 | D6, D9 | UserInvite | Disassociate `invitedById` and `acceptedById`; clear email; cancel pending; recompute affected inviters; [main] `acceptedById` captured at signup (`quotevote-backend/app/data/resolvers/userInviteResolver.ts:910-917`) and #944 operator utility implements the erasure (`quotevote-backend/app/data/utils/reputationErasure.ts:76-205`); job wiring pending (#944 open) | operator utility is re-runnable; dry-run default | no live invite references identity; residual invitation statistics documented. 🔧 today: done by the #944 utility, the same run as row 17 |
| 21 | D7 | BotReport | Apply incident-specific D7 screening; process non-held rows (`quotevote-backend/prisma/schema/social.prisma:103-119`) | per D7 | retained/purged outcome verified. 🔧 today: rows stay |
| 22 | D7 | UserReport | [main] runtime write path exists ✅ (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`; `quotevote-backend/prisma/schema/social.prisma:80-101`); add incident binding, restricted isolation, qualification, 14/30-day authorizedAt clocks, lawful exception and purge 📐 | per D7 | only eligible evidence retained; expiry/audit/restore verified. 🔧 today: rows stay |
| 23 | D2, D9 | Legacy SolidConnection ⚠️ | No live v2.0 disconnect; inventory any legacy rows and apply approved outcome | per inventory decision | production presence verified by authorized inventory; no unsupported absence claim |
| 24 | D1, D3, D9 | UserRecord / identifiers | Reserve username (`quotevote-backend/prisma/schema/user.prisma:5-6`); release email only for fresh-verified new identity; old URLs inert | insert-once reservation | username rejected for reuse; no historic reattachment. 🔧 today: the record stays with username and email in place (so they are not reusable), the profile page shows “Invalid user” (`quotevote-backend/app/data/resolvers/userResolver.ts:313`) and nothing is reserved as such |
| 25 | D5 | Legacy DirectMessage ⚠️ | Confirm authorized production inventory, then apply approved schema/data outcome (`quotevote-backend/prisma/schema/messaging.prisma:43-56`; no runtime resolver on main) | n/a | empty/dropped/retained outcome explicitly verified |
| 26 | D7 gated | Author-deleted public text quarantine | **DO NOT IMPLEMENT; out of release and implementation scope (#576, 2026-12-25 launch-scope update).** No retention/isolation of author-deleted public text (`quotevote-backend/prisma/schema/post.prisma:29,69,95`; `quotevote-backend/prisma/schema/messaging.prisma:26`) until the scope change and legal/engineering/disclosure/production gates; if ever approved: item-level max 30 × 24h from trusted content-deletion event, never account deletion, restricted credible-report-only access with audit, excludes whole account/credentials/profiles/social graph/voter history/DMs | n/a while blocked | `quarantine_blocked` verified; no extra data retained; no production switch |

Prisma-relation constraint (📋): required relations on Post/Comment/Quote/Vote/Message/etc. mean “Deleted member” attribution requires either a sentinel or nullable relations — an explicit O3 schema decision, not a runtime-only change (`quotevote-backend/prisma/schema/post.prisma:35,76,102,127`; `quotevote-backend/prisma/schema/messaging.prisma:13,32`). None of these relations declares a cascade delete (`onDelete` does not appear in `quotevote-backend/prisma/schema/`), so even a direct removal of the user record would leave the dependent rows in place.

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
| WS status lookup repeatedly fails | Guard error/reconciliation check | Active close plus fail-closed or equivalent revocation reconciliation; do not claim ≤60 s termination or rely on independent JWT-expiry backstop (`quotevote-backend/app/data/utils/wsSession.ts:56-77`) | No socket access retained until token expiry; prompt revocation required |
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

### Operator runbook — manual (🔧 today) until Stage B

**Today, with the tools on `main`** (details and evidence in [Tools Available on `main` Today](#tools-available-on-main-today); procedure in [Today's Manual Process (v2.0)](#todays-manual-process-v20)):

1. **Close** the account with the administrative closure the available tools provide: `disableUser`, which sets `disabled` and writes a `user_disabled` staff-log row. It refuses admin accounts, and `enableUser` can undo it.
2. **Take a backup** before any deletion step, with the repository's backup script (`docs/deployment.md`, “Backups and restore”; usage header of `quotevote-backend/scripts/db-backup.ts`). Never restore over the live database.
3. **Dry run** the #944 reputation/invitation utility (`quotevote-backend/scripts/erase-account-reputation.ts`, usage header `:3-11`; dry run unless its write flag is given). It changes nothing and prints counts only.
4. **Write:** run the same utility with its write flag.
5. **Record the counts** from both runs in the restricted case log, verify the outcome, and record what was removed, what remains and why. Reply to the member within 30 days of receipt (while the case is open: the reason and the expected finish date; at completion: confirmation of what was deleted and what remains, limited to what the tools could verify), and escalate any step the tools or permissions cannot complete.

No executable production deletion commands are prescribed in this document: the scripts are named and the reader is pointed at their own usage headers.

**On a `failed` alert (📐 Stage B):** read the ledger; locate the failed verification; classify transient vs integrity/evidence/timestamp issue; resume transient work; investigate integrity issues without reactivating the account; verify D7 deadlines against the original `authorizedAt` (never restart or recompute from now); confirm no unapproved quarantine retention exists; rerun the final sweep; transition to `completed` only when every predicate passes. Operator actions themselves are appended reliably to the restricted audit record. The #944 reputation/invitation utility is an operator-only, dry-run-by-default tool on [main] that is still pending integration into the Stage B ledger (`quotevote-backend/scripts/erase-account-reputation.ts:1-12`).

---

## Moderation-Retention Timing (D7, 2026-12-16 Amendment)

The founder-approved **2026-12-16 D7 amendment** governs this document and supersedes all earlier D7 timing or timezone formulations. The approved 14-day and 30-day numbers are organizational policy choices, not GDPR statutory deadlines; legal review remains required. **Scope (#576, 2026-12-25 launch-scope update):** these windows are future design criteria. For v2.0 they are limited to credible reports of serious misconduct or safety issues and apply only once they are enforceable and verified; today nothing on [main] implements them, and the manual process above does not use them to delay a reply or a closure.

### Authorization timestamp versus verified completion

- **Valid deletion authorization** is the member's explicit activation/redeeming of the valid single-use email link (Step 3). At that atomic transition the server records an immutable trusted server UTC timestamp **`authorizedAt`**. It is never the request time, token issuance time, link-delivery time, scanner GET time, client time, JWT `iat`, or verified completion time.
- **Verified completion** is D8 `completed`: every required active-system operation and appropriate retained-record outcome has passed verification and the final sweep passes. It may occur asynchronously later and has no effect on either D7 clock.
- **Non-resetting clocks:** retries, delayed completion, partial failures, resumed jobs, late reports, moderator reopening and backup restoration must not reset or extend either D7 clock. Deadlines remain `authorizedAt + 14×24h` and `authorizedAt + 30×24h`; restored copies reapply completed deletion and expiry outcomes before becoming available to ordinary application use.
- **Manual process:** there is no `authorizedAt` today. The only date-based commitment is the Privacy Notice's response within 30 days of receipt (`quotevote-frontend/src/app/privacy/page.tsx:590`). The 14/30-day evidence windows must not be used to hold a manual reply or a closure.

### Approved windows from valid deletion authorization

| Track/window | Approved anchor | Maximum and required behavior |
|---|---|---|
| Preliminary incident screening (Window A) | Valid deletion authorization—`authorizedAt`, trusted server UTC | At most **14 elapsed days (14 × 24 hours)**, for credible reports of serious misconduct or safety issues (2026-12-25 launch-scope update). Only the reported incident and minimum necessary context may be isolated. Unqualified/unreviewed evidence expires **automatically at day 14** absent a separately documented legal obligation or applicable lawful exception; erase earlier when no justified necessity remains. A report is only an allegation and does not by itself qualify evidence for the longer window. |
| Qualified incident evidence (Window B) | The **same** valid deletion authorization—immutable `authorizedAt`, trusted server UTC | At most **30 elapsed days (30 × 24 hours)**, **inclusive of the 14-day screening period**. Requires a designated reviewer with explicit moderation permissions and a documented credible safety concern or credible serious/material suspected Terms violation (reviewer identity, timestamp, written incident-specific justification). Must expire automatically at day 30 even if moderation is backlogged; erase earlier when the justified investigation concludes; verified purge event required. |
| Longer retention exception | Separately documented legal obligation or applicable lawful justification | Not an automatic extension. Requires specifically scoped evidence, designated approval, access controls, its own expiration/review criteria and a termination rule. |
| Gated author-deleted public-text quarantine (Window C — **DO NOT IMPLEMENT**) | Trusted server-recorded **content-deletion event**, item-level; **never** subsequent account deletion | Out of release and implementation scope (#576, 2026-12-25 launch-scope update). The earlier conditional proposal, kept here as historical context only: maximum **30 elapsed days (30 × 24 hours)** per item if ever approved. Hidden from ordinary display; restricted access only for a specific credible serious-misconduct report with audit; excludes entire accounts/credentials/profiles/social graph/voter history/DMs; late report/new account deletion/moderator opening investigation never resets; overlaps use earliest applicable ordinary expiry; requires the scope change plus legal and engineering approval gates and updated disclosures. |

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

**Approval state: out of release and implementation scope per #576's 2026-12-25 launch-scope update; the conditional proposal below is historical context. DO NOT implement, retain additional data, or switch on quarantine.** Author-deleted public text continues to follow ordinary deletion/tombstone behavior while `quarantine_blocked` applies. The earlier founder direction of 2026-12-16 said “founder policy direction only” and “blocked until legal and engineering gates are satisfied”; that wording is retained below as the historical record of the gates, and the launch-scope update must be changed before any of them is considered.

- **Gates required before any implementation:** the launch-scope update changed by the founder, and then a data inventory of author-deleted public-text categories actually confirmed in the active system; formal lawful-basis and necessity/proportionality assessment; qualified legal approval covering applicable GDPR/other-law scope, processing lawful basis (Article 6), special-category safeguards/conditions where relevant (Article 9), data minimization/storage limitation (Article 5), erasure/exception handling (Article 17), purpose compatibility and notice/consent requirements, and less intrusive alternatives; verified engineering/security feasibility and storage-cost/access controls; founder approval of the deployable architecture; updated member disclosures in the account-deletion flow, the live Privacy Notice (`/privacy`, published in #970 as `quotevote-frontend/src/app/privacy/page.tsx`, effective December 25, 2026, and applying to existing accounts from January 30, 2027 per #1000) and completion receipt; synthetic tests for day 0/8/15/29/30 boundaries, overlap, concurrent deletion, pending/unreviewed reports, late reports, restores and legally required early removal; and separate production approval.
- **Scope if ever approved:** candidate scope is member-deleted public text (original public posts, public post-chat messages and other author-deleted public text actually confirmed). The exact categories must be justified before implementation. The content disappears from ordinary public display immediately. Quarantined text is **not discoverable** through members' accounts, public/admin feeds, ordinary APIs, search/indexes, routine moderation browsing, exports or analytics. It **excludes** entire accounts, credentials, general profiles, social graphs, voter histories and DMs, except where independently justified under existing D5/D7 incident-evidence policy.
- **Item-level clock:** starts at the trusted server-recorded **content-deletion event**; maximum **30 elapsed days (30 × 24 hours)**, expiring automatically and earlier where required by law or when no purpose remains. **Subsequent account deletion, a late report, or a moderator opening an investigation does not reset this clock.**
- **Restricted access only:** a designated reviewer must record a specific credible concern of serious misconduct, identify the relevant item(s) and necessary context, and log identity, purpose, access and outcome. Broad searches or exploratory browsing of departed members' activity, reporting-volume-based profiling, and internal reputation scores drawn from quarantine are prohibited.
- **No extra retention by default:** while blocked there is no quarantine store, no item-level TTL implementation, and no data may be set aside under this track. Any proposal to implement it requires the gates above and separate authorization; this runbook does not enable it. The live Privacy Notice carries the matching sentence that “Any new incident-evidence retention or quarantine procedure will be reflected here when approved and operational” (`quotevote-frontend/src/app/privacy/page.tsx:542`).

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
- After redemption commits: no cancellation, recovery, `enableUser` reactivation, or staff overwrite (D1). [main] `enableUser` writes `active` without a previous-status/deletion predicate (`quotevote-backend/app/data/resolvers/userResolver.ts:1325-1355`); [branch-prerequisite] conditional staff writes are not on main and pending review. This consequence is disclosed before issuance. 🔧 Today, before the account is closed, the member can withdraw the request by replying to the case email and the case is closed as withdrawn in the restricted log; after closure the account can technically be reopened with `enableUser`, and the runbook relies on procedure and the staff log to keep that from happening for an account closed on a deletion request.

---

## Completion Evidence (D8)

A deletion is **complete** iff:

1. Every required ordinary ledger row is `done` with passing verification and the final sweep passes.
2. Every retained-record outcome is appropriate and verified: eligible D7 evidence has authorized scope, reviewer qualification and expiry anchored to the original immutable `authorizedAt` (day 30 inclusive max, earlier when purpose ends); unqualified/unreviewed evidence is purged at day 14 when due; any longer retention has a documented lawful exception with scope/approval/access/termination; no overdue purge or undocumented indefinite hold exists; no quarantine data exists or is claimed while blocked.
3. Username reservation and inert historical references satisfy D9.
4. The reliable ledger preserves the completion evidence, including the trusted server UTC `authorizedAt`, disclosure version, redemption evidence and per-step verification results; restore/backup outcomes do not silently extend or revive deletion/evidence.

**Not a completion condition:** receipt dispatch or delivery. An `in_progress`, `failed`, evidence-`purge_pending`/overdue state, or blocked quarantine implementation is not `completed`; the quarantine track is not a deletion-completion blocker while it is not implemented. After completion, an independent receipt job states what was removed; surviving “Deleted member” contributions and aggregate votes; independent quotations; recipient-held DMs; lawful restricted evidence and purge timing; TermsAcceptance/VoteLog outcomes per legal decision; actual implemented retention scope; and backup/processor limitations without claiming universal instantaneous erasure. Receipt delivery failure never reverses `completed` and never restores data.

**Manual process (🔧 today).** D8's standard applies to what the operator says: the case may be recorded `completed` only for the steps that were verified, and the completion email says what was removed, what remains and why. Because no tool on [main] removes the account record or most of the rows listed above, a manual case can be “closed and verified” but is **not** a D8-complete deletion of the account. The runbook must not describe it as one, and the reply wording must not promise more than was done.

---

## Privacy Controls

- **Public evidence hygiene:** no real PII, tokens or secrets in public issues/docs/tests; use synthetic data only for verification; operator evidence prints counts/identifiers only as approved. This applies to the manual case too: case references, member addresses, verification artifacts and copies of the correspondence stay in the restricted request log, never in this repository or in an issue.
- **Least privilege and restricted audit:** the deletion ledger, D7 evidence store and access audit are role-restricted, individually logged and periodically auditable. Reviewer identity, trusted timestamp, incident, purpose, access and outcome are recorded; audit failure must not silently authorize restricted access. No permanent cross-account offender tracking is authorized. 🔧 Today the restricted request log plays this role; its location and access list are ⟨to confirm⟩ (see “Confirm before publication”).
- **Token secrecy:** store only a keyed hash/equivalent verifier for deletion tokens; never return raw tokens in GraphQL responses, logs, analytics or referrers; use generic errors; send only to the currently verified address; apply per-account/email and guarded IP rate limits with explicit fail-closed/degraded policy (O7/implementation).
- **Evidence minimization:** only reported material, minimum necessary surrounding context, report reason, relevant timestamps and incident identifiers; exclude unrelated posts, vote history, profiles and private correspondence; DM evidence copies limited to the reported message and essential context; no broad browsing or quarantine profiling while blocked.
- **Logging and processors:** [main] SendGrid logging redacts recipient addresses and provider errors (`quotevote-backend/app/data/utils/send-grid-mail.ts:91-125,225-267`), and the one-time policy-notice sender prints counts and account ids only (`quotevote-backend/scripts/policy-notice.ts:1-13`), but historical local/provider logs and retention remain unverified (O7); avoid tokens, message text and unnecessary identifiers in new deletion/D7 logs; no general per-user operation log exists, and the GraphQL log helpers that would have logged IP addresses have no callers on [main] (`quotevote-backend/app/data/utils/logger.ts:112-177`). The logger writes to the console and to `error.log` and `combined.log` files when file logging is on (`:37-58`), and database errors are logged with their raw message, which can quote an email address from a query (`quotevote-backend/app/data/utils/maskDatabaseErrors.ts:22-38`). The Privacy Notice already says that logs “may include email addresses to which we send account messages” (`quotevote-frontend/src/app/privacy/page.tsx:153`). Staff closures themselves leave a `user_disabled` staff-log row naming actor and target account id (`quotevote-backend/app/data/resolvers/userResolver.ts:1321`).
- **Receipt privacy:** minimize and justify post-deletion email-address processing (O8); state only verified outcomes and actual implemented retention scope; do not expose reporter identities where confidentiality is justified; do not claim purged isolated backups/independent recipients when unverified.
- **Rights and disclosures:** apply erasure/objection/access requests case by case, including earlier elimination of retained copies; disclose the actual implemented restricted-retention scope in the deletion flow, the live Privacy Notice (`/privacy`, `quotevote-frontend/src/app/privacy/page.tsx`, published in #970 from #566 and #569) and the receipt; quarantine must not be described as implemented or promised; no publication/legal-copy change is authorized by this issue.
- **Browser hygiene:** token/cookie cleanup is best-effort client hygiene, not a server revocation guarantee; server-side status/token enforcement remains authoritative.
- **Live copy is a promise to keep in mind when replying.** The Privacy Notice says account closure and deletion requests are processed manually, answered within 30 days, and confirmed by email with what was deleted and what remains (`quotevote-frontend/src/app/privacy/page.tsx:585-591`), and that the operator will tell the member if any part of the request cannot be fulfilled and why (`:632`). The same notice gives the terms-acceptance sentence quoted in the table above (`:623`). The manual reply must match those sentences; where the tools cannot, the reply says so instead of implying erasure.

---

## Preflight Checks

Before a job may be accepted: authenticated trusted context identity (`quotevote-backend/app/context.ts:39-70,118-153`); direct current-password presentation (`quotevote-backend/app/data/resolvers/userResolver.ts:165-188`); account `active` with no deletion job; current email ownership verified with challenge/provenance where the flag is insufficient (setup-admin/legacy/new-address; Deliverable 2 §1.3); disclosure recorded; issuance limits with explicit failure policy available; pending-report scan executable (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`); reliable job/token/ledger storage available; trusted server UTC clock for immutable `authorizedAt` available; D7 evidence isolation/expiry/audit capable of automatic deadlines from `authorizedAt`; quarantine remains `quarantine_blocked`/DO NOT IMPLEMENT. Legacy `SolidConnection`, Roster, DirectMessage and other production-data questions remain separate; SendGrid delivery is retried without treating the link as redeemed. [main] settings Delete account button remains disabled (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`). The complete Terms-acceptance gate (`enforceTermsAcceptance`, `quotevote-backend/app/context.ts:141-143`) is not a deletion gate and deletion is never conditional on it.

🔧 **Before a manual case is opened:** the request arrived at `admin@quote.vote` (or was forwarded there); the restricted request log exists and the operator has access to it (`⟨to confirm⟩`); the response due date is computed as received + 30 days; an operator able to run the closure exists (`⟨to confirm⟩`, and see the role observation above); the escalation contact is known (`⟨to confirm⟩`). If any of these is not in place, the request is still acknowledged within 30 days and the gap is escalated at once.

---

## Unresolved Implementation Details

These are engineering/implementation choices or separate approvals, not unresolved D7 policy anchors:

1. **Terminal user representation (O3):** Prisma required relations on Post/Comment/Quote/Vote/Message (`quotevote-backend/prisma/schema/post.prisma:35,76,102,127`; `quotevote-backend/prisma/schema/messaging.prisma:13,32`) require a sentinel vs nullable-relation schema decision; user hard-delete vs minimal tombstone; username reservation record design; old profile URL/mention handling (D9). None of the schema's relations declares a cascade delete.
2. **Atomicity/ledger storage:** transaction/conditional-write design across token consumption, status transition, immutable trusted `authorizedAt` and ledger entry; fail-closed ledger; token generation/hash storage; concurrency race/crash recovery; audit retention schedule.
3. **Trusted time and expiry automation:** authoritative server UTC clock source, monotonic scheduling/lease ownership, automatic expiry worker independent of staff, verified purge events, restore replay, and tests for day 0/8/15/29/30, overlaps, delayed completion, retries, partial failure and restored backups.
4. **Revocation and fencing:** active socket registry/close, fail-closed/reconciled WS account lookup (`quotevote-backend/app/data/utils/wsSession.ts:56-77`), in-flight operation fencing/draining bound, deletion-token rejection in Next.js proxy `resolveJwtSession` (`quotevote-frontend/src/lib/auth/jwtSession.ts:121-152`) and backend `verifyToken` (`quotevote-backend/app/data/utils/authentication.ts:481-530`), and consolidation of browser logout/cleanup paths (`quotevote-frontend/src/lib/auth.ts:59-67` vs inline handlers). [branch-prerequisite] deletion-state/email hardening still requires separate implementation review and is absent from main.
5. **`emailVerified` lifecycle:** [main] setup-created admins get `true` without an inbox challenge (`quotevote-backend/app/setup/instanceSetup.ts:58-69`), invite completion does not set the flag (`quotevote-backend/app/data/resolvers/userInviteResolver.ts:919-939`), and email changes are refused (`quotevote-backend/app/data/resolvers/userResolver.ts:834-844`); [branch-prerequisite] flag maintenance (`issue-818 branch:quotevote-backend/app/data/resolvers/userInviteResolver.ts:877,925-930`; `issue-818 branch:quotevote-backend/app/data/resolvers/userResolver.ts:837-888`) is not on main. Current-address challenge, verification provenance and non-bulk legacy/setup-admin handling remain required.
6. **D7 evidence infrastructure:** incident binding, minimal-context capture, restricted/encrypted evidence store, separate reviewer permission model, qualification/lawful-exception records, tamper-evident access/use audit, automatic purge verification, backup/processor controls and restore replay. Current models have no isolated hold store (`quotevote-backend/prisma/schema/social.prisma:80-119`); report creation exists (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`). See Deliverable 2 §7.
7. **Quarantine gates (blocked):** exact author-deleted public-text data categories, formal lawful-basis/Article 5/6/9/17 necessity-proportionality assessment, less intrusive alternatives, engineering feasibility/isolation/audit/TTL/storage cost, synthetic tests, updated disclosures in the live Privacy Notice (`/privacy`, `quotevote-frontend/src/app/privacy/page.tsx`) and separate production approval. **No implementation work is authorized while `quarantine_blocked`; per the 2026-12-25 launch-scope update quarantine is out of release and implementation scope.**
8. **#944 utility integration:** [main] includes an operator-only, dry-run-by-default reputation/invitation erasure utility (`quotevote-backend/app/data/utils/reputationErasure.ts:1-23,76-205`; `scripts/erase-account-reputation.ts:1-12`) and captures `acceptedById` on signup (`quotevote-backend/app/data/resolvers/userInviteResolver.ts:910-917`), but it is not wired into an account-deletion job and issue #944 remains open (including ambiguous legacy matches, concurrent redemption/closure, retries, cached profiles, restore replay and residual invitation-statistics policy). O5 remains partially open. The manual process uses it today as an operator step (backup, dry run, write, record counts).
9. **Receipt/backup/processor unknowns:** minimized post-deletion email processing (O8); deployed backup schedule/storage/effective retention, SendGrid delivery-log retention and restore replay (O7). [main] has backup/restore tooling (`quotevote-backend/scripts/db-backup.ts:1-19`; `scripts/db-restore.ts:1-15`; `scripts/backup-job.sh:1-22`) but deployed scheduler, retention and D8 deletion/expiry replay are unverified. The scheduled job prunes archives by file age after a good run, default 14 days (`scripts/backup-job.sh:10,21`; `quotevote-backend/Dockerfile.backup:43`; `app/data/utils/databaseBackup.ts:70-80`). 🔧 Any restore of a backup taken before a closure would bring back the closed account's data; the runbook therefore requires that a restored copy has closed accounts re-closed and completed deletions reapplied before ordinary use. No tooling for that replay exists on [main] (the #944 utility is documented as safe to run again after a restore, `quotevote-backend/app/data/utils/reputationErasure.ts:22-23`).
10. **Other open records:** TermsAcceptance retention (O1); VoteLog retention (O2); Roster legacy production-data outcome (O4); legacy SolidConnection and DirectMessage production inventories; exact operator evidence/audit format and restricted access controls.
11. **Gaps in today's tools that block parts of the manual process (implementation follow-ups):** (a) no admin/moderator screen that finds an arbitrary member and closes it (`UserReportsTab` is not rendered on [main]); (b) no irreversibility: `enableUser` reopens any `disabled` account and the state does not say why it was closed; (c) admin accounts cannot be closed with `disableUser`; (d) no tool clears profile fields, social edges, votes, activity rows, notifications or messages, or reattributes content; (e) no “Deleted member” attribution or reserved username; (f) no way for an operator to read a single account's current status and staff-log rows from the interface beyond the admin `staffActions` query. Each is recorded here so the operator can say in the reply what remains and why.

---

## Implementation Status Summary

| Step | Status |
|---|---|
| Manual intake and reply (🔧 today) | 🔧 procedure defined in this document from #819; **not yet confirmed before publication**: mailbox owner and backup, operator with production access, escalation contact, verification method, restricted-log access and location are ⟨to confirm⟩; synthetic walk-through not yet done (#821) |
| Close an account (🔧 today) | [main] `disableUser` ✅ (sets `disabled`, writes `user_disabled`; refuses admin accounts; undoable by `enableUser`); interface exists only for bot-reported accounts (`BotListTab`) and an unrendered user-reports component; no interface for an arbitrary member |
| Reputation/invitation links (🔧 today) | [main] #944 utility ✅ dry-run by default, counts only, not wired into a job; open issue #944 |
| What remains after closure (🔧 today) | [main] profile fields, posts/comments/quotes with original attribution, votes and vote logs, social edges, activity rows, notifications, messages and rooms, reports, staff-log rows, terms acceptance and backups all remain — no tool removes them |
| 0 Preflight | 📐 partial: [main] `reportUser` write path ✅ (`quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`); current-password primitive ✅ (`quotevote-backend/app/data/resolvers/userResolver.ts:165-188`); settings Delete account shown **disabled**, sends nothing (`quotevote-frontend/src/app/(dashboard)/settings/SettingsPageClient.tsx:37,180-201`); [main] `emailVerified` not maintained on invite completion and setup-admin writes `true` without challenge (`quotevote-backend/app/setup/instanceSetup.ts:58-69`; `quotevote-backend/app/data/resolvers/userInviteResolver.ts:919-939`; email change refused `quotevote-backend/app/data/resolvers/userResolver.ts:834-844`); [branch-prerequisite] invite/email-change flag maintenance ✅ not on main; setup-admin/legacy challenge ❌; job/token/ledger store ❌; trusted UTC clock ❌; D7 evidence workflow ❌; quarantine DO NOT IMPLEMENT/blocked |
| 1 Fresh auth + disclosure | 📐 [main] current-password primitive ✅ (`quotevote-backend/app/data/resolvers/userResolver.ts:165-188`); deletion request/disclosure ❌ (🔧 the manual reply states what remains) |
| 2 Email link | 📐 [main] reset/invite limited-purpose precedents ✅ (`quotevote-backend/app/data/utils/authentication.ts:29-178,481-501`); deletion generation/hash/scanner-safe explicit redemption ❌; proxy token-type rejection ❌ (`quotevote-frontend/src/lib/auth/jwtSession.ts:121-152`) |
| 3 Access revocation | 📐 partial: [main] disabled-only request/refresh/context/subscription gates ✅ (`quotevote-backend/app/data/utils/authentication.ts:272-286,446-448`; `quotevote-backend/app/context.ts:124-126`; `quotevote-backend/app/subscriptions.ts:95-127`) — this is what the manual closure relies on today, and since #978 the sign-in reply says the account is closed, only after the password matches; [branch-prerequisite] non-active gates, distinct deletion enum and conditional staff writes ✅ but absent from main/pending separate implementation review; redemption into the state ❌; immutable `authorizedAt` persistence ❌; active socket close ❌; fail-closed/reconciled lookup ❌ (`quotevote-backend/app/data/utils/wsSession.ts:56-77`); in-flight fencing/draining ❌; proxy deletion-token rejection and browser cleanup ❌ |
| 4 Parallel evidence processing | 📐 [main] report model/write path ✅ (`quotevote-backend/prisma/schema/social.prisma:80-101`; `quotevote-backend/app/data/resolvers/userResolver.ts:1198-1286`); 14/30 elapsed-day clocks anchored to `authorizedAt`, isolation, authorization, qualification, auto-expiry, lawful exception, audit and restore replay ❌ (design criteria only per the 2026-12-25 launch-scope update); quarantine DO NOT IMPLEMENT/`quarantine_blocked` |
| 5 Per-domain operations | 📐 [main] individual content operations exist (`quotevote-backend/app/data/resolvers/postsResolver.ts:575-620`; `quotevote-backend/app/data/resolvers/chatResolver.ts:431-457`; `quotevote-backend/app/data/resolvers/voteResolver.ts:476-534`); staff content soft-deletes exist (`quotevote-backend/app/data/resolvers/postsResolver.ts:50-70,605-614`; `quotevote-backend/app/data/resolvers/commentResolver.ts:182`; `quotevote-backend/app/data/resolvers/quoteResolver.ts:157`; `quotevote-backend/app/data/resolvers/voteResolver.ts:481`); #944 operator utility for reputation/invite erasure exists ✅ (`quotevote-backend/app/data/utils/reputationErasure.ts:76-205`) but is not wired into an account-wide job (issue #944 open); account-wide idempotent workflow ❌ |
| 6 Verification sweep | 📐 reliable deletion ledger and final verification ❌ (🔧 the operator verifies each manual step by hand) |
| 7 Terminal/completed | 📐 O3 schema decision and username reservation ❌; [main] the closed account stays `disabled` with its record intact and can be reopened with `enableUser`; #944 script expects account closure and is operator-only (`scripts/erase-account-reputation.ts:1-12`); receipt independent of completion |
| 8 Receipt | 📐 [main] SendGrid ✅ (`quotevote-backend/app/data/utils/send-grid-mail.ts:91-125,225-267`); post-completion receipt job/status ❌ (🔧 the operator writes the completion email by hand within 30 days of receipt) |

---

## Open Decisions Feeding Stage B

| # | Decision | Owner | Blocking |
|---|---|---|---|
| O1 | TermsAcceptance: retain-disassociated vs delete | Legal | Ledger row 18; receipt copy |
| O2 | VoteLog: delete (recommended) vs retain-disassociated | Legal | Ledger row 19 |
| O3 | User record/tombstone; “Deleted member” sentinel vs nullable relations | Founder + Stage B schema design | Rows 2, 7–10, 24; schema relation decision |
| O4 | Roster legacy production-data outcome/retirement (frontend no longer uses it; no runtime resolver on [main]) | Founder | Row 5 |
| O5 | UserReputation/`conductScore` outcome: #944 [main] now erases stored/embedded scores and refreshes inviters (`quotevote-backend/app/data/utils/reputationErasure.ts:76-205`), but terminal profile removal vs on-the-fly calculation (`quotevote-backend/app/data/resolvers/utils/reputation.ts:422-435`; `quotevote-backend/app/data/resolvers/userResolver.ts:1360-1365`) and residual score policy remain open | Founder | Row 17; receipt copy |
| O6 | **Resolved at policy level by the 2026-12-16 D7 amendment:** valid deletion authorization (`authorizedAt`, trusted server UTC) anchors both the 14-elapsed-day preliminary screening and the 30-elapsed-day qualified-evidence maximum inclusive of screening; verified completion is not the anchor and clocks never reset on retry/completion delay/restore. Quarantine remains **DO NOT IMPLEMENT** with item-level 30-elapsed-day max from content deletion if ever approved | Founder/legal policy approved; Stage B engineering implementation pending | Retention-clock policy anchor is resolved; implementation tasks remain (trusted UTC clock, immutable `authorizedAt`/ledger, expiry jobs, restore replay). Quarantine is out of release and implementation scope (2026-12-25 launch-scope update) and its legal/engineering gates remain separately blocking implementation |
| O7 | Backup schedules, processor copies/log retention, and deletion/expiry-replay policy; [main] backup/restore tooling exists (`scripts/db-backup.ts:1-19`; `scripts/db-restore.ts:1-15`; `scripts/backup-job.sh:1-22`; scheduled job with `BACKUP_KEEP_DAYS` default 14) but deployed schedule/retention/restore evidence is unverified | Founder/infra | Receipt copy; Deliverable 4; restore replay; what the manual reply can say about backups |
| O8 | Receipt-destination minimization and retention after account erasure | Founder/legal + infra | Step 8; D8 post-deletion email processing |
| O9 | **How a manual closure is represented and protected** (raised on #986, open question 986-Q1): today it is `disabled`, which is shared with moderation, has no reason, and can be undone by `enableUser`. Decide whether the manual process should set `deletion_in_progress` (with `enableUser` hardened) or stay with `disabled` plus procedure until #819's follow-ups are built | Founder + engineering (#819, #944, #986) | Irreversibility (D1/D2); what the runbook can promise; the closed-account login message |
