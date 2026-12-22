import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";

// Authenticated, read-only diagnostics. Never returns API keys, secrets, or customer data.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  try {
    const user = await requireUser(req);
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (!keyId.startsWith("rzp_test_") || !keySecret) return res.status(503).json({ error: "Razorpay Test Mode credentials are missing or not configured for this deployment." });

    const methodsResponse = await fetch("https://api.razorpay.com/v1/methods", {
      headers: { Authorization: "Basic " + Buffer.from(keyId + ":").toString("base64") },
    });
    const methods = await methodsResponse.json();
    if (!methodsResponse.ok) return res.status(502).json({ error: "Razorpay Methods API request failed", providerStatus: methodsResponse.status, providerCode: methods?.error?.code || null, providerDescription: methods?.error?.description || null });

    const db = firestore();
    const snapshot = await db.collection("users").doc(user.uid).collection("billing").doc("subscription").get();
    const saved = snapshot.exists ? snapshot.data() || {} : {};
    let subscriptionDetails: Record<string, unknown> | null = null;
    if (saved.subscriptionId) {
      const r = await fetch("https://api.razorpay.com/v1/subscriptions/" + encodeURIComponent(String(saved.subscriptionId)), {
        headers: { Authorization: "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64") },
      });
      const d = await r.json();
      subscriptionDetails = r.ok ? {
        id: d.id, status: d.status, plan_id: d.plan_id, customer_id: d.customer_id,
        payment_method: d.payment_method, has_authorized: d.authenticated_at != null,
        short_url_present: Boolean(d.short_url), error_code: d.error_code || null,
        error_description: d.error_description || null,
      } : { lookup_failed: true, http_status: r.status, error_code: d?.error?.code || null, error_description: d?.error?.description || null };
    }

    const planChecks: Record<string, unknown> = {};
    for (const [name, env] of Object.entries({ starter: "RAZORPAY_PLAN_STARTER", professional: "RAZORPAY_PLAN_PROFESSIONAL", agency: "RAZORPAY_PLAN_AGENCY" })) {
      const planId = process.env[env];
      if (!planId) { planChecks[name] = { configured: false }; continue; }
      const r = await fetch("https://api.razorpay.com/v1/plans/" + encodeURIComponent(planId), {
        headers: { Authorization: "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64") },
      });
      const d = await r.json();
      planChecks[name] = r.ok ? {
        configured: true, found: true, idMatches: d.id === planId, period: d.period, interval: d.interval,
        item: d.item ? { amount: d.item.amount, currency: d.item.currency, name: d.item.name } : null,
        note: "Plan endpoint returned HTTP 200; Razorpay plan objects do not provide a subscription activation status.",
      } : { configured: true, found: false, httpStatus: r.status, errorCode: d?.error?.code || null, errorDescription: d?.error?.description || null };
    }

    const recurring = methods.recurring || {};
    const card = recurring.card || {};
    return res.status(200).json({
      mode: "test", planChecks,
      keyIdPrefixValid: keyId.startsWith("rzp_test_"),
      recurringCard: { enabledByMethodsApi: Object.keys(card).length > 0, networks: Object.fromEntries(Object.entries(card).map(([kind, values]) => [kind, Array.isArray(values) ? values : []])) },
      recurringEmandate: { enabledByMethodsApi: Object.keys(recurring.emandate || {}).length > 0, bankCount: Object.keys(recurring.emandate || {}).length },
      recurringUpi: { enabledByMethodsApi: Object.keys(recurring.upi || {}).length > 0, details: recurring.upi || {} },
      latestSubscription: snapshot.exists ? { idPresent: Boolean(saved.subscriptionId), plan: saved.plan || null, savedStatus: saved.status || null, amount: saved.amount || null } : null,
      razorpaySubscription: subscriptionDetails,
    });
  } catch (error) { return handleError(res, error); }
}
