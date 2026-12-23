# PAYTRACK provider integrations

## Included server-side integrations

- Razorpay subscription creation at `POST /api/billing/create-subscription`.
- Authenticated period-end cancellation at `POST /api/billing/cancel-subscription`; the endpoint derives the subscription ID from the signed-in user's server-side billing record and never accepts a client-supplied subscription ID.
- Razorpay webhook verification at `POST /api/billing/webhook`, including HMAC signature verification and event-id deduplication.
- Resend invoice reminder email at `POST /api/email/send-reminder`.
- Every user-facing endpoint verifies a Firebase ID token with Firebase Admin and checks the requested invoice/client under that user's UID.
- Provider secrets are read only from server environment variables. They must never use a `VITE_*` prefix.

## Required Vercel environment variables

Firebase Admin:
- `FIREBASE_SERVICE_ACCOUNT_JSON`: complete service-account JSON for the Firebase project. Add it as a sensitive server environment variable. Never commit it or paste it into source code/chat.

Razorpay (start in Test Mode):
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `RAZORPAY_PLAN_STARTER`
- `RAZORPAY_PLAN_PROFESSIONAL`
- `RAZORPAY_PLAN_AGENCY`

Create the three recurring plans in Razorpay Dashboard (Test Mode) with the intended billing interval and prices, then copy their plan IDs to the matching variables. The API does not accept client-supplied amounts or plan IDs.

Resend:
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`: a sender address verified in Resend (for example, a verified address on your domain).

## Configure the Razorpay webhook

Set the webhook URL to `https://YOUR_DOMAIN/api/billing/webhook` and configure the same webhook secret in `RAZORPAY_WEBHOOK_SECRET`. Subscribe to:
- `subscription.activated`
- `subscription.charged`
- `subscription.authenticated`
- `subscription.pending`
- `subscription.halted`
- `subscription.paused`
- `subscription.resumed`
- `subscription.cancelled`
- `subscription.completed`

The webhook stores the subscription state at `users/{uid}/billing/subscription`. The webhook event ledger is at `razorpayWebhookEvents/{eventId}`.

## API contracts

All user-facing routes require `Authorization: Bearer <Firebase ID token>`.

Create subscription:
```http
POST /api/billing/create-subscription
Content-Type: application/json

{"plan":"professional"}
```

Send an invoice reminder:
```http
POST /api/email/send-reminder
Content-Type: application/json

{"invoiceId":"<your-invoice-document-id>"}
```

Email is sent only after an authenticated user explicitly calls the endpoint. No automatic or bulk emails are sent. Razorpay checkout is created only after an authenticated user requests a plan. Keep Razorpay in Test Mode until the full webhook lifecycle and cancellation/refund behaviour have been tested.

## Remaining activation steps

1. Add the environment variables above to Vercel as sensitive server variables (not `VITE_*`).
2. Create the three Razorpay plans in Test Mode and configure the webhook.
3. Verify the Resend sender domain/address.
4. Deploy the branch and run authenticated test requests using a test Firebase account.
5. Confirm webhook state updates and reminder email delivery before enabling live credentials.

The free workspace and manual invoice/payment ledger remain usable without provider configuration. Subscription state is stored as billing metadata. The Settings page displays the stored subscription status and offers period-end cancellation when the account has an eligible subscription. Paid feature entitlement enforcement is not yet enabled; do not treat a displayed plan label as proof of access.


## Final verification helpers

- `GET /api/billing/status` requires a Firebase ID token and reports whether this account has a subscription document at `users/{uid}/billing/subscription`. It never exposes credentials or other users' data. A record proves Firestore persistence; the included last-webhook metadata identifies the event that most recently updated it.
- `POST /api/email/test` requires a Firebase ID token and sends a single test message only to the verified email address on that signed-in Firebase account. It ignores caller-supplied recipient fields and limits successful test sends to one per minute. A successful response includes the Resend message ID.
- Run the email test while signed in to PAYTRACK, using the browser's Firebase ID token, then confirm the message arrives. A successful provider API response proves acceptance by Resend; inbox delivery should still be confirmed.
- To verify subscription persistence end-to-end, complete a Razorpay Test Mode subscription action that emits a configured subscription event, then call `GET /api/billing/status` with the same account's Firebase ID token. Confirm `persisted: true`, the expected status, and `lastWebhookEvent`. Replaying the same Razorpay event ID should not change the stored state or create a duplicate event record.
