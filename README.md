# PAYTRACK

**Stop Chasing Payments. Start Getting Paid.**

PAYTRACK is a payment-management SaaS for freelancers, consultants, developers and small agencies. It centralizes clients, invoices, partial payments, outstanding balances, reminders and subscription billing in a private workspace.

- **Production app:** https://paytrack-lilac.vercel.app/
- **Repository:** https://github.com/shenal19/PAYTRACK-PROFESSIONAL-PAYMENT-MANAGEMENT
- **Currency:** INR only
- **Plans:** Starter ₹299/month · Professional ₹799/month · Agency ₹1,499/month

> Production status: the core application and integrations have been exercised by the project owner. Provider webhook delivery, scheduled backups, live refund processing and external alert delivery must be checked in their respective provider consoles; code being present is not proof those external settings are active.

## Product capabilities

### Workspace and customer records
- Firebase Email/Password sign-up, sign-in and password reset.
- User-scoped client directory with live Firestore synchronization.
- Invoice creation with tax, discount, due date and generated invoice number.
- Invoice search, status tracking, CSV export and print/PDF output.
- Partial and full payment ledger with remaining-balance validation.
- Payment and reminder history persisted in Firestore.
- Read-only client invoice portal using high-entropy share tokens; owners can revoke links.

### Payments and reminders
- Manual payment recording supports partial payments and prevents overpayment.
- Payment writes are performed by an authenticated server endpoint using an atomic Firestore transaction.
- Email reminders are explicitly initiated by the signed-in user through Resend.
- Resend acceptance is shown separately from delivery confirmation; signed delivery webhooks update reminder status.
- Copyable reminder drafts and WhatsApp handoffs are recorded. A WhatsApp handoff is not proof of delivery.
- Reminder history records channel, recipient, invoice, status and timestamp.

### Subscription billing
- Razorpay recurring subscription checkout for Starter, Professional and Agency.
- Server-side plan-ID and INR amount/interval validation.
- Authenticated subscription cancellation at period end.
- Signed Razorpay webhook processing with event-id deduplication and stale-event protection.
- Current prices: ₹299 / ₹799 / ₹1,499 per month.

### Analytics and experience
- Revenue and outstanding-balance summaries.
- Payment history and invoice status views.
- Responsive layout and light/dark theme.

## Architecture

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Authentication | Firebase Authentication |
| Database | Cloud Firestore |
| Trusted API | Vercel serverless functions, Firebase Admin SDK |
| Subscription billing | Razorpay |
| Transactional email | Resend |
| Charts | Recharts |
| Tests | Node test runner |
| CI | GitHub Actions |
| Hosting | Vercel |

### Important data paths

- `users/{uid}/clients` — private client records.
- `users/{uid}/invoices` — invoices and balances.
- `users/{uid}/payments` — payment ledger.
- `users/{uid}/reminders` — reminder history.
- `users/{uid}/billing/subscription` — server-managed subscription state.
- `users/{uid}/usage` and `users/{uid}/counters` — server-managed quotas and invoice sequence.
- `publicInvoiceLinks/{token}` — deliberately shared invoice projection. Anyone holding a valid link can view its limited snapshot until revoked.
- `razorpayWebhookEvents/{eventId}` and `resendWebhookEvents/{eventId}` — provider event idempotency ledgers.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
git clone https://github.com/shenal19/PAYTRACK-PROFESSIONAL-PAYMENT-MANAGEMENT.git
cd PAYTRACK-PROFESSIONAL-PAYMENT-MANAGEMENT
npm install
cp .env.example .env
```

Set the six Firebase web configuration values in `.env` (see `.env.example`), then:

```bash
npm run dev
```

Open the local URL printed by Vite.

## Test and build

```bash
npm test
npm run build
npm run preview
```

GitHub Actions runs dependency installation, an npm audit gate for high/critical findings, financial unit tests and a production build on pushes and pull requests to `main`.

## Environment configuration

### Frontend build variables
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

These Firebase web config values are public client configuration. They are not substitutes for Firestore Security Rules.

### Server-only variables (Vercel)
- `FIREBASE_SERVICE_ACCOUNT_JSON`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `RAZORPAY_PLAN_STARTER`
- `RAZORPAY_PLAN_PROFESSIONAL`
- `RAZORPAY_PLAN_AGENCY`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `RESEND_WEBHOOK_SECRET`

Never prefix server secrets with `VITE_`, commit them, paste them into issues, or share them in chat. Use Vercel's encrypted environment-variable settings and rotate any secret that may have been exposed.

## Provider setup

See [Provider integrations](docs/PROVIDER-INTEGRATIONS.md) for Razorpay and Resend configuration, webhook event subscriptions and API contracts.

- Razorpay webhook: `https://YOUR_DOMAIN/api/billing/webhook`
- Resend webhook: `https://YOUR_DOMAIN/api/email/webhook`
- Use Razorpay Test Mode until checkout, webhook, failure and cancellation scenarios are verified.
- Resend `accepted` means provider acceptance; `delivered` requires a signed delivery event.
- Refunds are not represented as an automated PAYTRACK refund workflow unless explicitly implemented and verified in a future release. Process refunds in the provider dashboard and reconcile the invoice/payment ledger with an auditable adjustment; never silently delete a payment.

## Production hardening

The production operations guide is [docs/PRODUCTION_OPERATIONS.md](docs/PRODUCTION_OPERATIONS.md). It includes:
- Release and rollback checklist.
- Payment failure, refund, cancellation and webhook-replay procedures.
- Firestore access-control model and backup/restore runbook.
- Monitoring, alerting and incident response.
- Customer support and operational processes.
- Beta launch acceptance checklist.

### Security boundary

The browser must not be trusted to write financial state. Invoice creation and payment recording are handled by authenticated server endpoints. Browser clients can read their own invoices and payments; invoice updates are restricted to portal-token changes; payment documents are read-only to clients. Firestore Admin SDK functions bypass Firestore Security Rules, so every API route must authenticate the user and validate ownership before accessing records.

**Deploy updated Firestore rules before relying on this release:**

```bash
firebase deploy --only firestore:rules --project paytrack-b7417
```

The deploy command must be run by an operator with the correct Firebase project permissions. Confirm the release in Firebase Console → Firestore → Rules.

## Support and responsible operations

- Never ask customers for passwords, one-time codes, API keys or payment credentials.
- Collect invoice ID, timestamp, amount, payment method and a redacted provider reference when investigating a payment.
- Do not promise that an email or WhatsApp reminder was delivered based only on a send or handoff action.
- Keep an audit trail for refunds, manual corrections, subscription changes and account-access requests.
- See the production operations guide for response targets and escalation steps.

## Project status

Core product workflows are implemented and have been exercised by the owner. Production hardening is an ongoing operational responsibility: scheduled backups, restore drills, external provider alert configuration, refund reconciliation and real-customer support readiness must be verified and maintained after launch.
