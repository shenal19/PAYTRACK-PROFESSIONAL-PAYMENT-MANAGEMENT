import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";
import { FREE_MONTHLY_INVOICE_LIMIT, getMonthlyInvoiceLimit } from "../../src/lib/billing.js";

// Authenticated read-only view of the subscription state written by the Razorpay webhook.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  try {
    const user = await requireUser(req);
    const db = firestore();
    const userRef = db.collection("users").doc(user.uid);
    const monthKey = new Date().toISOString().slice(0, 7).replace("-", "");
    const [snapshot, usage] = await Promise.all([
      userRef.collection("billing").doc("subscription").get(),
      userRef.collection("usage").doc("invoices_" + monthKey).get(),
    ]);
    const data = snapshot.data() || {};
    const count = Number(usage.data()?.count || 0);
    const limit = getMonthlyInvoiceLimit(
      String(data.plan || ""), String(data.status || ""),
      Boolean(data.cancelAtCycleEnd),
      typeof data.currentEnd === "number" ? data.currentEnd : null,
    );
    const entitlements = {
      plan: limit === FREE_MONTHLY_INVOICE_LIMIT ? "free" : (data.plan || "free"),
      monthlyInvoiceLimit: limit,
      invoicesCreatedThisMonth: count,
      remainingInvoices: limit === null ? null : Math.max(0, limit - count),
    };
    if (!snapshot.exists) {
      return res.status(200).json({ persisted: false, entitlements, message: "No active subscription record has been stored for this account." });
    }
    return res.status(200).json({
      persisted: true,
      entitlements,
      subscription: {
        provider: data.provider || null,
        subscriptionId: data.subscriptionId || null,
        plan: data.plan || null,
        planName: data.planName || null,
        amount: data.amount || null,
        currency: data.currency || "INR",
        status: data.status || null,
        cancelAtCycleEnd: Boolean(data.cancelAtCycleEnd),
        currentEnd: data.currentEnd || null,
        lastWebhookEvent: data.lastWebhookEvent || null,
        lastWebhookEventId: data.lastWebhookEventId || null,
        updatedAt: data.updatedAt || null,
      },
    });
  } catch (error) { return handleError(res, error); }
}
