# PAYTRACK production operations and hardening

This runbook is for the project owner/operator. It describes controls to verify and repeat; it does not claim that an external console setting is enabled merely because the application contains related code.

## 1. Release, rollback and change control

### Before every production release
1. Review the diff and confirm no secrets, customer exports or test credentials are committed.
2. Run `npm ci`, `npm test` and `npm run build` locally or rely on the equivalent green GitHub Actions run.
3. Review dependency audit findings. Block releases on high/critical vulnerabilities until mitigated or explicitly risk-accepted.
4. Confirm Vercel production environment variables are present for the intended environment. Never print secret values in logs.
5. Deploy to Vercel and wait for the deployment state to become READY.
6. Smoke-test sign-in, client list, invoice creation, payment recording, reminder sending and Settings.
7. Check Vercel runtime errors and the Firebase/Resend/Razorpay provider dashboards after the release.

### Rollback
- In Vercel, promote the last known-good production deployment (or use the project's rollback control).
- Do not roll back Firestore rules independently without checking compatibility with the application version.
- Record the failed deployment ID, commit SHA, first observed error, affected users and recovery action.
- After rollback, verify sign-in, invoice reads, payment reads and server API health before closing the incident.

## 2. Payment failure, refund and subscription cancellation

### Scope distinction
PAYTRACK currently records invoice payments as a manual ledger entry. Razorpay is used for recurring PAYTRACK subscriptions. Do not describe a manually recorded invoice payment as an online payment gateway transaction. Do not imply invoice refunds are automated unless a separately implemented and tested refund workflow exists.

### Subscription checkout failure
1. Ask the account owner for the plan, approximate timestamp and a redacted Razorpay reference; never ask for card/UPI credentials or OTP.
2. Check the PAYTRACK billing status and the corresponding subscription in Razorpay Dashboard.
3. Compare the provider status with the saved account subscription state and webhook event ledger.
4. If the provider reports a failed/pending/created subscription, do not manually grant paid entitlements. Ask the user to refresh billing status or complete/cancel the provider-side subscription as appropriate.
5. Preserve provider event IDs and timestamps for investigation. Replaying a webhook should be safe because event IDs are deduplicated.

### Refund request
1. Confirm the payment exists in the provider dashboard and identify the original charge/payment reference.
2. Verify the requester owns the account and has authority to request the refund.
3. Apply the refund through the provider's official dashboard/process, following its eligibility and settlement rules.
4. Record the refund reference, amount, currency, timestamp, operator and reason in the support/audit record.
5. Reconcile PAYTRACK's invoice/payment ledger. Do not delete the original payment record. If the current UI cannot represent a refund/credit adjustment accurately, keep the invoice marked for manual reconciliation and do not claim the balance is corrected.
6. Send the customer a confirmation only after the provider confirms the refund request/status. A refund initiated is not necessarily a refund settled.

### Subscription cancellation
1. Use PAYTRACK's authenticated period-end cancellation action where available.
2. Confirm the cancellation state in Razorpay Dashboard and refresh PAYTRACK billing status.
3. Preserve access only through the paid-through end date recorded by the provider; do not grant paid quotas for cancelled/expired or unresolved subscriptions.
4. For duplicate or abandoned checkouts, inspect provider status before cancelling. Never cancel an authenticated/paid subscription merely to switch plans.

### Webhook incident handling
- Razorpay endpoint: `POST /api/billing/webhook`.
- Resend endpoint: `POST /api/email/webhook`.
- Check the provider's webhook delivery dashboard for response codes and retry state.
- Check Vercel function logs for the matching request/time window.
- Confirm the webhook signing secret in the provider and Vercel match; rotate by updating both sides and redeploying if exposed.
- Do not disable signature verification to make a webhook pass.
- Provider acceptance and WhatsApp handoff are not delivery confirmation. Use the signed delivery event to claim email delivered.

## 3. Firestore security and data access

### Security model
- Firebase Authentication identifies the signed-in account.
- Private workspace documents are scoped under `users/{uid}`.
- Invoice creation and payment recording are trusted server-side operations.
- Browser clients can read their own invoice/payment records. Invoice updates are limited to portal-token changes; payment writes are denied.
- Billing, usage and sequence counters are server-managed.
- Public invoice links intentionally expose a limited snapshot to anyone with the unguessable token until revoked.

### Required deployment check
The repository's `firestore.rules` is the source of truth. Deploy it from a trusted operator machine:

```bash
firebase login
firebase use paytrack-b7417
firebase deploy --only firestore:rules --project paytrack-b7417
```

Then open Firebase Console → Firestore Database → Rules and confirm the deployed rules match the repository. Rule changes are not live merely because they were committed to GitHub.

### Access-control regression tests
Use two dedicated test accounts (A and B) in a non-production test environment:
- A can read/write its own client and reminder records.
- A cannot read B's client, invoice, payment, reminder or billing records.
- Browser writes to `users/A/payments/*` are denied.
- Browser writes that change invoice amount, paid total, status, client or due date are denied.
- A can create/revoke its own portal link; B cannot revoke A's link.
- Anonymous access is limited to a single public invoice-link document read; listing the collection is denied.
- Billing, usage and counters cannot be written by browser clients.

Never test destructive rules against real customer data.

## 4. Firestore backups and restore drills

Backups must be configured and verified in Google Cloud/Firebase; this repository cannot turn them on by itself.

### Configure
1. In Google Cloud Console, select project `paytrack-b7417`.
2. Open Firestore → Backups (or backup schedules, depending on console version).
3. Create a daily backup schedule for the production database.
4. Choose a retention period that meets the business recovery requirement (recommended starting point: 14 days; confirm current pricing/availability first).
5. Ensure the project has billing enabled and the operator has the required backup/restore IAM permissions.
6. Enable Point-in-Time Recovery if it is available and appropriate for the database/region and cost.
7. Restrict backup access to a small operator group; backups contain customer personal and financial data.
8. Record schedule, retention, region, owner and last successful backup in the operations register.

### Verify and restore
- Check the latest backup status at least weekly.
- Perform a restore drill at least quarterly into a separate non-production database/project.
- Validate clients, invoices, payments, reminders and subscription metadata after restore.
- Never restore over production as a first test.
- Document recovery time, missing data window, restore operator and lessons learned.
- A CSV export from the UI is a reporting export, not a full Firestore backup.

## 5. Monitoring and alerts

### Daily (during beta)
- Vercel: production deployment state, function errors, 5xx rates and API latency.
- Firebase: Authentication failures, Firestore availability/usage, quota and billing alerts.
- Razorpay: failed subscription events, webhook delivery failures, cancellations and refunds.
- Resend: rejected emails, bounces, complaints, delayed/failed delivery and webhook failures.
- Support queue: unresolved payment, invoice and account-access tickets.

### Alerting setup
Configure provider-native alerts in the respective consoles:
- Vercel project notifications for failed deployments and runtime errors.
- Google Cloud Monitoring alert policies for Firestore/API errors, quota or budget thresholds.
- Razorpay dashboard notifications/webhook failure monitoring.
- Resend webhook delivery and email-domain health monitoring.
- Billing budget alerts in Google Cloud and Vercel.

Set an alert recipient mailbox monitored by the operator. Send a test alert and confirm it is received. Do not put secrets or full customer payment details in alert payloads.

### Suggested severity
- **SEV-1:** cross-account data exposure, unauthorized financial writes, widespread login outage, suspected secret compromise. Disable affected functionality, preserve logs and escalate immediately.
- **SEV-2:** checkout/webhook failure affecting multiple accounts, Firestore write outage, widespread email failures. Acknowledge within one business hour during staffed beta operations.
- **SEV-3:** isolated invoice/reminder issue or UI defect. Acknowledge within one business day.
- **SEV-4:** cosmetic request or minor usability issue. Add to backlog.

These are suggested internal targets, not a promise of 24/7 support.

## 6. Customer support process

### Intake fields
Collect only what is needed:
- Account email (never password or OTP).
- Invoice number or subscription plan.
- Approximate date/time and timezone.
- Amount and currency.
- Error message/screenshot with sensitive data redacted.
- Provider reference ID with all but a short suffix redacted where practical.
- Expected outcome and actual outcome.

### Triage
1. Acknowledge the request and assign a ticket/reference number.
2. Classify: account access, invoice, payment ledger, subscription, email reminder, data/privacy or bug.
3. Verify account ownership using the authenticated account; never rely on a screenshot alone for sensitive account changes.
4. Reproduce in a test account where possible.
5. Check Vercel logs and provider dashboards using timestamps and event IDs.
6. Record action taken, customer communication and resolution.
7. Escalate suspected data exposure, fraud, unauthorized payment or credential compromise as SEV-1.

### Customer communication rules
- Never request passwords, OTPs, full card numbers, UPI PINs or API secrets.
- Never say an email was delivered based only on Resend acceptance.
- Never say a WhatsApp reminder was delivered based on a handoff.
- Never promise a refund until provider status confirms it.
- For privacy/deletion requests, verify identity and assess legal/accounting retention obligations before deleting records.

## 7. Controlled beta launch checklist

Use this before onboarding each cohort:

- [ ] Production deployment is READY and tied to the intended commit.
- [ ] Latest CI build, financial tests and dependency audit pass.
- [ ] Firestore rules deployed and cross-account access tests pass.
- [ ] Server secrets exist only in Vercel encrypted environment variables.
- [ ] Razorpay plan IDs match INR 299 / 799 / 1,499 monthly plans.
- [ ] Razorpay Test Mode checkout, failure, cancellation and webhook paths have been exercised.
- [ ] Resend sender is verified; accepted/delivered/bounced states are distinguishable.
- [ ] Backup schedule exists, latest backup succeeded and restore drill is documented.
- [ ] Monitoring alerts have been test-fired to a monitored mailbox.
- [ ] Support contact, ticket log and escalation owner are published.
- [ ] Refund and manual ledger-reconciliation procedure is understood by the operator.
- [ ] Privacy notice, terms, billing/cancellation language and data-retention policy have been reviewed before public launch.

## 8. Operational register

Keep this register in a restricted internal document (not in public Git) and update it after every change.

| Control | Owner | Evidence | Review cadence |
|---|---|---|---|
| Firestore backup schedule | Project operator | Latest successful backup | Weekly |
| Restore drill | Project operator | Drill record and validation | Quarterly |
| Firestore rules | Engineering owner | Deployed rules version | Every release |
| Vercel secrets | Engineering owner | Variable names and last rotation date (never values) | Quarterly / after exposure |
| Razorpay webhooks | Billing operator | Delivery dashboard and event IDs | Weekly |
| Resend webhooks | Email operator | Delivery dashboard and event IDs | Weekly |
| Monitoring alerts | Project operator | Test notification receipt | Monthly |
| Support queue | Support owner | Ticket log and resolution notes | Daily during beta |

## 9. Current implementation boundaries

- Manual invoice payment ledger is not the same as a Razorpay customer invoice-payment gateway.
- Automated invoice refunds and refund-to-ledger reconciliation are not currently established by the code inspected for this runbook.
- Backups, restore schedules, monitoring alert recipients and support mailbox workflows are external operational settings and must be configured and tested by an authorized operator.
- Provider webhook handlers implement signature checks and idempotency; confirm actual provider subscriptions and delivery history in provider dashboards.
