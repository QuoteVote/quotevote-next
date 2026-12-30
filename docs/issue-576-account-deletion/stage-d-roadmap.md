# Stage D: Production Deployment Roadmap

**Issue:** [#576 Document and Validate a Verified Account Deletion Runbook](https://github.com/QuoteVote/quotevote-next/issues/576)  
**Purpose:** Deploy account deletion feature to production safely  
**Entry Gate:** Stage C complete, all tests passing, security/privacy validated  
**Exit Gate:** Feature live in production, monitoring active, operations team trained

**Status (2026-12-29):** Not started — the self-service deployment described below has not begun. Every Stage A deliverable is **In Progress** in an open PR (Deliverable 1 #984, 2 #985, 3 #987, 4 #988, 5 #972 approved but not merged, 6 #989; none merged, none accepted or implemented; #983 merges last). **2026-12-25 launch scope update (top of #576):** v2.0 already handles account closure and eligible deletion requests through the **manual email process** in #566 — the published Privacy Notice at `/privacy` (live since #970 on 2026-12-24) tells members to email `admin@quote.vote` and promises a reply within 30 days — and intake, operator handling and the request log are tracked in #819. That process is running as an operation, not as this Stage D deployment; items in Phase 1.2 on training, escalation and contact information are placeholders for it and are tracked privately. D7 operations below follow the 2026-12-16 amendment as narrowed by that update: the 14-day screening window and 30-day ordinary maximum apply, in future incident-evidence design, **only to credible reports of serious misconduct or safety issues** and are **design criteria until they are enforceable and verified**. Any separate quarantine for member-deleted content is **out of release and current implementation scope**; the earlier conditional proposal is historical context only and does not authorize implementation or changes to live retention. Note also that the Privacy Notice is **already published** (#970) and #566 is closed as done, so "Privacy Notice accurate" items below are about keeping the live copy true, not about publishing it.

---

## 🔐 Prerequisites (Before Starting)

- [ ] Stage C testing and validation complete
- [ ] All tests passing (unit, integration, e2e, security, privacy, performance)
- [ ] Security review complete and approved
- [ ] Privacy review complete and approved
- [ ] GDPR compliance verified (or gaps documented and approved by legal)
- [ ] Privacy Notice accuracy verified against the live page at `/privacy` (#970, published 2026-12-24; #566 closed as done)
- [ ] Founder/policy approval received for production deployment
- [ ] Legal approval received (if required)
- [ ] Responsible operator assigned
- [ ] Manual v2.0 process operating as described by the published notice (#819): mailbox owner and backup, operator with production access, escalation contact, ownership-verification method, restricted request log, and a reply within 30 days recorded for every request
- [ ] Operator runbook complete
- [ ] Troubleshooting guide complete
- [ ] Escalation procedures documented
- [ ] Monitoring and alerting configured
- [ ] Backup and restoration procedures documented
- [ ] Rollback plan documented

---

## 📋 Phase 1: Pre-Deployment Preparation

### 1.1 Documentation Review

- [ ] Review Stage A deliverables (final versions)
- [ ] Review Stage B implementation documentation
- [ ] Review Stage C test results
- [ ] Review security assessment
- [ ] Review GDPR analysis
- [ ] Review Privacy Notice readiness assessment
- [ ] Verify all open questions from Stage A resolved
- [ ] Verify all focused follow-up issues from Stage C addressed or documented

### 1.2 Operational Readiness

- [ ] Assign responsible operator(s) for account deletion
- [ ] Train operator(s) on deletion workflow
- [ ] Train operator(s) on moderation evidence workflow (D7)
- [ ] Train operator(s) on manual identity verification procedures
- [ ] Train operator(s) on legally authorized representative workflows
- [ ] Train operator(s) on troubleshooting common failures
- [ ] Train operator(s) on escalation procedures
- [ ] Confirm the manual v2.0 process roles the published notice depends on (#819): mailbox owner and backup, operator with production access, escalation contact, ownership-verification method, restricted request log location and access
- [ ] Document operator contact information
- [ ] Document on-call schedule for deletion-related issues

### 1.3 Infrastructure Readiness

- [ ] Verify database backups are current (backup job tooling exists since #870; deployed schedule, keep period, archive location and restore-test history are infra facts — O7)
- [ ] Verify backup restoration procedures tested (`pnpm db:restore --drop-after` into a separate empty database exists since #870; whether it has been run against a production backup is an infra fact — O7)
- [ ] Verify monitoring and alerting configured
- [ ] Verify logging infrastructure ready
- [ ] Verify email service (SendGrid) configured for production
- [ ] Verify email templates reviewed and approved
- [ ] Verify rate limiting configured
- [ ] Verify session management configured
- [ ] Verify audit logging configured

### 1.4 Deployment Planning

- [ ] Create deployment runbook (step-by-step)
- [ ] Identify deployment window (low-traffic period)
- [ ] Identify rollback triggers
- [ ] Identify rollback procedures
- [ ] Identify communication plan (team notifications)
- [ ] Identify stakeholder notification plan
- [ ] Create deployment checklist
- [ ] Review deployment checklist with team

**Issue Requirements:**
- [ ] "A responsible operator is assigned"
- [ ] "Deletion and restoration verification is demonstrable"
- [ ] D8: "Verify restored-backup deletion replay before restored data becomes available to ordinary application use"

**Essay Principles:**
- [ ] "Distinguish live-system verified completion from later restricted backup/processor expiration"
- [ ] "Separate live-system verified completion from later restricted backup/processor expiration"

---

## 📋 Phase 2: Staging Deployment

### 2.1 Staging Environment Setup

- [ ] Deploy Stage B implementation to staging environment
- [ ] Apply database migrations to staging
- [ ] Configure staging environment (email service, rate limiting, etc.)
- [ ] Verify staging environment matches production configuration
- [ ] Verify staging data is representative (synthetic or anonymized production data)

### 2.2 Staging Validation

- [ ] Run smoke tests in staging
- [ ] Verify account deletion workflow works end-to-end
- [ ] Verify email delivery works (verification link, receipt)
- [ ] Verify "Deleted member" attribution displays correctly
- [ ] Verify read-only enforcement works
- [ ] Verify social graph cleanup works
- [ ] Verify the D7 moderation evidence workflow works for credible reports of serious misconduct or safety issues (14/30 elapsed days from valid deletion authorization; specific reported item and necessary context; restricted access; removal when review ends; no account-wide hold) and is enforceable and verified
- [ ] Verify no member-deleted-content quarantine exists (out of release and current implementation scope)
- [ ] Verify username/email reservation works
- [ ] Verify monitoring and alerting works
- [ ] Verify audit logging works
- [ ] Run performance tests in staging
- [ ] Document staging validation results

### 2.3 Staging Sign-Off

- [ ] Review staging validation results
- [ ] Verify all critical paths work
- [ ] Verify no blocking issues discovered
- [ ] Obtain staging sign-off from:
  - [ ] Engineering lead
  - [ ] Security reviewer
  - [ ] Privacy reviewer
  - [ ] Product owner
  - [ ] Responsible operator
- [ ] Document staging sign-off

**Issue Requirements:**
- [ ] "Synthetic E2E, staging and release controls" (from #85, #182, #183)
- [ ] "Deploy to Staging and Run Smoke Tests" (from #182)

**Essay Principles:**
- [ ] "Do not imply features are deployed" (until production deployment complete)

---

## 📋 Phase 3: Production Deployment

### 3.1 Pre-Deployment Checks

- [ ] Verify staging sign-off complete
- [ ] Verify deployment window confirmed
- [ ] Verify team notified of deployment
- [ ] Verify stakeholders notified of deployment
- [ ] Verify database backup current (see Phase 1.3; `pnpm db:backup` and the scheduled job image exist since #870)
- [ ] Verify rollback plan ready
- [ ] Verify operator on-call scheduled

### 3.2 Deployment Execution

- [ ] Announce deployment start
- [ ] Apply database migrations to production
- [ ] Verify database migrations successful
- [ ] Deploy backend changes to production
- [ ] Verify backend deployment successful
- [ ] Deploy frontend changes to production
- [ ] Verify frontend deployment successful
- [ ] Configure production environment (email service, rate limiting, etc.)
- [ ] Verify production configuration
- [ ] Run smoke tests in production
- [ ] Verify account deletion workflow works end-to-end
- [ ] Verify email delivery works
- [ ] Verify monitoring and alerting active
- [ ] Verify audit logging active
- [ ] Announce deployment complete

### 3.3 Post-Deployment Validation

- [ ] Monitor deployment for 1 hour (minimum)
- [ ] Monitor error rates
- [ ] Monitor API response times
- [ ] Monitor email delivery rates
- [ ] Monitor database performance
- [ ] Monitor audit logs
- [ ] Verify no unexpected errors
- [ ] Verify no performance degradation
- [ ] Verify no data corruption
- [ ] Document post-deployment validation results

### 3.4 Rollback (if needed)

- [ ] Identify rollback trigger (error rate, performance, data corruption, etc.)
- [ ] Announce rollback decision
- [ ] Execute rollback procedures
- [ ] Verify rollback successful
- [ ] Verify data integrity after rollback
- [ ] Document rollback reason and results
- [ ] Schedule post-mortem

**Issue Requirements:**
- [ ] "Deploy to Production and Monitor Performance" (from #183)
- [ ] "Deletion and restoration verification is demonstrable"

**Essay Principles:**
- [ ] "No live member deletion or deployment is authorized by closing this documentation issue alone"
- [ ] "Production exit gate (separate approval): Founder/policy and applicable legal review"

---

## 📋 Phase 4: Post-Deployment Monitoring

### 4.1 Immediate Monitoring (First 24 Hours)

- [ ] Monitor account deletion requests
- [ ] Monitor email delivery success rates
- [ ] Monitor deletion completion rates
- [ ] Monitor error rates for deletion workflow
- [ ] Monitor performance impact
- [ ] Monitor audit logs for unusual activity
- [ ] Monitor moderation evidence holds
- [ ] Verify no blocking issues
- [ ] Document 24-hour monitoring results

### 4.2 Short-Term Monitoring (First Week)

- [ ] Monitor account deletion requests (daily)
- [ ] Monitor email delivery success rates (daily)
- [ ] Monitor deletion completion rates (daily)
- [ ] Monitor error rates for deletion workflow (daily)
- [ ] Monitor performance impact (daily)
- [ ] Monitor audit logs (daily)
- [ ] Monitor moderation evidence holds (daily)
- [ ] Review user feedback
- [ ] Review support tickets
- [ ] Document weekly monitoring results

### 4.3 Long-Term Monitoring (First Month)

- [ ] Monitor account deletion metrics (weekly)
- [ ] Monitor email delivery metrics (weekly)
- [ ] Monitor deletion completion metrics (weekly)
- [ ] Monitor error rates (weekly)
- [ ] Monitor performance metrics (weekly)
- [ ] Monitor audit logs (weekly)
- [ ] Monitor moderation evidence holds (weekly)
- [ ] Review user feedback (weekly)
- [ ] Review support tickets (weekly)
- [ ] Document monthly monitoring results
- [ ] Identify optimization opportunities

### 4.4 Ongoing Monitoring

- [ ] Monitor account deletion metrics (monthly)
- [ ] Monitor email delivery metrics (monthly)
- [ ] Monitor deletion completion metrics (monthly)
- [ ] Monitor error rates (monthly)
- [ ] Monitor performance metrics (monthly)
- [ ] Monitor audit logs (monthly)
- [ ] Monitor moderation evidence holds (monthly)
- [ ] Review user feedback (monthly)
- [ ] Review support tickets (monthly)
- [ ] Document ongoing monitoring results
- [ ] Identify optimization opportunities
- [ ] Update documentation as needed

**Issue Requirements:**
- [ ] "Deploy to Production and Monitor Performance" (from #183)
- [ ] D8: "Send a post-completion receipt to the former verified email address only after verified completion"

**Essay Principles:**
- [ ] "A responsible operator is assigned"
- [ ] "Distinguish live-system verified completion from later restricted backup/processor expiration"

---

## 📋 Phase 5: Ongoing Operations

### 5.1 Moderation Evidence Management (D7, 2026-12-16 amendment as narrowed by the 2026-12-25 launch scope update)

- [ ] Review pending moderation evidence/screening holds (daily) — only credible reports of serious misconduct or safety issues are in scope
- [ ] Verify 14-elapsed-day preliminary screening holds expire automatically from trusted `authorizedAt`
- [ ] Verify qualified holds have authorized review, written justification and audit trail
- [ ] Verify that only the specific reported item and necessary context is retained
- [ ] Verify 30-elapsed-day maximum qualified retention inclusive of screening from the same `authorizedAt`
- [ ] Verify automatic purge at 14/30 limits and earlier removal when review ends
- [ ] Verify access to qualified evidence is restricted and logged
- [ ] Verify retries, delayed completion, partial failures, late reports, moderator reopening and restore never reset clocks
- [ ] Review late reports (no revived expired evidence, no renewed automatic screening hold)
- [ ] Verify no member-deleted-content quarantine exists and no member-facing or receipt wording claims it (out of release and current implementation scope)
- [ ] Document moderation evidence management and lawful exceptions

### 5.2 Username Reservation Management (D9)

- [ ] Monitor reserved usernames
- [ ] Verify reserved usernames cannot be reused
- [ ] Handle username reservation disputes (if any)
- [ ] Document username reservation management

### 5.3 Backup and Retention Management

- [ ] Verify backups include deletion-related data (the scheduled job writes a full-database archive — `mongodump` of every collection — since #870)
- [ ] Verify a restore has been tested against a production backup (`pnpm db:restore --drop-after`) and record when — infra fact not visible in the repo (O7)
- [ ] Verify the deployed backup retention schedule is followed (code default `BACKUP_KEEP_DAYS` = 14; deployed value and archive location are infra facts — O7)
- [ ] Verify restoration replay works
- [ ] Verify previously completed deletions reapplied after restore
- [ ] Document backup and retention management

### 5.4 Privacy and Compliance Management

- [ ] Review Privacy Notice accuracy (quarterly) — the notice is published and describes a manual process; each claim in it (email, verify, close, confirm what was deleted and what remains, 30-day reply) must stay true in operation, or the copy must be corrected through founder/counsel approval
- [ ] Review GDPR compliance (annually or as regulations change)
- [ ] Review data retention policies (annually)
- [ ] Review processor obligations (annually)
- [ ] Document privacy and compliance management

### 5.5 Continuous Improvement

- [ ] Review account deletion metrics (quarterly)
- [ ] Review user feedback (quarterly)
- [ ] Review support tickets (quarterly)
- [ ] Identify optimization opportunities (quarterly)
- [ ] Implement optimizations
- [ ] Update documentation
- [ ] Train operators on changes

**Issue Requirements:**
- [ ] D7: "Preliminary screening is at most 14 elapsed days (14 × 24h) from valid deletion authorization (`authorizedAt`)"
- [ ] D7: "Qualified evidence is at most 30 elapsed days (30 × 24h) from the same authorization, inclusive of screening; earlier when review ends"
- [ ] D7: "Automatic expiration is mandatory even when moderation is backlogged; clocks never reset; ordinary deletion continues in parallel"
- [ ] D7 (2026-12-25 launch scope update): the 14-day screening window and 30-day ordinary maximum apply only to credible reports of serious misconduct or safety issues; retain only the specific reported item and necessary context, restrict access, remove the evidence when review ends; they are design criteria until enforceable and verified; member-deleted-content quarantine is out of release and current implementation scope
- [ ] D8: "Separate live-system verified completion from later restricted backup/processor expiration"
- [ ] D9: "Former usernames are reserved against reuse"

**Essay Principles:**
- [ ] "A responsible operator is assigned"
- [ ] "Privacy Notice is a promise document. Don't promise what the house cannot deliver"

---

## 📋 Phase 6: Issue Closure

### 6.1 Final Documentation

- [ ] Update Stage A deliverables with final outcomes
- [ ] Update Stage B implementation documentation
- [ ] Update Stage C test results with production results
- [ ] Update operator runbook with lessons learned
- [ ] Update troubleshooting guide with common issues
- [ ] Update escalation procedures with real-world examples

### 6.2 Follow-Up Issues

- [ ] Review focused follow-up issues from Stage C
- [ ] Create new issues for identified gaps
- [ ] Assign owners to follow-up issues
- [ ] Schedule follow-up issue resolution
- [ ] Document follow-up issue plan

### 6.3 Issue #576 Closure

- [ ] Verify all Stage A deliverables complete
- [ ] Verify all Stage B implementation complete
- [ ] Verify all Stage C testing complete
- [ ] Verify all Stage D deployment complete
- [ ] Verify all follow-up issues documented
- [ ] Verify all open questions resolved
- [ ] Verify all approvals received
- [ ] Verify all documentation updated
- [ ] Verify all operators trained
- [ ] Verify all monitoring active
- [ ] Obtain final sign-off from:
  - [ ] Engineering lead
  - [ ] Security reviewer
  - [ ] Privacy reviewer
  - [ ] Product owner
  - [ ] Founder
  - [ ] Legal (if required)
  - [ ] Responsible operator
- [ ] Close issue #576
- [ ] Announce issue closure
- [ ] Celebrate success! 🎉

**Issue Requirements:**
- [ ] "Stage A exit gate: Inventory, code-backed behavior map, proposed runbook, synthetic QA plan/results, identified risks and targeted follow-up tickets can be reviewed without declaring production readiness"
- [ ] "Production exit gate (separate approval): Founder/policy and applicable legal review; implemented behavior passes synthetic end-to-end and security/privacy tests; deletion and restoration verification is demonstrable; a responsible operator is assigned; Privacy Notice #566 / PR #569 is accurate and approved"

**Essay Principles:**
- [ ] "No live member deletion or deployment is authorized by closing this documentation issue alone"
- [ ] "Privacy Notice is a promise document. Don't promise what the house cannot deliver"

---

## 🎯 Stage D Exit Gate (Issue Closure)

- [ ] All pre-deployment preparation complete
- [ ] Staging deployment successful
- [ ] Production deployment successful
- [ ] Post-deployment monitoring active
- [ ] Ongoing operations procedures in place
- [ ] All documentation updated
- [ ] All operators trained
- [ ] All follow-up issues documented
- [ ] All approvals received
- [ ] D7 evidence workflow verified for credible reports of serious misconduct or safety issues (14/30 elapsed days from valid deletion authorization; no account-wide hold; removal when review ends; enforceable and verified)
- [ ] Member-deleted-content quarantine absent (out of release and current implementation scope)
- [ ] Issue #576 closed
- [ ] Feature live in production
- [ ] Members can delete their accounts
- [ ] Privacy promises are accurate
- [ ] GDPR compliance verified
- [ ] Responsible operator assigned
- [ ] Monitoring and alerting active
- [ ] Operator runbook complete
- [ ] Troubleshooting guide complete
- [ ] Escalation procedures documented
- [ ] Backup and restoration procedures documented
- [ ] Privacy Notice accurate — the published page at `/privacy` (#970) matches actual behavior

---

## 📚 References

- [Issue #576](https://github.com/QuoteVote/quotevote-next/issues/576)
- [Issue #85: End-to-End Feature Testing](https://github.com/QuoteVote/quotevote-next/issues/85)
- [Issue #182: Deploy to Staging and Run Smoke Tests](https://github.com/QuoteVote/quotevote-next/issues/182)
- [Issue #183: Deploy to Production and Monitor Performance](https://github.com/QuoteVote/quotevote-next/issues/183)
- [Issue #566: Privacy Notice](https://github.com/QuoteVote/quotevote-next/issues/566) — closed as done: published at `/privacy` by PR #970 (merged 2026-12-24); [live page source](https://github.com/QuoteVote/quotevote-next/blob/main/quotevote-frontend/src/app/privacy/page.tsx)
- [Issue #819: manual intake, operator handling and request log](https://github.com/QuoteVote/quotevote-next/issues/819) — the v2.0 workflow under the 2026-12-25 launch scope update
- Stage A deliverables (all In Progress in open PRs: 1 #984, 2 #985, 3 #987, 4 #988, 5 #972, 6 #989)
- Stage B implementation
- Stage C test results

---

## 📝 Notes

**Dependencies:**
- Stage C complete
- Founder/legal approval
- Responsible operator assigned
- Infrastructure ready
- Team trained

**Risks:**
- Deployment failures
- Performance issues in production
- Security vulnerabilities discovered
- Privacy compliance gaps discovered
- User confusion or complaints
- Operator errors
- Backup/restoration failures

**Mitigations:**
- Comprehensive staging testing
- Rollback plan ready
- Monitoring and alerting active
- Operator training complete
- Troubleshooting guide complete
- Escalation procedures documented
- Follow-up issues tracked

**Success Criteria:**
- Feature works as designed
- No blocking issues
- User privacy protected
- GDPR compliance verified
- Privacy Notice accurate
- Operators confident
- Team proud of work

---

## 🎉 Congratulations!

If you've completed all stages (A, B, C, D), you have:

✅ Documented the current state of account deletion  
✅ Designed a safe and privacy-respecting deletion workflow  
✅ Implemented the workflow with all D1–D9 requirements  
✅ Tested thoroughly with synthetic data  
✅ Deployed safely to production  
✅ Trained operators and documented procedures  
✅ Protected member privacy and GDPR compliance  
✅ Made accurate privacy promises  
✅ Assigned responsible operators  
✅ Set up monitoring and alerting  

You've built a privacy-respecting account deletion system that members can trust.

**Privacy Notice is a promise document. You've ensured the house can deliver on its promises.**
