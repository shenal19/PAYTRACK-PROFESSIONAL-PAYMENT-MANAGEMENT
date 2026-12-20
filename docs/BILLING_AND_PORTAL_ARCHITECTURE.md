# PAYTRACK billing and subscription architecture

## Current product behaviour

PAYTRACK is intentionally usable without a paid payment processor. Invoice creation, tax/discount calculations, payment ledger entries, CSV export, browser print-to-PDF, Firebase authentication, Firestore persistence and read-only invoice sharing do not require Stripe or another paid API.

## Subscription-ready boundaries

The UI may display plan information, but a plan label is not proof of payment. Production entitlements must be granted only by a trusted server-side billing webhook after verifying the provider signature and subscription state.

Recommended future server contract:

- `POST /api/billing/checkout-session`: authenticated owner requests a checkout session for a server-approved price ID.
- `POST /api/billing/webhook`: verifies provider signature, deduplicates event IDs, then updates `users/{uid}/billing/subscription`.
- `GET /api/billing/portal`: authenticated owner requests a provider customer portal session.
- Store provider secrets only in server-side environment variables. Never expose secret keys in `VITE_*` variables or the browser bundle.
- Validate price IDs against a server-side allowlist; never accept an arbitrary amount from the browser.
- Keep a local free plan available if billing is unconfigured or the provider is unavailable.

## Free-tier policy

No checkout session, recurring charge, email API, scheduled background worker or WhatsApp Business API is enabled by this repository. Firebase Spark quotas and Vercel free-tier limits apply; exceeding free quotas may require an upgrade. Browser WhatsApp handoff is user-initiated and is not delivery confirmation.

## Client invoice portal

The portal uses a high-entropy random bearer token (256 bits) as the document ID in `publicInvoiceLinks`. Public rules allow a single-document get by token and deny collection listing. The projection intentionally excludes client email, phone, internal notes and owner workspace data. Anyone possessing the link can view that invoice, so share it only with the intended recipient. The portal is read-only and does not process payments. Owners can revoke a link from the invoice actions; the app deletes the public projection and clears the token from the owner's invoice record.

## Deployment checklist

1. Review and merge the code after CI passes.
2. Publish `firestore.rules` from Firebase Console or Firebase CLI.
3. Confirm Firebase Email/Password and Firestore are enabled.
4. Configure only the six public Firebase Web App `VITE_FIREBASE_*` values in Vercel.
5. Redeploy and test signup, sign-in, create client, create invoice, record payment, reminder history and portal link from two separate user accounts.
6. Confirm user A cannot read user B's `users/{uid}` records and that a random portal token returns no invoice.
7. Verify no service-account JSON or provider secret exists in Git history or frontend environment variables.
