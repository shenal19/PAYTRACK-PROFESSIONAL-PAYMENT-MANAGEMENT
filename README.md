# PAYTRACK

**Stop Chasing Payments. Start Getting Paid.**

A premium payment-management SaaS frontend for freelancers, consultants, developers and small agencies.

## Phase 1 features

- Marketing landing page and pricing preview
- Responsive workspace navigation and overview dashboard
- Revenue visualization and invoice status summary
- Client directory with search and add-client flow
- Invoice creation, search, status tracking and CSV export
- Manual payment ledger with partial payments and overpayment validation
- Payment reminder drafts and WhatsApp handoff links
- Analytics screens and light/dark theme
- Browser-local persistence for demonstration records

> **Demo mode:** seeded clients, invoices, payments and chart history are sample data, not actual customer activity. Changes are saved in this browser only. Do not enter real customer or financial data. No Firebase, authentication, payment gateway, email delivery, WhatsApp API or subscription checkout is connected. Opening WhatsApp does not send a message.

## Stack

React 18, TypeScript, Vite, Recharts and Lucide React.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Production build

```bash
npm run build
npm run preview
```

## Roadmap

1. **Phase 1:** frontend and demo workflows (current)
2. **Phase 2:** Firebase Authentication + Firestore and user-scoped security rules
3. **Phase 3:** invoice calculations, payment ledger hardening and PDF generation
4. **Phase 4:** email integration and reminder workflows
5. **Phase 5:** secure client portal and subscription-ready billing architecture
6. **Phase 6:** automated tests, security review and deployment

## Security

Do not put Firebase Admin credentials, service account keys, email provider secrets or payment provider secrets in frontend code. Phase 2 must enforce authorization in Firestore Security Rules and trusted server-side code; client-side filtering is not a security boundary.
