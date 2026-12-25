# Stage A — Deliverable 2: Authorization/Security Assessment

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576) — Stage A workstream deliverable 2
**Sub-issue:** [#818 Assess Account Deletion Authorization and Security](https://github.com/QuoteVote/quotevote-next/issues/818) (Stage A split, November 2026)
**Branch:** `issue-818-authorization-security` (forked from `issue-576-account-deletion-audit`; merged with `upstream/main` 2026-12-14 at `0ae2d2df`)
**Pinned source baseline:** `upstream/main` 2026-12-14 at `0ae2d2df`, including #876, #877, #908, #911, #918 (the #107 security fixes) and #919
**Date:** 2026-11-24 (revised 2026-12-16 after the final #818 documentation review; D7 2026-12-16 amendment coverage added 2026-12-23)
**Status:** Stage A assessment and conditional design (no production mutation)

**Scope note (PO, 2026-11-24):** this document is the D2 technical review. It specifies what exists (verified, with citations), what is missing, and proposed requirements for Stage B. The branch also contains account-status and email-flag hardening as reviewable prerequisite code, covered by isolated unit and integration tests. It does **not** implement deletion request/link/redemption, evidence, export, or receipt workflows. Its inclusion is itself subject to reviewer approval; it is not evidence of Stage B authorization, deployment, or production behavior.

**Provenance legend (2026-12-16):**

- **[main]** means behavior verified in `upstream/main` at `0ae2d2df`. It does not assert anything about a deployed environment or production data.
- **[branch]** means prerequisite code or tests introduced only by `issue-818-authorization-security`; it is not in the stated `upstream/main` baseline, is not deployed by virtue of this assessment, and remains subject to separation into focused implementation review.
- **[proposed]** means a Stage B requirement or conditional design, not implemented behavior.
- File/line citations identify this working tree unless a row explicitly names `upstream/main`. Within “Verified Current-State Architecture,” unlabeled statements are [main]; explicit [branch] and [proposed] labels identify the exceptions. The provenance labels and the branch-only change inventory in §1.7 control whether cited behavior exists on [main] or only on [branch]. Whole-branch test totals are not presented as an independent test run of upstream `main`.

**Revalidation note (2026-12-04):** the original assessment was verified against the pre-#835 baseline. Security-relevant merges closed several findings: **#835** (disabled-account enforcement and staff controls), **#845** (current-password checks and password-fingerprint invalidation), **#834** (Solid API-surface removal), and **#858** (email-address redaction in logs). Resolved findings remain struck rather than deleted, preserving the correction trail.

**Review reconciliation (2026-12-14):** that revision addressed all eight #818 review points and the follow-up review. It distinguishes actual password presentation from token renewal, replaces timestamp-only token invalidation with an atomic design, separates deletion from moderation disablement, assesses email verification, ledger reliability, D7 evidence permissions, and data access/portability. It also corrects the admin-ownership overstatement, attributes the reset race guard to #823/#828, accounts for #876/#877 and later merged changes, and records the December 7 decision to defer Solid until v2.1. This is **source-code review plus isolated unit/integration testing only**: no production database was inspected and no synthetic end-to-end deletion-flow tests were executed. The in-branch tests cover only the narrow account-status/email-flag prerequisites, not Runbook Steps 1-3 as a whole. Production data, deployment configuration, legacy `SolidConnection` records, and real email-provider behavior remain unverified.

**Final documentation reconciliation (2026-12-16):** this documentation-only revision (1) separates [main] behavior from [branch] prerequisites, including correcting the earlier attribution of conditional staff re-enable writes to #835; (2) adds the frontend's `localStorage` and JavaScript-readable cookie token handling, proxy renewal/token-type boundary, and browser-cleanup requirements; and (3) reconciles CSRF/CORS with #107, merged through #918 and already included in the `0ae2d2df` baseline. The preliminary `03-deletion-state-machine.md` runbook carries the same provenance labels, and `stage-c-roadmap.md` adds corresponding proposed transport/proxy/browser test cases without marking the Stage A #821 QA deliverable complete. It claims no new runtime change, deployment, production verification, or new test run.

**Post-baseline upstream check (2026-12-16):** a fresh `git ls-remote`/`git fetch` found upstream `main` at `51588240`. The intervening #921 change rejects Next-Action probe requests before session work; #924 contains feed/post presentation and `discussionCount` work. Of the authentication/CSRF files assessed here, only `proxy.ts` changed; `resolveJwtSession`, token storage/renewal, backend authentication/account-status paths, Apollo CSRF configuration and its tests are unchanged. Those newer runtime changes are **not merged into this branch**, and [main] citations remain deliberately pinned to `0ae2d2df`; this note is source review, not a new test run or a claim that #921/#924 are part of the branch.

**D7 amendment reconciliation (2026-12-16 issue amendment; coverage added 2026-12-23):** #818 also asks this assessment to evaluate the 2026-12-16 amended D7 clock and access controls. §7 assesses the trusted valid-email-link activation timestamp (`authorizedAt`, immutable server UTC instant), immediate revocation, concurrent redemption, retries, permission-scoped evidence isolation, restricted moderation review, tamper-evident audit, TTL/restore behavior, the **14-elapsed-day** preliminary screening window and **30-elapsed-day** qualified-evidence maximum measured from valid deletion authorization (inclusive of screening), and the separate **conditionally approved, implementation-blocked** author-deleted-public-text quarantine (item-level 30 elapsed days from content deletion). All are **[proposed]**; the amendment adds no verified runtime behavior and this document enables no quarantine.

| #818 review point | Assessment location and verified remainder |
|---|---|
| 1. Fresh authentication | §1.1, §2 and §5.1: direct current-password presentation at every issuance/resend; refresh/token age explicitly rejected as freshness evidence. Deletion mutations remain proposed. |
| 2. Deletion authorization tokens | §2, §5.2-5 and §6.1: DB-bound generation/hash, 30-minute TTL, scanner-safe GET, explicit non-GET redemption, atomic single use and races, and cross-flow token-denial tests including Next.js proxy cookies. No deletion token exists yet. |
| 3. Irreversible revocation | §1.1, §1.1a, §1.7, §5.6-7, §6.2 and Runbook Step 3: [branch] has the distinct state and conditional staff writes; [main] does not. Atomic redemption, active/fail-closed socket revocation and in-flight fencing remain open on both. |
| 4. Verified email ownership | §1.3, §5.9 and §6.3: [branch] has invite/email-change flag maintenance; [main] does not. Legacy/new-address challenges and provenance remain required on both. No bulk verification is claimed. |
| 5. Ledger and completion | §1.8, §5.10-11 and §6.4: best-effort `StaffAction` is distinguished from a fail-closed D8 ledger; receipt delivery is independent of verified completion. |
| 6. Restricted moderation evidence | §7: current/missing read, qualification, lawful-exception, storage, access-audit and expiry permissions; ordinary deletion continues in parallel and unqualified evidence expires. Also covers the 2026-12-16 amendment: trusted authorization timestamp, 14 elapsed days screening / 30 elapsed days from authorization inclusive, retry/restore non-reset, and conditional quarantine blocked pending legal/engineering review. |
| 7. Data access and portability | §8 and §9: member/representative verification, third-party redaction, secure delivery, erasure interaction and Terms-independent rights access. No rights/export flow is claimed to exist. |
| 8. Accuracy and baseline | §1.2, §1.9-1.10, P1 and Evidence Index: bounded admin overrides, #823/#828 attribution, #876/#877, #908/#911/#918/#919, post-baseline #921/#924, Solid v2.1 and legacy records. D7 clock anchors are resolved by the 2026-12-16 amendment; the operator runbook and conditional quarantine implementation remain proposed. |
| Follow-up housekeeping | The `.docx` draft is removed; citations use current exact lines; #892/#911 is externally tracked rather than duplicated. |
| Final documentation review | Provenance legend and §1.7 separate [main] from [branch]; §1.1a covers frontend token storage and proxy renewal; §1.5 records and bounds the #107/#918 CSRF and adjacent browser-security fixes. Runtime prerequisites remain isolated for separate implementation review. |

---

## Table of Contents

1. [Verified Current-State Architecture](#verified-current-state-architecture)
2. [D2 Requirement-by-Requirement Assessment](#d2-requirement-by-requirement-assessment)
3. [Security Findings](#security-findings)
4. [What Exists to Build On](#what-exists-to-build-on)
5. [Proposed D2 Technical Requirements (PROPOSED)](#proposed-d2-technical-requirements-proposed)
6. [Review Details: Tokens, Revocation, Email and Completion](#review-details-tokens-revocation-email-and-completion)
7. [D7 Restricted-Evidence Authorization Assessment](#d7-restricted-evidence-authorization-assessment)
8. [Data Access and Portability Assessment](#data-access-and-portability-assessment)
9. [Manual and Exceptional Paths](#manual-and-exceptional-paths)
10. [Follow-up Issue Candidates](#follow-up-issue-candidates)
11. [Evidence Index](#evidence-index)
12. [Isolated Verification Evidence](#isolated-verification-evidence)

---

## Verified Current-State Architecture

### 1.1 Backend authentication — stateless JWT, no server-side session store

- **[main] Login** (`app/data/utils/authentication.ts`): signs an **access token JWT, 15-minute TTL** (`authentication.ts:258-335`) with payload `{email, username, userId, admin}` (`:298-306`), plus a **refresh token, 7-day TTL** (`:385-412`).
- **[main] REST routes:** `POST /auth/register`, `/auth/login`, `/auth/refresh` (`app/server.ts:78-81`). Tokens are returned as JSON bodies, and these backend responses set no authentication cookies. The frontend nevertheless creates its own cookies after login; see §1.1a.
- **[main] Refresh is not fresh authentication.** It verifies the refresh JWT, re-checks user existence, disabled status, and the password fingerprint, then issues a new access token (`authentication.ts:431-477`). **[branch]** the status check is generalized to reject every present status other than `active`, while legacy missing status remains accepted. Neither version asks for or compares the member's password. Access-token age and refresh-token age therefore cannot prove recent credential presentation.
- **[main] Actual credential presentation precedent:** `confirmCurrentPassword` compares a supplied current password with the stored bcrypt hash and is rate-limited 10/hour (`userResolver.ts:170-193`). Email/password changes call it at `userResolver.ts:872-884`.
- **[main] Per-request auth (GraphQL context):** the Bearer token is verified for signature/expiry, then the user is hydrated from MongoDB (`context.ts:39-69,115-153`). `verifyToken` rejects invite, reset, and refresh token types (`authentication.ts:491-510`). Upstream `main` treats a `disabled` account as signed out. **[branch]** every present status other than `active` is treated as signed out (`context.ts:124-127`); legacy missing status remains accepted.
- **[main] WebSocket subscriptions:** `onSubscribe` checks auth, disabled status, and Terms (`subscriptions.ts:51-137`). Room authorization is enforced separately by `assertRoomSubscriptionAccess` for message and typing subscriptions (`subscriptionResolver.ts:37-50,123-128,182-187`). `watchSession` rechecks account status every 60 seconds (`app/data/utils/wsSession.ts:25,65-77`). **[branch]** both establishment and the periodic callback reject every present non-active status, not only `disabled`.
- **[main] Public-operation gate:** parse-based `requireAuth` allowlist (`requireAuth.ts:15-40,108-146`). A mutation-side `requireAuthMiddleware` exists (`:157-176`) but is not wired into `server.ts`.
- **[main] Secrets:** `JWT_SECRET`; a development fallback exists and production startup must assert a real secret (`authentication.ts:16-27`).

### 1.1a Frontend token storage, cookies and renewal

Current behavior in this subsection is **[main]** unless explicitly marked **[branch]** or **[proposed]**.

- **Browser persistence:** `src/lib/auth.ts` stores the access token as `localStorage['token']` and the refresh token as `localStorage['refreshToken']`; sign-in uses both helpers, while **browser-driven** renewal rewrites the access token and any rotated refresh token returned by the backend. The helpers also write JavaScript-readable `qv-token` and `qv-refresh` cookies with `path=/` and `SameSite=Lax`; the refresh cookie has a seven-day `max-age`. Neither cookie is `HttpOnly`, and these client writes omit `Secure` so localhost HTTP continues to work (`quotevote-frontend/src/lib/auth.ts:27-67`; `quotevote-frontend/src/lib/auth/session.ts:71-95`). Consequently, backend “no cookie” behavior must not be read as “the application has no cookie-based session state.”
- **GraphQL and WebSocket authentication:** Apollo reads the access token from `localStorage` and puts it in the `Authorization: Bearer` header; JSON HTTP requests also use `credentials: 'include'`, but backend context authentication reads the Bearer header rather than either `qv-*` cookie (`apollo-client.ts:45-84`; `app/context.ts:121-127`). WebSocket connection parameters likewise use the stored access token (`apollo-client.ts:120-132`).
- **Next.js proxy:** `src/proxy.ts` reads `qv-token` to make protected-route redirect decisions. If that token is absent, invalid, or expired, the proxy can send `qv-refresh` to backend `/auth/refresh` and set a renewed `qv-token` (`proxy.ts:28-58`). Proxy renewal returns only the access token to `withRenewedToken` and sets only the `qv-token` response cookie: it does **not** update `localStorage` or persist a returned rotated refresh token into `qv-refresh` (`proxy.ts:33-43`; `src/lib/auth/session.ts:46-61`). It can therefore leave a fresh `qv-token` beside a stale/expired browser access token and an unchanged refresh cookie. This proxy check does not hydrate the account for an unexpired access token and is not the API authorization boundary (`src/lib/auth/jwtSession.ts:121-148`). It also does not currently require an access-token type or reject invite/reset/refresh token types: a correctly signed, unexpired non-access JWT placed in `qv-token` can pass the route-session check (`jwtSession.ts:47-92,121-148`). Any future deletion JWT must therefore be rejected by this parser as well as by backend `verifyToken`; backend API denial alone does not prevent a misleading protected-route session. A deletion/status change must not be inferred from, or enforced solely through, a frontend redirect.
- **Client renewal and reconciliation:** independently of the proxy, the browser renews shortly before expiry, on visibility/request-driven checks, and writes renewed tokens back to both `localStorage` and both cookies (`src/lib/auth/session.ts:45-95,102-158`). This is the path that can reconcile the proxy's split state; proxy renewal alone does not. **[main]** backend refresh rejects a disabled account; **[branch]** it rejects every present non-active status. Thus a stale frontend cookie/localStorage combination may still affect routing until expiry, reconciliation, or renewal failure, but it does not override backend account hydration.
- **Current logout is path-dependent:** `removeToken()` removes both `localStorage` keys and expires both cookies in the current browser, and `LogoutPage` uses it (`src/lib/auth.ts:59-67`; `src/components/LogoutPage.tsx:19-32`). However, the inline sign-out handlers in `SettingsIconButton`, `Sidebar`, and `SettingsContent` remove only `localStorage['token']`; their store logout resets UI state but does not clear `refreshToken`, `qv-token`, or `qv-refresh` (`src/components/CustomButtons/SettingsIconButton.tsx:30-39`; `src/components/Sidebar/Sidebar.tsx:90-100`; `src/components/settings/SettingsContent.tsx:252-260`; `src/store/useAppStore.ts:162-169`). None of these paths makes a backend token-revocation call. It is therefore incorrect to describe every current logout as clearing all session material.
- **Deletion cleanup [proposed]:** use the shared comprehensive cleanup behavior immediately after confirmed redemption, not an inline access-token-only removal and not an asynchronous completion signal that the signed-out client may never receive. Cleanup cannot erase tokens copied elsewhere or stored in another browser/device, so D2 revocation and completion must remain server-enforced and cannot depend on cleanup succeeding. Ordinary logout paths should also be consolidated separately so they cannot leave refresh/cookie credentials behind.

**Revocation verdict (qualified):** there is no token blacklist, token version, or server-side session table on [main] or [branch]. On [main], a **new HTTP request** for a disabled account is rejected during hydration and refresh refuses renewal. [branch] extends that new-request behavior to its additional non-active states. WebSocket closure is normally within 60 seconds after a successful non-active status lookup, **but only when that lookup succeeds**: `watchSession` logs a lookup error and leaves the connection open until a later successful check or the independent JWT-expiry timer fires—normally up to the remaining 15-minute access-token life (`app/data/utils/wsSession.ts:56-77`). This is bounded under ordinary tokens but still does not meet prompt deletion revocation. There is no redemption-triggered socket registry/close operation. Already-running HTTP resolvers and subscription work are not cancelled by a later status change, and an unexpired frontend cookie can still pass the proxy's route check even though backend API hydration refuses the account. User-record removal stops future hydration but likewise does not abort work already in flight. Clearing `localStorage`/cookies is useful browser hygiene, not a distributed revocation guarantee.

### 1.2 Authorization — ownership checks with bounded admin overrides

- Standard guard: `requireUserId(context)` throws `UNAUTHENTICATED` (`messageWrites.ts:25-34`).
- `deletePost` permits the author or a staff-authorized removal (`postsResolver.ts:517-558`). Admins may remove any post; moderators only posts reported by someone else whose author is not staff; staff removals write `content_removed` rows.
- **Admin override is broad, not universal.** `requireRole` lets admins pass role checks (`requireRole.ts:23-27`), but exceptions remain: admins changing another user through `updateUser` may only toggle `contributorBadge` (`userResolver.ts:738-771`), `updateUserAvatar` requires actor = target (`:983-989`), and public post-chat `deleteMessage` is **author-only with no admin branch** (`chatResolver.ts:430-455`).
- Spoofed-author rejection exists: `addPost` derives authorship from authenticated context rather than trusting a client author ID.

### 1.3 Email transport and verification lifecycle

- Sender: `app/data/utils/send-grid-mail.ts` (`@sendgrid/mail`), configured by `SENDGRID_API_KEY` / `SENDGRID_SENDER_EMAIL`.
- Active send sites include access-request confirmation, admin invite decisions, member invites, investor contact, and password reset. Password reset uses a 1-hour, reset-only JWT with a password fingerprint (`authentication.ts:106-178`; `userResolver.ts:599-665`). Member invite links are bound to a pending invite ID and matching email (`memberInvite.ts:20-34`; `authentication.ts:39-68`), and are not returned by production resolvers.
- **(#858 / #854, verified)** recipient addresses are redacted from SendGrid logs and provider errors (`send-grid-mail.ts:95-125,225-267`). Historical log entries and provider-side retention are separate, unverified retention questions.
- **[main] `emailVerified` does not yet establish current-address ownership for every account.** Prisma and Mongoose default it to `false` (`prisma/schema/user.prisma:24-26`; `app/data/models/User.ts:25`). Instance-created admins are explicitly set `true`, but setup only validates address syntax and sends no verification challenge (`app/setup/instanceSetup.ts:21-35,58-67`). That flag is an administrative assertion, not inbox-control evidence. Upstream `main` does not set the flag as a result of invite completion or clear it on an email change.
- **[branch] Implemented prerequisite:** `completeSignup` sets `emailVerified: true` after using the address-bound invite (`userInviteResolver.ts:870-930`), and `updateUser` clears the flag when the normalized address changes (`userResolver.ts:837-888`). Neither [main] nor [branch] has a verification challenge for setup-created admins, legacy accounts, or changed addresses, verified-at/verified-address evidence, or a bulk verification.
- **Conclusion:** on [branch], a newly completed invite supplies address-control evidence at signup and a newly changed address is marked unverified; those statements do not describe upstream `main`. On either baseline, an existing `emailVerified === true` value is not sufficient across setup-created, legacy, or provenance-unknown records, and a successful password check never proves inbox ownership. Production flag distribution and historical invite/change provenance are unverified and must not be inferred from the schema.

### 1.4 Rate limiting — MongoDB-backed, restart-surviving

- `rateLimiter.ts` uses an atomic `findAndModify` upsert per `${userId}:${action}` key with TTL expiry. It is cross-instance/restart-safe but **fails open on database error** (`rateLimiter.ts:86-115`).
- Existing limits cover messages, invites, contact/access requests, password reset, votes, tags, current-password checks, and avatar saves. Password reset applies its per-IP limit only when Express trusts the platform proxy (`userResolver.ts:607-627`).
- The contact/access-request trust-proxy defect tracked as **#892** was resolved by **#911** (the guarded pattern now applies); it is not carried as #818 implementation work. Deletion issuance must use the guarded pattern and decide explicitly whether its security-sensitive limiter fails closed.

### 1.5 CSRF / CORS and the #107 reconciliation

All merged behavior in this subsection is **[main]**. The #107 work reached the stated baseline through **#918** (`4c38b1a5`, the mainline merge of the #904 header and #912 XSS/CSRF work), which is an ancestor of `0ae2d2df`; it is not [branch] prerequisite code.

- **GraphQL transport:** there is no separately configured application CSRF-token middleware, but Apollo Server's built-in CSRF prevention remains enabled (`app/apolloServer.ts:21-39`). The #918 integration suite proves that `POST /graphql` mutations sent as `text/plain` or `application/x-www-form-urlencoded`, and a GET without Apollo's required preflight header, receive 400 before a resolver runs; an ordinary JSON request succeeds (`__tests__/integration/csrf.integration.test.ts:32-90`). The old blanket statement “no CSRF middleware” therefore omitted a real transport defense.
- **REST authentication:** `/auth/login` and `/auth/refresh` read JSON credentials/tokens and now tolerate an absent parsed body (`authentication.ts:343-357,431-436`). The #918 tests verify that simple non-JSON form/text posts receive 400 without a user lookup (`csrf.integration.test.ts:92-112`). They do not make those endpoints cookie-authenticated.
- **CORS and browser credentials:** backend CORS allows one configured origin with credentials (`server.ts:56-68`), while Apollo's normal GraphQL operation supplies a JSON content type and a Bearer token from `localStorage` (§1.1a). Those headers prevent a cross-origin “simple” request and trigger CORS preflight. The backend does not authenticate `qv-token` or `qv-refresh`; those cookies belong to the frontend proxy flow.
- **Cookie-specific boundary:** `SameSite=Lax` on the frontend cookies limits cross-site sending, but it is not a replacement for Apollo/CORS enforcement or backend authorization. The cookies and `localStorage` tokens are JavaScript-readable, so XSS could expose session material even where classic cross-site request forgery is blocked. #918 also added response-header/CSP hardening and citation-URL sanitization (`next.config.ts:36-37,72-128`; `src/lib/security/csp.ts:5-32`; `src/components/Post/PostCard.tsx:93-97,344-361`), and disabled Express/Next framework advertising (`server.ts:26-29`). These are relevant mitigations, not proof that all XSS is prevented: production CSP still permits `'unsafe-inline'` pending nonce/hash migration (`csp.ts:5-11`).
- **Deletion email links remain a separate replay/scanner problem [proposed]:** mail scanners and previews can issue GET requests automatically. A GET that merely opens a confirmation page must **not** authorize deletion or consume the token. Final authorization requires an explicit user action through a JSON non-GET endpoint protected by the same preflight/CORS boundary, with token secrecy, expiry and atomic single use. Neither `SameSite=Lax` nor #918 removes that requirement.

### 1.6 Staff gating — three-role system

- Roles are DB-loaded `User` flags: `isAdmin`, `isModerator`, `isInviteApprover`. `requireRole`/`hasRole` never trusts token role claims; admins pass role checks (`requireRole.ts:11-45`).
- Admin-only: `users`, `setUserRoles`, `staffActions`, `updateFeaturedSlot`. Moderator-or-admin: `getUserReports` (`userResolver.ts:399-452`), `getBotReportedUsers` (`:454-483`), scoped post removal, `disableUser`/`enableUser` (`:1315-1414`). Invite-approver-or-admin: invite-request queues and decisions.
- There is no separate D7 evidence-qualification permission, restricted-evidence store, lawful-exception approval flow, or evidence-access audit API. A general moderator role is a possible Stage B prerequisite, not proof that D7 exists.

### 1.7 `accountStatus` enforcement and deletion-state boundary

**[main] Verified upstream baseline.** At `0ae2d2df`, Prisma allows `active`, `disabled`, `suspended`, and `pending`; Mongoose lists only `active`/`disabled`. The #835 runtime enforcement special-cases `disabled` in login, refresh, GraphQL context, subscription establishment, and the periodic WebSocket account check; legacy missing status remains accepted. Staff disable/enable write paths exist, but upstream `enableUser` does **not** restrict its write to a previously `disabled` row and neither staff mutation has a `deletion_in_progress` predicate. Upstream has no `deletion_in_progress` enum value. The earlier draft's statement that #835 supplied the conditional `disabled → active` write was therefore incorrect; that guard is [branch] code.

**[branch] Prerequisite-only change inventory.** The following changes are present in this working tree and absent from the stated upstream baseline:

| Area | [branch] change | Verification boundary |
|---|---|---|
| Schema | Adds `deletion_in_progress` to Prisma and Mongoose, plus the frontend GraphQL contract (`prisma/schema/enums.prisma:3-9`; `app/data/models/User.ts:33-37`; `quotevote-frontend/schema.graphql:25-32`) | Schema/static and unit/integration checks only; no production migration or deployed enum is claimed |
| Authentication and selected account paths | Generalizes disabled-only rejection to every present non-active status in login, refresh, HTTP context, subscription establishment/periodic check, invite completion, password-reset paths, and selected user read/action paths (`authentication.ts:272-289,431-477`; `context.ts:124-127`; `subscriptions.ts:95-137`; `userResolver.ts:63-70,314-380,569-715,1152-1175`; `userInviteResolver.ts:410-425,870-881`) | Legacy missing status remains accepted; no deletion request or redemption path sets the new status |
| Staff transitions | `disableUser` refuses `deletion_in_progress` and includes `accountStatus != deletion_in_progress` in its write predicate; `enableUser` conditionally permits only `disabled → active` (`userResolver.ts:1315-1414`) | The status check is part of each staff write, not merely a read-then-write pre-check; this is not upstream #835 behavior |
| Invite completion and demo seeding | `completeSignup` no longer writes `active` after its initial status check, so a racing invite completion cannot restore that state; demo seeding selects only an active or legacy/unset admin (`userInviteResolver.ts:870-930`; `app/setup/instanceSetup.ts:132-146`) | Other late field writes still require [proposed] in-flight fencing |
| Email verification flags | Invite completion sets `emailVerified: true`; a normalized email change clears it (§1.3) | No legacy/new-address challenge, provenance record, or production backfill exists |
| Admin UI | The reported-user admin view labels `deletion_in_progress` and suppresses ordinary enable/disable actions for that state (`quotevote-frontend/src/components/Admin/BotListTab.tsx:146-232,241-299`; `quotevote-frontend/src/types/admin.ts:5-49`) | Presentation only; backend conditional writes are the enforcement mechanism |
| Tests | Adds or extends focused unit tests and `__tests__/integration/prisma-account-status.test.ts`; the admin view has a focused Jest test | These tests run against this branch/disposable MongoDB, not against upstream `main` or production; see §12 |

**[branch] Guaranteed subset and [proposed] remainder.** On this branch only, the enum, non-active request gates, and conditional staff writes provide a narrow revocation substrate. No deletion redemption currently sets the new state on either baseline, and no implemented deletion job exists for a moderator mutation to cancel or reopen. Atomic token/job/account/ledger redemption, active socket close, fail-closed/reconciled WS behavior, in-flight operation fencing/draining, and terminal deleted-state handling remain [proposed]. The new enum and request gates alone do not establish D2's irreversible-revocation guarantee and must not be described as verified upstream or production behavior.

### 1.7a Terms-acceptance gate

- During material Terms reacceptance, a signed-in member who has not accepted may call only `termsStatus`/`acceptTerms` (`termsAcceptance.ts:18-20,39-77`; `context.ts:142-144`; `subscriptions.ts:117-123`). `TERMS_REACCEPTANCE` is currently dormant.
- This is a useful narrow-allowlist precedent, but its current two-operation list would block privacy rights. Data access, portability, erasure/deletion, cancellation, rights-request status, and manual support must remain available without accepting revised Terms. Accepting new Terms must never be a condition for exercising those rights.

### 1.8 Audit logging and D8 reliability

- `StaffAction` is an append-only, admin-readable audit model (`staffActions.ts:15-36`; `staffResolver.ts:94-120`; `prisma/schema/user.prisma:97-110`). It records staff roles, invite decisions, disable/enable, and content removal.
- Its writer deliberately **does not fail the associated mutation** when audit insertion fails (`staffActions.ts:1-9,23-35`). That availability choice is acceptable for the existing staff log only because the mutation has already succeeded; it does **not** meet D8's verified-completion requirement.
- No member-facing per-deletion job ledger exists. The deletion ledger must be fail-closed for state transitions, persist attempts and verification evidence, and make completion depend on verified outcomes. Receipt sending is a separate retryable operation after completion, not a completion condition.

### 1.9 OAuth / Solid

- No social sign-in exists. The Solid GraphQL surface was removed by #834 and the runtime/model were removed in #908; no Solid resolver or model is reachable. Legacy `SolidConnection` database records may remain and are part of the Deliverable 1 production-data inventory and lawful retention review; their presence or absence is unverified here.
- Per the **December 7 product decision**, Solid integration is deferred until v2.1. There is no v2.0 live Pod association to disconnect.

### 1.10 Post-chat changes after the original assessment

- **#876:** public post-chat responses no longer expose other members' `readBy`/`readByDetailed`; direct-message receipts remain member-only. Read records are still stored to calculate the reader's own unread state (`chatResolver.ts:130-143,234,479-568`). They remain deletion-inventory and access-request data even though public visibility was removed.
- **#877:** deleting a public post-chat message now publishes its author-tombstoned form with `mutation_type: 'DELETED'` so open chats update live (`chatResolver.ts:430-455`). Direct messages remain non-deletable. This improves D4 behavior but is not an account-deletion workflow.

---

## D2 Requirement-by-Requirement Assessment

The state column uses the provenance labels above; “no deletion flow” applies to both [main] and [branch]. All missing behavior is **[proposed]**, not an assertion about either codebase.

| D2 requirement | Verified [main] / [branch] state | Missing / [proposed] behavior |
|---|---|---|
| Fresh authentication via supported sign-in method | Password login and `confirmCurrentPassword` compare the actual password; refresh only validates a token and DB state (`authentication.ts:431-477`; `userResolver.ts:170-193`) | ❌ Require the current password directly in deletion issuance and resend mutations. Do not infer freshness from access/refresh `iat` or token age |
| Consequence disclosure + explicit confirmation | No deletion flow | ❌ Settings disclosure, explicit confirmation, and pre-deletion contribution-management path |
| Single-use, account/action-bound email link, 30-min TTL | Reset and invite links provide limited-purpose precedents (`authentication.ts:39-178`); the Next.js proxy currently checks JWT signature/expiry without an access-token-type allowlist | ❌ New deletion token type plus server-side job/token record; atomic single-use redemption; never accepted as an application session by backend auth, Next.js proxy `qv-token`/`qv-refresh`, or any other flow |
| Server-trusted target ID | Context hydration and ownership patterns exist | ❌ Issuance target = `context.userId`; redemption target = server-side job/user bound to token. No client-selected target ID |
| Resend invalidates earlier links | Invite rows and reset fingerprints show DB-recheck patterns | ❌ Rotate a unique token generation/hash atomically. A timestamp alone is insufficient |
| Resend requires fresh authentication | Current-password helper exists | ❌ Repeat actual password presentation and rate limiting on every resend |
| Cancellation until valid link is used | No deletion job or deletion workflow state on either baseline; [branch] has only the account-status enum value | ❌ Authenticated job owner only, with target from context/server job; atomic cancellation only while `requested`/`email_pending`; cancellation and redemption compete for one state transition |
| Verified current email | [main] Address-bound invite completion demonstrates control at signup but does not maintain `emailVerified`; setup-created admins receive `true` without an inbox challenge. [branch] Invite completion sets the flag and email change clears it | ❌ Verify current address before deletion; reverify after every change; setup-created admins and legacy/provenance-unknown accounts need a verification/backfill path |
| Access revocation on valid link | [main] Disabled-only request/refresh/WS gates exist; there is no deletion state, and staff enable has no previous-status predicate. [branch] `deletion_in_progress` and generalized non-active gates exist; conditional staff enable cannot reverse it. On both, WS normally rechecks ≤60 s but lookup failure leaves sockets open until a later successful check or JWT expiry; frontend storage/cookies and proxy routing are not server revocation. Neither baseline has redemption, active close, or in-flight fencing | ❌ Atomic redemption into the deletion state, active socket close/fail-closed behavior, fencing/draining of running work, and best-effort browser token/cookie cleanup without relying on it for enforcement |
| Post-completion receipt | SendGrid exists; no receipt flow | ❌ Send only after D8 completion; retry delivery independently without reversing or blocking verified completion |
| Deletion rate limits | Shared limiter exists but fails open on DB errors | ❌ Per-account/email and guarded-IP limits; security-sensitive failure policy and monitoring explicit |
| Auditability / verified completion | `StaffAction` is append-only but best-effort | ❌ Reliable deletion ledger, per-step verification, final sweep, restricted access, and fail-closed transitions |
| Restricted D7 evidence | Reports and staff roles exist; no evidence-hold workflow | ❌ Incident-scoped storage, reviewer authorization, qualification/lawful-exception records, access audit, expiry verification |
| Data access / portable copy | Ordinary app queries exist; no rights-request/export/download flow found | ❌ Identity verification, representative review, third-party redaction, secure delivery, Terms-independent rights lane |
| OAuth-specific behavior | No live social/Pod API; Solid deferred to v2.1 | ⚠️ Inventory legacy `SolidConnection` rows; no unsupported disconnect claim |
| CSRF / replay protection | [main] Bearer API auth avoids automatically attached API credentials; Apollo's default CSRF prevention and #918 tests reject simple non-JSON GraphQL/REST requests, and frontend proxy cookies are `SameSite=Lax`. Tokens remain JavaScript-readable and email links remain scanner-exposed | ❌ Retain the preflight/CORS boundary; scanner-safe GET, explicit JSON non-GET redemption, token secrecy, TTL, atomic single use; do not treat SameSite or #918 as replay protection |

---

## Security Findings

Unless a finding explicitly says [branch], it describes [main]. A [branch] improvement does not resolve the underlying finding on upstream `main` or authorize its runtime inclusion.

| # | Finding | Evidence | Impact on deletion workflow |
|---|---|---|---|
| S1 | ~~`accountStatus` not enforced in GraphQL context~~ **RESOLVED for `disabled` on [main] by #835.** [branch] generalizes this to present non-active statuses | `context.ts:124-127`; upstream diff for #835/branch boundary | Useful precedent only; [main] still needs a distinct deletion status and corresponding gates, while [branch] still needs redemption and fencing |
| S2 | Access tokens have no independent mid-life revocation; already-running work is not cancelled | `authentication.ts:491-510`; repo-wide absence of server-side session store | Block first, then fence/drain before destructive operations; never claim instantaneous cancellation of running work |
| S3 | ~~No write path sets `disabled`~~ **RESOLVED on [main] by #835 for moderation, but unsafe as deletion state.** [main] `enableUser` writes `active` without a previous-status predicate; only [branch] restricts it to `disabled → active` and guards both staff writes against deletion | `userResolver.ts:1315-1414`; upstream/branch diff | Do not attribute the conditional write to #835. Deletion requires its own non-reversible state and atomic redemption |
| S4 | ~~Password change does not invalidate refresh tokens~~ **RESOLVED by #845** | `authentication.ts:392-423,456-463` | Credential rotation complements, but does not replace, deletion-state enforcement |
| S5 | ~~Admin override bypasses every ownership check~~ **CORRECTED:** broad role override, with author/self-only exceptions | `userResolver.ts:738-771,983-989`; `chatResolver.ts:430-455` | Self-service deletion must still ignore admin as a target-selection override |
| S6 | ~~No audit infrastructure~~ **PARTIALLY RESOLVED:** `StaffAction` exists but is best-effort | `staffActions.ts:1-9,23-35` | D8 needs a reliable verification ledger, not this fire-and-forget write policy |
| S7 | Rate limiter fails open on DB error | `rateLimiter.ts:107-115` | Deletion issuance needs an explicit fail-closed or approved degraded-mode policy |
| S8 | Development JWT fallback secret | `authentication.ts:16-27` | Production deployment check remains required |
| S9 | ~~Live Solid resolver surface~~ **MOOT for v2.0** (runtime/model removed in #908) | legacy `SolidConnection` records only | Deferred to v2.1; legacy rows remain an inventory item |
| S10 | ~~WS has no session guard~~ **RESOLVED WITH QUALIFICATION on [main]:** disabled-account guard exists, but lookup failure leaves the socket open until a later successful check or independent JWT expiry; [branch] generalizes the accepted status check | `app/data/utils/wsSession.ts:56-77`; `subscriptions.ts:95-137` | Ordinary expiry bounds the delay but does not provide prompt deletion revocation; close on deletion and define fail-closed/reconciliation behavior |
| S11 | ~~Contact/access-request IP-limit defect~~ **RESOLVED by #911** | `userInviteResolver.ts:529,571` (now uses `visitorIp`) | IP limits now apply via the trust-proxy guard; only the guarded pattern is relevant here |
| S12 | [main] does not maintain `emailVerified` on invite completion/address change, and setup-created admins receive `true` without an inbox challenge. [branch] partially maintains the flag: invite completion sets it true and email change clears it; setup-created, legacy, and changed addresses still need a verification challenge on both | `userInviteResolver.ts:925-930`; `userResolver.ts:888`; `app/setup/instanceSetup.ts:21-35,58-67`; upstream/branch diff | Current-address verification is a deletion prerequisite; do not treat either the partial [branch] fix or an administrative flag assertion as proof of inbox ownership |
| S13 | No consolidated data-access or portable-copy rights flow | repo-wide resolver/frontend search; Solid API removed | Requires a separate secure rights-request design, not membership “access requests” |
| S14 | Frontend session material is stored in `localStorage` and JavaScript-readable cookies; proxy renewal updates only `qv-token`, its JWT parser has no access-token-type allowlist, and logout is path-dependent—several inline handlers leave the refresh token and both cookies behind | `quotevote-frontend/src/lib/auth.ts:27-67`; `quotevote-frontend/src/proxy.ts:28-58`; `quotevote-frontend/src/lib/auth/jwtSession.ts:47-92,121-160`; `quotevote-frontend/src/components/CustomButtons/SettingsIconButton.tsx:30-39`; `quotevote-frontend/src/components/Sidebar/Sidebar.tsx:90-100`; `quotevote-frontend/src/components/settings/SettingsContent.tsx:252-260` | Server status enforcement must remain authoritative; reject deletion tokens in proxy parsing and backend auth, use shared comprehensive cleanup at redemption, test split-state renewal/reconciliation and every logout path, and never equate a proxy redirect with revoked API access |
| S15 | Original CSRF assessment understated existing [main] defenses — **CORRECTED:** Apollo's default CSRF prevention is active and #918 pins simple-request refusals; frontend cookies use `SameSite=Lax`. This does not address token replay, mail scanners, or all XSS | `app/apolloServer.ts:21-39`; `__tests__/integration/csrf.integration.test.ts:32-112`; `quotevote-frontend/src/lib/auth.ts:37-65` | Retain JSON/preflight/CORS defenses and add scanner-safe, explicit non-GET, atomic single-use redemption; #918 is a mitigation baseline, not deletion authorization |

---

## What Exists to Build On

P1-P10 are **[main]** precedents. P11 is explicitly **[branch]** and must not be attributed to upstream `main`.

- **P1 — Limited-purpose email links:** password reset verifies type, expiry, and a password fingerprint (`authentication.ts:106-178`). Its atomic password-hash compare-and-swap race guard originated in **#823**, with the race test corrected in **#828** (`userResolver.ts:699-715`), not #845.
- **P2 — Atomic invitation claim:** `completeSignup` conditionally changes a pending, unexpired invite to accepted; only one concurrent request can win (`userInviteResolver.ts:891-917`). This is the closer model for deletion redemption.
- **P3 — DB-backed rate limiting:** shared restart-safe counters and a GraphQL error wrapper exist, with the fail-open caveat above.
- **P4 — Server-derived identity:** context hydration and Terms records demonstrate server-trusted user IDs and server constants.
- **P5 — Refresh DB re-check:** user existence, status, and password fingerprint are checked before access renewal (`authentication.ts:431-477`).
- **P6 — Roles and audit read models:** `requireRole` and admin-only `staffActions` provide authorization precedents, not D7/D8 completion.
- **P7 — Disabled-account enforcement:** useful transport precedent, qualified by WebSocket lookup failures and in-flight work.
- **P8 — Actual password gate:** `confirmCurrentPassword` is the correct D2 freshness primitive when called during the deletion request itself.
- **P9 — Append-only schema precedent:** `StaffAction` demonstrates event shape and restricted read access; its best-effort reliability must not be copied.
- **P10 — Narrow-allowlist enforcement:** Terms gating demonstrates transport-wide operation restrictions; the privacy-rights allowlist must be broader and independent of consent.
- **P11 — [branch] Deletion-state/email-flag prerequisites:** the limited substrate inventoried in §1.7 may be reused only after focused implementation review. It is not part of the stated upstream baseline and does not implement deletion.

---

## Proposed D2 Technical Requirements (PROPOSED)

All items below are **design proposals for Stage B**, not implemented behavior.

1. **Fresh authentication at the action:** `requestAccountDeletion` and every resend require `currentPassword` and invoke the same bcrypt comparison/rate-limit pattern as `confirmCurrentPassword`. Successful refresh, login timestamp, access-token `iat`, and recent token renewal do not count.
2. **Server-side deletion job and token record:** create one job bound to `userId`, current verified email, state, generation, expiry, and disclosure version. Generate a cryptographically random token ID/secret; store only a keyed hash or equivalent verifier. A 30-minute JWT may carry `type: 'account_deletion'`, `jobId`, `userId`, `generation`, and `jti`, but the DB record decides currency and single use.
3. **No timestamp-only invalidation:** JWT `iat` has seconds precision and cannot by itself serialize same-second resends, cancellation, or redemption. Resend atomically increments `generation` and replaces the stored token hash while state is `email_pending`. Old generations and hashes fail.
4. **Scanner-safe, atomic redemption:** opening the email link performs no mutation. An explicit JSON non-GET confirmation redeems it through the existing Apollo preflight/CORS boundary. One conditional transaction/compare-and-swap checks `jobId`, `userId`, `type`, `generation`, token hash, `expiresAt > now`, and `state = email_pending`, then marks the token used and enters `deletion_in_progress`. Exactly one concurrent redemption wins; cancellation and resend use the same state/generation predicate. Cancellation requires an authenticated context user matching the job owner and never accepts a client-selected target ID.
5. **Deletion tokens are not sessions:** `verifyToken` must explicitly reject `account_deletion`, alongside invite/reset/refresh types. The Next.js proxy's `resolveJwtSession` must also reject that type in `qv-token` (in both verified and unverified routing modes), and `qv-refresh` must never accept or be populated with it. Deletion redemption uses its own verifier and never issues access/refresh tokens. Tests must try the deletion token against HTTP GraphQL, WebSocket connection params, `/auth/refresh`, password reset, invite signup, ordinary data-export download paths, and the Next.js proxy route-session/renewal paths.
6. **Irreversible account state:** if approved through the requested separate implementation review, build on this [branch]'s `deletion_in_progress` enum, non-active request gates, and conditional staff writes; otherwise implement equivalent behavior explicitly on the approved Stage B baseline. The proposed redemption transaction must actually enter that state and keep it inaccessible through retries/partial failures; no staff mutation may overwrite or cancel deletion. A terminal tombstone/deleted state follows the O3 schema decision. These prerequisites do not themselves implement deletion and are not Stage B authorization.
7. **Revocation plus execution fencing:** at redemption, close the member's sockets and block new requests. Change the session guard or add a deletion-specific revocation mechanism so repeated lookup failures cannot leave socket access until the independent JWT-expiry timer fires—normally up to the remaining 15-minute token life. That bounded delay still requires active close plus fail-closed/reconciled deletion handling. Before destructive steps, fence new writes with job/status generation checks and drain or bound already-running operations; completion verifies that no pre-redemption operation can still commit. Backend enforcement must reject API refresh and new work even if the frontend proxy still holds an unexpired cookie. Immediately after confirmed redemption, the frontend should remove `token`/`refreshToken` and expire `qv-token`/`qv-refresh` as best-effort hygiene, but cross-browser cleanup failure must not change the verified server-side outcome.
8. **Rate limits and secrecy:** apply per-account/email and trust-proxy-guarded IP limits, generic errors, no token in GraphQL responses/logs/analytics/referrers, and explicit degraded-mode behavior. Send only to the currently verified address.
9. **Verified-email lifecycle:** [main] lacks flag maintenance on invite completion/address change; [branch] sets verification after address-bound invite completion and clears it when the address changes. Still required on either baseline: verify a new address before using it for deletion/export delivery, provide a current-address challenge for setup-created admins and legacy/provenance-unknown accounts, and record sufficient verification provenance. A setup-created admin's `emailVerified: true` is not challenge evidence. Do not bulk-mark those accounts verified without evidence.
10. **Reliable D8 ledger:** persist job creation, disclosure, issuance, resend, cancellation, redemption, every operation attempt, verification query/result, retained-evidence outcome, and final sweep. A ledger failure prevents the associated state transition. `completed` requires verified active-system and retained-record outcomes only.
11. **Independent receipt delivery:** after `completed`, send the receipt to the former verified address using minimized, separately justified processing. Delivery failure sets `receipt_status = delivery_failed` with independent retry/alert; it never changes deletion back to incomplete and never triggers data restoration.
12. **D7 restricted evidence (2026-12-16 amendment):** isolate only incident-specific material while ordinary deletion continues. Use the trusted valid email-link activation instant as an immutable server UTC `authorizedAt` timestamp. Require designated reviewer permission, specific justification, qualification timestamps, lawful-exception scope/termination approval, least-privilege access, and tamper-evident append-only access/use audits. Unqualified/unreviewed evidence expires automatically after **14 elapsed days** from valid authorization; affirmatively qualified evidence is capped at **30 elapsed days** from the same authorization, inclusive of screening, and earlier when purpose ends; longer retention requires a separate documented lawful exception. Retries, delayed completion, partial failures, late reports, and backup restoration never reset either clock. The separate author-deleted-public-text quarantine (item-level **30 elapsed days** from content deletion, never from later account deletion) is conditional and **blocked from implementation** pending affirmative legal/engineering approval and updated disclosures; assess its access security without enabling it. Any deviation requires founder approval.
13. **Data rights without revised-Terms consent:** provide access, portability, erasure/deletion, cancellation, request-status, and manual-support paths outside the Terms acceptance requirement. Use fresh identity verification, representative review, third-party redaction, and expiring secure delivery.
14. **No admin target override or discretionary self-service approval:** the self-service flow always targets the authenticated member, and a standard verified request proceeds without waiting for discretionary administrator approval. Any future staff-initiated legal/moderation workflow is separately authorized and audited.
15. **Solid boundary:** no v2.0 disconnect step. Preserve the legacy `SolidConnection` production-data check for Deliverable 1 and revisit integration only under the v2.1 decision.

---

## Review Details: Tokens, Revocation, Email and Completion

### 6.1 Concurrent token outcomes

The proposed state predicates must make the following outcomes deterministic:

| Race / event | Required outcome |
|---|---|
| Two identical redemption requests concurrently | One transition succeeds; the other returns the same invalid/already-used result without running deletion twice |
| Redemption vs cancellation | Whichever conditional transition commits first wins; cancellation after redemption is impossible |
| Redemption vs resend | Resend cannot rotate a token after redemption; old token cannot redeem after resend |
| Two resends in the same second | Distinct generations/hashes; only the latest committed generation is valid |
| Mail scanner opens link, then member confirms | Scanner consumes nothing; explicit confirmation can still redeem once |
| Expired, wrong-account, wrong-action, altered, or replayed token | Rejected before account status or deletion data changes |
| Database/ledger failure during redemption | No partial “token used but account active” or “account blocked without ledger” state |

### 6.2 Revocation guarantee boundary

The [main] disabled-account guarantee and the broader [branch] non-active-account guarantee are **new-request enforcement**, not a distributed stop-the-world guarantee. Stage B must test: a resolver already past hydration, a long-running export, a subscription event already queued, a socket whose account lookup repeatedly fails, and a deploy/restart between redemption and cleanup. Browser cases must include an unexpired access `qv-token` that still passes the proxy route check while GraphQL refuses hydration, a deletion JWT rejected rather than accepted as `qv-token`, proxy renewal leaving a fresh `qv-token` beside stale `localStorage` and an unchanged `qv-refresh`, a backend `qv-refresh` renewal refusal and subsequent browser reconciliation, another tab/device whose local tokens cannot be cleared, and best-effort removal of both `localStorage` keys and both cookies immediately after confirmed redemption. The design must bound or fence each path before claiming that partial failures leave the account inaccessible; frontend redirect or storage behavior alone is never that proof.

### 6.3 Legacy and changed email addresses

- **New invited accounts:** on [main] and [branch], invite completion demonstrates control of that address at that time; only [branch] persists that evidence by setting `emailVerified: true`. A verified-at/verified-address fingerprint would provide stronger provenance but is not currently stored on either baseline.
- **Setup-created administrators:** [main] setup checks email syntax and writes `emailVerified: true` without sending a challenge (`app/setup/instanceSetup.ts:21-35,58-67`). Treat this as an administrative assertion, not proof of current inbox control; require a fresh current-address challenge before deletion or export delivery just as for legacy/provenance-unknown accounts.
- **Legacy accounts:** `emailVerified` may be false, stale, or absent. Require a fresh email challenge before deletion; optionally record a verified-at/verified-address fingerprint after success. Production counts and historical provenance remain unknown.
- **Email change:** [branch] immediately marks the new address unverified; [main] does not. The [proposed] flow sends a challenge to the new address and prevents deletion/data-export delivery until it succeeds. Current-password confirmation protects the change but does not verify ownership of the new inbox.
- **Post-completion receipt:** preserve only the minimum receipt destination needed for D8, separately from the live account email field and subject to retention/legal review.

### 6.4 Ledger and receipt independence

`StaffAction` proves an append-only record shape but explicitly tolerates missing audit rows. D8 cannot: if a deletion operation or verification cannot be recorded reliably, the job remains pending/failed and cannot complete. Conversely, once every required outcome is verified, a SendGrid outage must not make the deletion itself incomplete. Model `deletion_status = completed` and `receipt_status = pending|sent|failed` as separate facts.

---

## D7 Restricted-Evidence Authorization Assessment

Detailed retention calculations and legal analysis remain in Deliverables 3/4. This section covers authorization and security, updated for the **2026-12-16 D7 amendment** (valid email-link activation as anchor; 14/30 elapsed-day windows; conditional quarantine). Every missing behavior below is **[proposed]**, not implemented on [main] or [branch].

| Concern | Verified current behavior | Missing Stage B behavior (PROPOSED) |
|---|---|---|
| Report creation | Authenticated `reportUser` derives reporter from context and creates a pending report (`userResolver.ts:1225-1313`) | Incident-to-evidence binding and minimal-context capture; no full-account copy |
| Report reading | `getUserReports` requires moderator/admin and returns reporter, reason, description, severity, notes (`userResolver.ts:399-452`) | Separate restricted-evidence read permission; invite approvers and ordinary members denied; field-level reporter confidentiality where justified |
| Trusted authorization timestamp | No deletion-link workflow; no immutable deletion-authorization event exists. JWT `iat` and token issuance timestamps are not trusted deletion-authorization anchors | Persist a trusted server UTC `authorizedAt` instant atomically with explicit redemption/valid email-link activation and the ledger entry; immutable thereafter; no client/clocks skew or token issuance timestamp substitutes for it |
| Immediate revocation / concurrent requests | [main] disabled-only request/refresh/WS gates; no deletion state. [branch] distinct `deletion_in_progress` state and conditional staff writes, but no redemption/atomic path. No deletion API exists | Atomic conditional redemption (job/user/token type/generation/hash/expiry/state) so exactly one concurrent request wins; commits `deletion_in_progress` and `authorizedAt` in one fail-closed unit; immediate active revocation, socket close, fail-closed lookup reconciliation, and in-flight fencing/draining |
| Qualifying an investigative hold | No hold model, qualification mutation, or reviewer record | Designated moderator/admin permission, credible safety or serious/material ToS justification, reviewer ID/time, and “preliminary, not misconduct” semantics; allegations separated from verified findings |
| Preliminary screening expiry | Report `status` exists; no preliminary evidence store or expiry worker | Automatic expiry/purge of unqualified or unreviewed isolated evidence at **14 elapsed days (14×24h)** from valid authorization, independent of staff action and absent separately documented lawful grounds; verified purge event |
| Qualified evidence maximum | No qualified-evidence retention or expiry enforcement | Maximum **30 elapsed days (30×24h) from the same valid authorization**, inclusive of the 14-day screening period; automatic expiry at the cap (earlier when justified purpose ends), even if moderation is backlogged; verified purge event |
| Lawful exceptions | No exception model or approval path | Narrow documented legal obligation/obligation reference, scope, authorized reviewer, access controls, separate termination/expiry rule, and no automatic extension from a report alone or by delayed deletion completion |
| Evidence storage | `UserReport`/`BotReport` live in ordinary collections; no isolated evidence store (`prisma/schema/social.prisma:77-116`). No isolated public-text quarantine store | Separate encrypted/restricted storage, minimum necessary incident item/context, no unrelated profile/votes/DMs, no public/general GraphQL exposure; quarantine access requires separate explicit approval and isolation controls |
| Access/use audit | `StaffAction` is admin-readable and best-effort; no per-view evidence audit | Reliable tamper-evident append-only read/export/qualify/extend/purge audit with actor identity, trusted timestamp, incident, purpose, outcome, and restricted audit access; audit failure must not silently authorize/continue access |
| Retry / restore / TTL behavior | Backup tooling exists (`scripts/db-backup.ts`; `scripts/backup-job.sh`; `scripts/db-restore.ts`) but no D7 expiry or deletion replay tied to restore pipeline; TTL enforcement is absent | Retries, delayed completion, partial failures and restored data never reset either clock. Restored deletion and evidence-expiry outcomes replay **before** restored data becomes available to ordinary application use; expired holds stay expired |
| Ordinary deletion during screening | No deletion workflow | Isolate incident evidence in parallel; never pause unrelated account/data deletion for a report hold or require a copy of the entire account |
| Late reports / restored data | No D7 late-report or restore-replay implementation | Late report cannot restart an expired clock or create a persistent copy without separate lawful approval; access only lawfully surviving material/within remaining quarantine lifetime (if authorized) |
| Conditional author-deleted public-text quarantine | Soft-deleted public content remains in ordinary stores with `deleted` flags; no isolated/restricted quarantine and no item-level expiry. Coarse model: `Post`/`Comment`/`Quote`/`Message` soft-delete fields | **Do not implement or enable** until affirmative legal and engineering approval: item-level max **30 elapsed days from trusted content-deletion event**, never from subsequent account deletion; excludes whole account/credentials/social graph/voter history/DMs; restricted access only with specific credible serious-misconduct report and audited purpose; overlaps use earliest applicable ordinary expiry absent documented lawful exception; notices, isolation, backup/processor treatment, Article 9/17 assessment and safer alternatives required |

**Authorization rule:** general staff roles are a starting point, but D7 requires purpose-bound permissions and audited actions. An admin's broad role override must not make restricted evidence publicly queryable, bypass expiry, enable the quarantine, or permit an undocumented indefinite hold. The 14-day/30-day policy windows are Stage B design requirements and do not themselves establish GDPR compliance; legal review remains required.

---

## Data Access and Portability Assessment

“Access requests” in `userInviteResolver.ts` are **membership invitations**, not privacy/data-subject access requests. Ordinary GraphQL queries expose application data, but repo-wide inspection found no consolidated member data-access request, portable-copy generation, representative rights workflow, secure export download, or rights-request audit trail. The Solid portable-state library was removed in #908 and is not a live rights mechanism; legacy records (if any) are deferred to v2.1.

| Requirement | Current state | Required conditional design |
|---|---|---|
| Member identity verification | Password/current-password and email-link primitives exist; no rights flow | Fresh password verification proportional to export sensitivity; current-email challenge for delivery; no reliance on token age alone |
| Server-trusted scope | Context identity is available | Request and export jobs bind to context user ID; no arbitrary `userId` export argument |
| Authorized representatives | No rights workflow | Human verification of representative authority and member identity where required; minimized proof, restricted storage, access audit, and no automated client-supplied “on behalf of” identity |
| Other members' information | Ordinary visibility rules vary by content type | Per-category access matrix and legal review; exclude/redact other members' profile IDs, reporter identities, private correspondence not lawfully disclosable, confidential moderation material, and unrelated content |
| Portable-copy contents | No export schema/job | Versioned structured export covering the member's eligible profile, authored content, relationships, votes/history, and applicable metadata; exclude password hashes, tokens, secrets, internal role/audit data, and other members' protected data |
| Secure generation and delivery | SendGrid email exists; no download flow | Generate in an isolated job, encrypt/protect at rest, short-lived single-use account-bound download authorization, no public URL or email attachment, expiry/deletion verification, and access audit |
| Rights during Terms reacceptance | Only `termsStatus`/`acceptTerms` survive the dormant gate | Add privacy-rights operations and manual support to a transport-independent allowlist; never require revised-Terms acceptance to request access, portability, or erasure |
| Erasure/access interaction | Neither flow exists | Define consistent identity/job records, prevent an export from resurrecting deleted data, redact surviving “Deleted member” attribution, and handle valid exceptions independently |
| Verification and evidence | No export tests or production validation | Synthetic tests for identity, representative denial, third-party redaction, token replay/expiry, download authorization, Terms gate, deletion overlap, and export-file purge; production behavior remains unverified |

---

## Manual and Exceptional Paths

**[main] Current baseline:** no consolidated representative-review, manual privacy-rights recovery, or manual identity-verification workflow was found. Password reset is a limited verified-email recovery precedent, not a complete alternative erasure/access path. The required manual assurance level, acceptable proof, responsible support owner, and audit/retention procedure remain unresolved and require focused Stage B/operator/legal decisions. The following procedures are **[proposed]**, not current behavior:

- **[proposed] Legally authorized representatives:** human review verifies authority and applies the same policy scope. Proof is minimized, separately restricted, and audited. Automation never trusts a client-supplied representative identity. Representative access to a portable copy requires a separate disclosure decision, not merely authority to request deletion.
- **[proposed] Manual identity verification / recovery:** if the member cannot receive email, use verified email recovery or a documented manual identity-verification procedure. A valid erasure/access request needs an appropriate alternative path; no unverified support assertion is sufficient. The assurance level, proof requirements, support ownership, and audit trail must be explicitly approved before use.
- **[proposed] Rights requests under revised Terms:** access, portability, deletion, cancellation, status, and support remain available through the privacy-rights lane without revised-Terms acceptance.
- **[main] OAuth-specific behavior:** no v2.0 social sign-in exists. Solid is deferred to v2.1; only legacy-data inventory applies.

---

## Follow-up Issue Candidates

Focused follow-up candidates and their current status. Except for the explicitly marked isolated prerequisites, these are not implemented by #818 and remain subject to the Stage A/Stage B approval gates. Per the final #818 review, the [branch] runtime prerequisites are review artifacts only: separate them into focused implementation issues/PRs for review with @motirebuma rather than treating their presence on the Stage A documentation branch as merge or Stage B authorization. Once that split exists, replace the [branch] working-tree provenance with the focused PR/commit references; a Stage A-only documentation branch must not depend on retaining the runtime patch.

**Possible follow-up implementation issues (separate from this Stage A doc/PR, not #818 scope):** (1) account-status enum + generalized non-active request/WebSocket gates; (2) conditional staff disable/enable guards for `deletion_in_progress`; (3) invite-completion/email-change `emailVerified` lifecycle hardening and admin UI status labeling. These are possible follow-ups for independent review with @motirebuma and must not be bundled into the #818 Stage A documentation deliverable.

- **F1/F2:** ~~Disabled-account enforcement and staff disable/enable~~ **RESOLVED for moderation on [main] by #835**, with the deletion-state and WebSocket qualifications above. Generalized non-active gates and conditional deletion-safe staff transitions are [branch], not #835 behavior.
- **F3:** Reliable D8 deletion/verification ledger; `StaffAction` is a schema precedent only.
- **F4:** ~~Basic WebSocket session guard~~ **RESOLVED by #835/#793**; remaining deletion follow-up is fail-closed/reconciled socket revocation and in-flight operation fencing.
- **F5:** Deletion request/resend with direct current-password presentation, current-email verification, scanner-safe link, atomic generation/single-use record, and SendGrid delivery.
- **F6:** ~~Live Solid disconnect~~ **obsolete for v2.0**; retain only the legacy `SolidConnection` inventory check.
- **F7:** **PARTIALLY IMPLEMENTED IN THIS BRANCH:** dedicated `deletion_in_progress` enum, non-active auth gates, and conditional staff transitions exist with unit and real-Mongo integration tests. Still required: atomic redemption, active/fail-closed socket revocation, partial-failure access fencing/draining, and terminal-state handling.
- **F8:** **PARTIALLY IMPLEMENTED IN THIS BRANCH:** invite completion sets `emailVerified` and email change clears it. Still required: setup-admin/new-address/legacy verification challenges, verification provenance, and deletion/export enforcement.
- **F9:** D7 restricted-evidence storage, qualification/lawful-exception authorization, access/use audit, and verified expiry.
- **F10:** Data-access/portable-copy request, redaction, representative review, secure delivery, and Terms-independent privacy-rights lane; define the manual-recovery assurance level, acceptable proof, support ownership, and audit/retention procedure.

**Externally tracked:** #892 was resolved by #911 (trust-proxy guard now applies contact/access-request IP limits). #851–#855 own the earlier general privacy findings; #876 resolved public post-chat read-receipt exposure and #877 resolved live deleted-message updates. #107's merged #918 CSRF/header/XSS baseline is assessed here, not re-proposed as #818 implementation work. No duplicate implementation issue is proposed for those items.

---

## Evidence Index

Source references revalidated on this branch on 2026-12-16 against the `upstream/main` `0ae2d2df` baseline. These are source-code claims, not production-database or deployment verification. A [main] row identifies behavior present at that baseline even where the working-tree citation now also contains [branch] lines; `git diff 0ae2d2df..HEAD` is the provenance cross-check.

| Concern | Provenance | Location |
|---|---|---|
| Login/access-token issuance | [main] | `app/data/utils/authentication.ts:258-335` |
| Refresh without password presentation | [main]; [branch] broadens only the status predicate | `authentication.ts:385-477` |
| Token verification/type rejection | [main] | `authentication.ts:491-510` |
| Password-reset token and #823/#828 race guard | [main] | `authentication.ts:106-178`; `userResolver.ts:664-715` |
| Invite binding and atomic claim | [main]; [branch] changes status/verification writes, not the claim precedent | `app/data/utils/memberInvite.ts:20-34`; `userInviteResolver.ts:866-944` |
| Current-password gate | [main] | `userResolver.ts:170-193,872-884` |
| Context hydration and disabled-account handling | [main]; [branch] generalizes non-active handling | `app/context.ts:39-69,115-153`; upstream/branch diff |
| WS gates and account-status callback | [main] disabled gate; [branch] generalized non-active gate | `app/subscriptions.ts:51-137`; upstream/branch diff |
| WS lookup-failure behavior and independent JWT-expiry bound | [main] and [branch] | `app/data/utils/wsSession.ts:56-77` |
| Ownership/admin exceptions | [main] | `userResolver.ts:738-771,983-989`; `chatResolver.ts:430-455` |
| Staff disable/enable paths | [main] paths; [branch] conditional deletion-safe writes | `userResolver.ts:1315-1414`; upstream/branch diff |
| AccountStatus definitions | [main] baseline values; [branch] `deletion_in_progress` addition | `prisma/schema/enums.prisma:3-9`; `app/data/models/User.ts:33-37`; upstream/branch diff |
| Email verification defaults and setup-admin assertion without challenge | [main] | `prisma/schema/user.prisma:24-26`; `app/data/models/User.ts:25`; `app/setup/instanceSetup.ts:21-35,58-67` |
| Invite completion sets `emailVerified: true` | [branch] only | `userInviteResolver.ts:870-930`; upstream/branch diff |
| `updateUser` clears `emailVerified` on email change | [branch] only | `userResolver.ts:837-888`; upstream/branch diff |
| Frontend `localStorage` and `qv-token`/`qv-refresh` writes/helper cleanup | [main] | `quotevote-frontend/src/lib/auth.ts:27-67`; `quotevote-frontend/src/lib/auth/session.ts:45-95` |
| Comprehensive versus inline logout paths | [main] | `quotevote-frontend/src/components/LogoutPage.tsx:19-32`; `quotevote-frontend/src/components/CustomButtons/SettingsIconButton.tsx:30-39`; `quotevote-frontend/src/components/Sidebar/Sidebar.tsx:90-100`; `quotevote-frontend/src/components/settings/SettingsContent.tsx:252-260`; `quotevote-frontend/src/store/useAppStore.ts:162-169` |
| Apollo Bearer header, JSON/credentials mode and WS token source | [main] | `quotevote-frontend/src/lib/apollo/apollo-client.ts:45-84,120-137` |
| Frontend proxy cookie routing, token-type boundary, access-only proxy renewal and split browser state | [main] | `quotevote-frontend/src/proxy.ts:28-58`; `quotevote-frontend/src/lib/auth/jwtSession.ts:47-92,121-160`; `quotevote-frontend/src/lib/auth/session.ts:45-95,102-158` |
| Apollo default CSRF boundary and #918 integration proof | [main] | `app/apolloServer.ts:21-39`; `__tests__/integration/csrf.integration.test.ts:32-112` |
| Non-JSON `/auth/login` and `/auth/refresh` rejection | [main] via #918 | `app/data/utils/authentication.ts:343-357,431-436`; `__tests__/integration/csrf.integration.test.ts:92-112` |
| CORS and framework-header configuration | [main], including #918 | `app/server.ts:26-29,56-68`; `quotevote-frontend/next.config.ts:36-37,72-128` |
| CSP and citation sanitization; remaining `unsafe-inline` qualification | [main], including #918 | `quotevote-frontend/src/lib/security/csp.ts:5-32`; `quotevote-frontend/src/components/Post/PostCard.tsx:93-97,344-361` |
| Admin deletion-state label/action suppression | [branch] only | `quotevote-frontend/src/components/Admin/BotListTab.tsx:146-232,241-299`; `quotevote-frontend/src/types/admin.ts:5-49` |
| Staff audit model and best-effort writer | [main] | `app/data/utils/staffActions.ts:1-36`; `prisma/schema/user.prisma:97-110` |
| Admin-only staff-action reads | [main] | `app/data/resolvers/staffResolver.ts:94-120` |
| Report create/read authorization | [main] | `userResolver.ts:399-452,1225-1313` |
| Report storage | [main] | `prisma/schema/social.prisma:77-116` |
| Roles | [main] | `app/data/utils/requireRole.ts:11-45` |
| Terms gate | [main] | `app/data/utils/termsAcceptance.ts:18-20,39-77`; `context.ts:142-144`; `subscriptions.ts:117-123` |
| Reset rate limits / trust-proxy guard | [main] | `userResolver.ts:599-665`; `rateLimiter.ts:86-115` |
| Post-chat read-record filtering (#876) | [main] | `chatResolver.ts:130-143,234,479-568` |
| Live author-tombstone delete event (#877) | [main] | `chatResolver.ts:430-455` |
| SendGrid log redaction | [main] | `app/data/utils/send-grid-mail.ts:95-125,225-267` |
| Backup tooling (#870/#902/#919); operations still unverified | [main] | `scripts/db-backup.ts:1-118`; `scripts/backup-job.sh:1-26`; `scripts/db-restore.ts:1-13` |
| Solid (removed in #908; legacy records only) | [main] | legacy `SolidConnection` records; December 7 decision recorded in #818 review |
| Data access/portability absence | [main] and [branch] | repo-wide search of backend resolvers/schema and frontend; no rights/export/download flow found |

---

## Isolated Verification Evidence

Executed 2026-12-14 against this working tree, based on `upstream/main` `0ae2d2df`, using Node 24 and pnpm 9.15.9. These are local synthetic/source checks, not production verification. The totals below cover the **whole working tree**: upstream regression coverage plus [branch] prerequisites. They are not an upstream-`main`-only run.

| Check | Verified whole-working-tree result on 2026-12-14 |
|---|---|
| Backend static/contract checks | `lint`, `type-check`, `build`, `check:contract` (91 frontend documents, no problems), and `prisma:validate` passed; `prisma:generate` also completed |
| Backend Jest | **177 suites passed; 2,155 tests passed, 2 skipped**; coverage thresholds satisfied |
| Real-Mongo Prisma integration | **14 suites / 111 tests passed** against a disposable MongoDB 7 replica set |
| Frontend static/schema checks | `lint` passed with 0 errors (3 unrelated existing warnings), `type-check` passed, and all 90 GraphQL documents validated |
| Frontend Jest | **249 suites passed; 2,773 tests passed, 2 skipped** under `TZ=UTC` |
| Frontend production build | Passed with a dummy local `NEXT_PUBLIC_SERVER_URL` solely to satisfy the required build-time configuration |

The following provenance breakdown identifies notable coverage **included in, not additional to**, those totals:

| Provenance | Focused evidence and boundary |
|---|---|
| [branch] | `__tests__/integration/prisma-account-status.test.ts` verifies that the new deletion state cannot be enabled/disabled by staff and that concurrent staff/deletion transitions cannot leave the target accessible. This ran only against the disposable database and branch schema |
| [branch] | Focused additions in `__tests__/unit/authentication.test.ts`, `context.test.ts`, `subscriptions.test.ts`, `resolvers/userResolver.test.ts`, `resolvers/userInviteResolver.test.ts`, `setup/instanceSetup.test.ts`, `graphql-types.test.ts`, and `staffRoles.test.ts` cover the generalized gates/writes and schema additions. These files also contain upstream regression tests; the whole-suite totals must not be attributed entirely to #818 |
| [branch] | `quotevote-frontend/src/__tests__/components/Admin/BotListTab.test.tsx` covers the admin deletion-state presentation/action behavior; it does not test backend deletion |
| [main] | `__tests__/integration/csrf.integration.test.ts` is upstream #918 coverage included in the backend Jest run. It supports §1.5's transport claims, not any [branch] prerequisite or deletion-flow claim |

The integration database and its synthetic records were removed after the run. No production database or real account was touched, no real email provider was called, and no end-to-end deletion flow was executed because that flow remains unimplemented. These results verify only the described prerequisites and existing regression suite; they do not close the proposed D2/D7/D8 implementation gaps. The 2026-12-16 revision changed documentation and source citations only; it did not execute a new test run or alter the recorded results.
