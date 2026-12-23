# PAYTRACK

**Stop Chasing Payments. Start Getting Paid.**

PAYTRACK is an INR-first payment-management SaaS for freelancers, consultants, independent developers and small agencies. It brings client records, invoices, payment tracking, outstanding balances, reminders and subscription billing into one workspace.

<p align="center">
  <a href="https://paytrack-lilac.vercel.app/"><strong>🚀 Open the live PAYTRACK app</strong></a>
</p>

- **Live website:** https://paytrack-lilac.vercel.app/
- **GitHub repository:** https://github.com/shenal19/PAYTRACK-PROFESSIONAL-PAYMENT-MANAGEMENT
- **Currency:** INR only
- **Plans:** Starter ₹299/month · Professional ₹799/month · Agency ₹1,499/month

> **Project status (23 December 2026):** The owner has reported successful end-to-end checks of signup/login and persistence, invoice creation and payment recording, subscription checkout, and the core workspace flows. A real ₹799 Professional subscription payment was completed through Razorpay UPI QR, and the app displayed the subscription as active. CI passed for the current security-rules commit, Firestore rules were deployed, and the matching Vercel production deployment reached READY. This is a working deployed MVP/beta—not a claim of independently audited, fully production-scaled software. Refund automation, backup/restore drills, alert routing, customer support operations, and broader multi-customer load/security testing still require explicit verification.

## Why PAYTRACK exists

Small service businesses often create invoices in one tool, track payments in spreadsheets or chat, and chase overdue customers manually. That fragmentation makes it harder to answer basic questions:

- Which invoices are still unpaid?
- How much money is outstanding?
- Which clients have paid partially?
- When should a reminder be sent?
- What is the current payment history for a particular invoice?

PAYTRACK aims to make those daily tasks visible and manageable in one place. It is an operational tool for invoicing and receivables follow-up; it does not guarantee that customers will pay faster or replace accounting, tax, banking or legal advice.

## Who can use it?

The initial target users are:

- Freelancers: designers, developers, writers, video editors and consultants.
- Solo founders and independent professionals who bill clients by project or milestone.
- Small creative, marketing, software and consulting agencies.
- Tutors, coaches and other service providers who issue recurring or one-off invoices.
- Small businesses that need a lightweight view of invoices, collections and outstanding balances.

It is especially relevant to businesses that currently manage invoices and follow-ups across spreadsheets, email and messaging apps.

## Product capabilities

### Workspace and customer records
- Firebase Email/Password sign-up, sign-in and password reset.
- User-scoped client directory with Firestore synchronization.
- Invoice creation with tax, discount, due date and generated invoice number.
- Invoice search, status tracking, CSV export and print/PDF output.
- Partial and full payment ledger with remaining-balance validation.
- Payment and reminder history persisted in Firestore.
- Read-only client invoice portal using high-entropy share tokens; owners can revoke links.

### Payments and reminders
- Manual payment recording supports partial payments and prevents overpayment.
- Payment writes use an authenticated server endpoint and an atomic Firestore transaction.
- Email reminders are initiated by the signed-in user through Resend.
- Resend acceptance is distinguished from delivery confirmation; signed delivery webhooks update reminder status.
- Copyable reminder drafts and WhatsApp handoffs are available. A WhatsApp handoff is not proof of delivery.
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

## How it helps customers

| Customer problem | PAYTRACK workflow | Practical benefit |
|---|---|---|
| Client details scattered across chats | Central client directory | Less repeated data entry |
| Invoices made manually | Structured invoice creation | Consistent invoice records |
| Unclear outstanding balances | Partial/full payment ledger | Better visibility into collections |
| Forgetting to follow up | Reminder history and email reminders | More organized follow-up |
| No quick view of collections | Revenue and outstanding summaries | Easier day-to-day cash-flow awareness |
| Sharing invoice details manually | Shareable client invoice portal | A simple way for clients to view invoice status |

The product's value proposition is not simply “create a PDF invoice.” It is the workflow connecting **client → invoice → payment → outstanding balance → reminder → collection visibility**.

## Is there demand?

