import { canCancelSubscription } from "../../src/lib/billing.js";
import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";

// Cancellation is scheduled at period end to avoid unexpectedly removing paid access.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const user = await requireUser(req);
    const db = firestore();
    const ref = db.collection("users").doc(user.uid).collection("billing").doc("subscription");
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: "No subscription exists for this account." });
    const subscription = snap.data() || {};
    if (!subscription.subscriptionId) return res.status(409).json({ error: "Subscription ID is missing." });
    if (subscription.cancelAtCycleEnd) return res.status(200).json({ cancelled: true, message: "Cancellation is already scheduled." });
    if (!canCancelSubscription(String(subscription.status), Boolean(subscription.cancelAtCycleEnd))) {
      return res.status(409).json({ error: "This subscription is already inactive." });
    }
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (!keyId.startsWith("rzp_test_") || !keySecret) {
      return res.status(503).json({ error: "Subscription management is available only with configured Razorpay Test Mode credentials." });
    }
    const auth = "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64");
    const response = await fetch("https://api.razorpay.com/v1/subscriptions/" + encodeURIComponent(String(subscription.subscriptionId)) + "/cancel", {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json" },
      body: JSON.stringify({ cancel_at_cycle_end: 1 }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(502).json({ error: "Razorpay could not schedule cancellation.", details: result?.error?.description || "Provider error" });
    }
    await ref.set({
      cancelAtCycleEnd: true,
      currentEnd: result.current_end || subscription.currentEnd || null,
      cancellationRequestedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }, { merge: true });
    return res.status(200).json({ cancelled: true, cancelAtCycleEnd: true, message: "Cancellation scheduled for the end of the current billing period." });
  } catch (error) { return handleError(res, error); }
}
