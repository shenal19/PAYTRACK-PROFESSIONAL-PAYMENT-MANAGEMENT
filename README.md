# PAYTRACK

**Stop Chasing Payments. Start Getting Paid.**

A premium payment-management SaaS frontend for freelancers, consultants, developers and small agencies.

## Implemented product features

- Marketing landing page and pricing preview
- Responsive workspace navigation and overview dashboard
- Revenue visualization and invoice status summary
- Client directory with search and add-client flow
- Invoice creation, search, status tracking and CSV export
- Manual payment ledger with partial payments and overpayment validation
- Persisted reminder drafts and WhatsApp handoff history (handoff is not delivery)
- Read-only invoice client portal with high-entropy share tokens and owner revocation
- Razorpay subscription creation and signed webhook processing (provider credentials and plan IDs required)
- Resend invoice reminder email endpoint (verified sender and API key required)
- Analytics screens and light/dark theme
- Firebase Email/Password authentication, account creation, sign-in and password reset
- Private Firestore collections for each user's clients, invoices and payments
- Live Firestore listeners and persistent record synchronization
- Firestore Security Rules scoped to the authenticated user's UID

> **Phase 2 note:** Firebase Authentication and Firestore integration are implemented, but they become active only after you configure a Firebase project and the VITE_FIREBASE_* environment variables. The landing-page preview and monthly chart are illustrative. Email and Razorpay server endpoints are included but require server credentials and provider configuration. WhatsApp remains a user-initiated handoff, not delivery confirmation. Opening WhatsApp does not send a message.

## Stack

React 18, TypeScript, Vite, Firebase Authentication, Cloud Firestore, Recharts and Lucide React.

## Run locally

Requirements: Node.js 20+ and npm. A Firebase project with Email/Password Authentication and Cloud Firestore enabled is required for the authenticated app.

```bash
npm install
cp .env.example .env
# Fill in the six VITE_FIREBASE_* values from Firebase Console
npm run dev
```

Open the local URL printed by Vite.

## Production build

```bash
npm run build
npm run preview
```

## Roadmap

1. **Phase 1:** frontend and demo workflows (completed)
2. **Phase 2:** Firebase Authentication + Firestore and user-scoped security rules (implemented; Firebase project configuration required)
3. **Phase 3:** invoice calculations, atomic payment ledger and print-to-PDF (implemented)
4. **Phase 4:** persisted reminder drafts and WhatsApp handoff history (implemented; no automatic delivery)
5. **Phase 5:** read-only invoice portal, high-entropy share tokens and owner revocation; subscription-ready architecture (implemented; no paid checkout)
6. **Phase 6:** financial and portal unit tests plus CI production build (implemented; live Firebase security/deployment verification remains)

## Security

Do not put Firebase Admin credentials, service account keys, email provider secrets or payment provider secrets in frontend code. Phase 2 must enforce authorization in Firestore Security Rules and trusted server-side code; client-side filtering is not a security boundary.


## Firebase setup

1. In Firebase Console, create a project and register a Web App.
2. Under Authentication → Sign-in method, enable Email/Password.
3. Create a Cloud Firestore database.
4. Copy the Web App config values into your local .env file and into Vercel → Project Settings → Environment Variables: VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, and VITE_FIREBASE_APP_ID.
5. Publish firestore.rules from Firebase Console → Firestore → Rules, or run firebase deploy --only firestore:rules after installing and configuring the Firebase CLI.
6. Redeploy the Vercel project after setting its environment variables.

Data layout: users/{uid}/clients, users/{uid}/invoices, users/{uid}/payments, users/{uid}/reminders, and publicInvoiceLinks/{token} for deliberately shared invoice projections. The rules prevent one authenticated user from reading or writing another user's workspace. Firebase web configuration is public client configuration; never place service-account private keys in VITE variables.
\n## Phase 4–6 setup notes\n\n- Reminder history is stored at `users/{uid}/reminders`; publish the updated Firestore rules before using it.\n- Client portal snapshots are stored at `publicInvoiceLinks/{token}`. Anyone with the random link can view that invoice only; do not post links publicly. Owners can revoke a link from the invoice actions; the app deletes the public projection and clears the token from the owner's invoice record.\n- Run `npm test` and `npm run build` before deployment.\n- See [billing and portal architecture](docs/BILLING_AND_PORTAL_ARCHITECTURE.md) for the secure provider boundary and free-tier limitations.\n
## Provider setup

See [provider integrations](docs/PROVIDER-INTEGRATIONS.md) for Razorpay Test Mode, Resend, Firebase Admin server credentials, webhook setup and API contracts. Do not put provider secrets in `VITE_*` variables.
