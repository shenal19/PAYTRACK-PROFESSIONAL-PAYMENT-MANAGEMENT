import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";
import { FREE_MONTHLY_INVOICE_LIMIT, getMonthlyInvoiceLimit, mapRazorpaySubscriptionStatus } from "../../src/lib/billing.js";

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
    let data: Record<string, any> = snapshot.data() || {};
    let providerSyncWarning: string | null = null;

    // Refresh from Razorpay so the UI does not rely only on a stale local checkout attempt.
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (snapshot.exists && data.subscriptionId && keyId && keySecret) {
      try {
        const auth = "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64");
        const providerResponse = await fetch("https://api.razorpay.com/v1/subscriptions/" + encodeURIComponent(String(data.subscriptionId)), {
          headers: { Authorization: auth },
          signal: AbortSignal.timeout(6000),
        });
        const providerData = await providerResponse.json();
        if (providerResponse.ok && providerData?.id === data.subscriptionId) {
          const status = mapRazorpaySubscriptionStatus(String(providerData.status || ""));
          const update = {
            status,
            currentEnd: providerData.current_end || null,
            cancelAtCycleEnd: typeof providerData.has_scheduled_changes === "boolean" ? providerData.has_scheduled_changes : (typeof providerData.cancel_at_cycle_end === "boolean" ? providerData.cancel_at_cycle_end : Boolean(data.cancelAtCycleEnd)),
            updatedAt: new Date().toISOString(),
            lastProviderSyncAt: new Date().toISOString(),
          };
          await userRef.collection("billing").doc("subscription").set(update, { merge: true });
          data = { ...data, ...update };
        } else {
          providerSyncWarning = "Could not refresh the latest status from Razorpay. Showing the last saved status.";
        }
      } catch {
        providerSyncWarning = "Razorpay status refresh timed out. Showing the last saved status.";
      }
    }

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
      return res.status(200).json({ persisted: false, entitlements, message: "No subscription record has been stored for this account.", providerSyncWarning });
    }
    return res.status(200).json({
      persisted: true,
      entitlements,
      providerSyncWarning,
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