There is a real, evidence-backed problem behind the product, especially in the Indian MSME and freelancer ecosystem. The Ministry of Finance's Economic Survey 2025–26 discusses delayed MSME payments and cites an estimate of ₹8.1 lakh crore locked in delayed payments. A 2026 Atradius India payment-practices survey reports that 87% of surveyed respondents experienced at least some B2B invoices paid late (32% reported 1–30%, 43% reported 31–60%, and 12% reported 61–100%). These figures support the existence of a receivables and cash-flow problem; they do **not** prove that customers will choose PAYTRACK or pay its subscription price.

Sources:
- [Economic Survey 2025–26, Government of India](https://www.indiabudget.gov.in/economicsurvey/doc/eschapter/echap08.pdf)
- [Atradius Payment Practices Barometer – India 2026](https://atradius.de/dam/jcr%3Adf5b194f-25fd-4138-817d-bd558aa8dea5/payment-practices-barometer-india-2026-en.pdf)
- [C2FO / GAME / FISME Delayed Payments Report 3.0 announcement](https://c2fo.com/newsroom/delayed-payments-to-msmes-in-india-decrease-to-%E2%82%B97-34-lakh-crore-but-challenges-persist-delayed-payments-3-0-report/)

**Market assessment:** The problem is real and the category is competitive. Invoicing, accounting and payment products already exist. PAYTRACK needs to win a narrow segment through a simpler experience, reliable reminders, transparent INR pricing, good support and evidence that users repeatedly use it. Validate willingness to pay with interviews and paid pilots rather than assuming demand from market size alone.

## Technology and architecture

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

## Security and production operations

The browser must not be trusted to write financial state. Invoice creation and payment recording are handled by authenticated server endpoints. Browser clients can read their own invoices and payments; invoice updates are restricted to portal-token changes; payment documents are read-only to clients. Firestore Admin SDK functions bypass Firestore Security Rules, so every API route must authenticate the user and validate ownership before accessing records.

The current Firestore rules were deployed to Firebase project `paytrack-b7417` on 23 December 2026. The current rules:
- Restrict workspace data to the authenticated owner.
- Limit client-side writes to approved collections and fields.
- Deny client writes to payment and billing records.
- Deny client access to usage and counters.
- Limit public invoice link access to a restricted invoice projection.

Rules are one layer of security, not a substitute for API authorization, tests, monitoring or review. See [docs/PRODUCTION_OPERATIONS.md](docs/PRODUCTION_OPERATIONS.md) for release/rollback, payment failure, cancellation, refund reconciliation, webhook incidents, access-control tests, backup/restore, monitoring, support and beta operations.

### Known boundaries before a broad commercial launch

- **Refunds:** PAYTRACK does not currently provide a complete automated refund lifecycle. Refunds must be processed in the payment provider dashboard and reconciled with an auditable ledger adjustment. Do not silently delete a payment.
- **Backups:** Configure and verify scheduled Firestore backups and complete a restore drill in the Firebase/Google Cloud console.
- **Monitoring:** Configure external alert destinations and test alerts; a clean log view is not proof that alerting is configured.
- **Support:** Publish a monitored support email and response policy before charging customers at scale.
- **Security and scale:** Run cross-account authorization tests, webhook replay tests, failure-path tests and realistic concurrent-user/load tests.
- **Compliance:** Review applicable Indian privacy, consumer, tax, invoicing and payment-provider obligations before commercial rollout. Do not market the product as GST-compliant or accounting software unless those capabilities have been implemented and reviewed.

## Try PAYTRACK / beta testing

1. Open https://paytrack-lilac.vercel.app/.
2. Create your own account with your own email. Never use another tester's credentials.
3. Add a test client and create a clearly labelled test invoice.
4. Record a test payment and inspect the remaining balance and payment history.
5. Try reminders and the client invoice share/revoke flow.
6. If testing paid plans, understand the recurring billing terms before authorizing a real subscription. Use Razorpay Test Mode for payment-failure scenarios where available.

### Who should test it first?

Recruit 5–10 people who actually issue invoices:
- 2–3 freelance developers/designers/video editors.
- 1–2 consultants, tutors or coaches.
- 1–2 small agency owners.
- 1–2 independent service providers or small-business operators.

Ask each tester to use it for a real workflow over 1–2 weeks (with dummy or appropriately anonymized client data if needed). Observe whether they can create an invoice without help, understand the balance, send a reminder, find a payment record and return to the app. Ask what they currently use, what PAYTRACK replaces, what is confusing, and whether they would pay ₹299/₹799/₹1,499 per month. A stated “nice project” is not validation; repeated use and actual willingness to pay are stronger signals.

Do not upload sensitive customer financial information without a clear privacy notice and appropriate safeguards. Do not ask testers to share passwords, OTPs or payment credentials.

## Is it complete and sellable?

**Straight answer: PAYTRACK is a deployed, functioning MVP that is suitable for a controlled beta and early customer discovery. It is not yet proven as a fully production-ready SaaS business.**

| Area | Current position |
|---|---|
| Core application and hosting | Implemented; production deployment is READY |
| Signup/login and workspace persistence | Owner reports successful testing |
| Invoice and payment workflow | Owner reports successful testing; real ₹799 Razorpay UPI subscription payment also confirmed |
| Subscription checkout | Real Professional payment succeeded; app displayed active subscription |
| Firestore rules | Deployed; automated and cross-account security tests should still be maintained |
| CI | Latest security-rules commit passed GitHub Actions |
| Failure/cancellation cases | Some application paths exist; systematically test provider-side failure and cancellation outcomes |
| Refund lifecycle | Manual provider-side reconciliation; no complete in-app automated refund workflow |
| Backups and restore | Must be configured and restore-tested in provider console |
| Monitoring and support | Must be operationally configured and tested |
| Market validation | Not yet established; needs real users, retention and paid conversion evidence |

A sensible launch sequence is: private beta → fix user-reported issues → verify backup/restore and monitoring → complete failure/refund/security test matrix → small paid pilot → broader launch. Avoid promising “100% complete” until these operational checks have evidence.

## Interview-ready project explanation

### 30-second version

“I built PAYTRACK, an INR-first payment-management SaaS for freelancers and small agencies. It helps users manage clients, create invoices, record partial and full payments, track outstanding balances and send reminders from one workspace. I built the frontend with React and TypeScript, used Firebase Authentication and Firestore for user-scoped data, and implemented trusted server-side financial operations with Vercel functions and Firebase Admin. I integrated Razorpay for recurring subscriptions and Resend for transactional email. I also worked on Firestore security rules, webhook signature verification, idempotency and CI. The goal is to reduce fragmented invoice tracking and make collections easier to manage.”

### Technical points to prepare for follow-up questions

Be ready to explain:
1. Why financial writes are performed server-side rather than trusting the browser.
2. How an atomic Firestore transaction prevents overpayment and inconsistent invoice balances.
3. How Firebase Authentication identifies a user and how ownership is checked by API routes.
4. Why Firestore matching `allow` statements combine with OR semantics, and how overly broad parent rules can defeat nested restrictions.
5. How Razorpay subscription webhooks are signature-verified, deduplicated and protected from stale events.
6. Why Resend's `accepted` status is not the same as `delivered`.
7. How you would handle payment failure, cancellation, refunds, retries and webhook replay.
8. What you measured in testing, what failed, and what you changed.

**Interview tip:** Do not claim you built a fully automated refund engine, completed a restore drill or validated hundreds of concurrent customers unless you have actually done those things. Explaining the boundary and your plan to close it demonstrates engineering judgment.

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
- Refunds are not currently an automated PAYTRACK workflow. Process refunds in the provider dashboard and reconcile the invoice/payment ledger with an auditable adjustment.

## Support and responsible operations

Before inviting paying customers, publish a monitored support address and a clear support policy. Never ask customers for passwords, one-time codes, API keys or payment credentials. When investigating a payment, collect only the invoice ID, timestamp, amount, payment method and a redacted provider reference. Do not promise that an email or WhatsApp reminder was delivered based only on a send or handoff action.

For detailed operational procedures, see [docs/PRODUCTION_OPERATIONS.md](docs/PRODUCTION_OPERATIONS.md).
