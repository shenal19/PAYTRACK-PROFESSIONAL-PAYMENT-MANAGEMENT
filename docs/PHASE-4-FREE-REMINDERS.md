# PAYTRACK Phase 4 — reminders and email (free-first)

## Current behaviour
- The Reminders screen builds a message from the invoice and client records.
- Users can copy the message or open a WhatsApp click-to-chat handoff.
- PAYTRACK does not send email or WhatsApp messages automatically.
- No background scheduler is deployed.

## Free-tier boundary
The current Firebase Spark + Vercel Hobby setup is suitable for development and light personal testing, subject to each provider's quotas and terms. It does not provide a dependable, always-on scheduled email delivery system. Do not simulate one with browser timers: reminders would stop when the browser closes.

## Safe implementation sequence
1. Keep reminder creation user-initiated and show the exact recipient, invoice, amount and due date before any send action.
2. Add a Firestore reminder record with status `draft`, `scheduled`, `sent` or `failed`; never mark a reminder sent before provider confirmation.
3. Add an email-provider adapter on a server-side endpoint. Store provider credentials only in server-side environment variables, never in VITE variables or the browser bundle.
4. Before enabling delivery, select a provider whose current free tier and commercial terms meet the intended usage. Re-check its quota and terms at launch; do not assume a permanent free tier.
5. Add rate limits, idempotency keys, retry policy, opt-out handling, audit history and per-user authorization before enabling scheduled delivery.
6. Only then add a scheduler that invokes the protected endpoint. A scheduled job must not rely on an open browser tab.

## Explicitly not enabled
- No automatic emails.
- No paid email API.
- No WhatsApp Business API.
- No paid cron or background worker.
- No billing or subscription checkout.

This keeps PAYTRACK's current deployment free-first and avoids claiming delivery that has not happened.
