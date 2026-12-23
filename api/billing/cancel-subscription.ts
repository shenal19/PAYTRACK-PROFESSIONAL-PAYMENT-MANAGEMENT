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
    // Always verify the live provider record before trusting the cached flag.
    // A stale local flag must never hide a usable cancellation action.
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (!keyId.startsWith("rzp_test_") || !keySecret) {
      return res.status(503).json({ error: "Subscription management is available only with configured Razorpay Test Mode credentials." });
    }
    const auth = "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64");
    // Read the provider's current state first. This makes retries safe when the
    // browser timed out after Razorpay accepted an earlier cancellation request.
    const subscriptionUrl = "https://api.razorpay.com/v1/subscriptions/" + encodeURIComponent(String(subscription.subscriptionId));
    const currentResponse = await fetch(subscriptionUrl, { headers: { Authorization: auth } });
    const current = await currentResponse.json().catch(() => ({}));
    if (!currentResponse.ok || current?.id !== subscription.subscriptionId) {
      return res.status(502).json({ error: "PAYTRACK could not verify the subscription with Razorpay.", details: current?.error?.description || "Provider lookup failed. Refresh status and retry." });
    }
    if (current.has_scheduled_changes === true) {
      await ref.set({ cancelAtCycleEnd: true, currentEnd: current.current_end || subscription.currentEnd || null, lastProviderSyncAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, { merge: true });
      return res.status(200).json({ cancelled: true, cancelAtCycleEnd: true, message: "Razorpay confirms cancellation is already scheduled for the end of the billing period." });
    }
    if (current.has_scheduled_changes === false && subscription.cancelAtCycleEnd) {
      await ref.set({ cancelAtCycleEnd: false, updatedAt: new Date().toISOString() }, { merge: true });
    }
    if (!canCancelSubscription(String(current.status || subscription.status), false)) {
      return res.status(409).json({ error: "This subscription is not cancellable in its current Razorpay state.", details: "Current Razorpay status: " + String(current.status || "unknown") });
    }
    if (current.status === "cancelled" || current.status === "completed" || current.status === "expired") {
      await ref.set({
        status: current.status === "completed" ? "expired" : current.status,
        cancelAtCycleEnd: false,
        currentEnd: current.current_end || subscription.currentEnd || null,
        updatedAt: new Date().toISOString(),
        lastProviderSyncAt: new Date().toISOString(),
      }, { merge: true });
      return res.status(200).json({ cancelled: true, cancelAtCycleEnd: false, message: "This subscription is already inactive." });
    }
    if (subscription.cancelAtCycleEnd) {
      return res.status(200).json({ cancelled: true, cancelAtCycleEnd: true, message: "Cancellation is already scheduled for the end of the current billing period." });
    }
    const providerStatus = String(current.status || "");
    if (!["active", "authenticated", "pending", "halted", "paused"].includes(providerStatus)) {
      return res.status(409).json({ error: "Razorpay does not allow cancellation from the current subscription state.", details: "Current provider status: " + (providerStatus || "unknown") });
    }
    const response = await fetch(subscriptionUrl + "/cancel", {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json" },
      // Razorpay expects a boolean, not the numeric value 1.
      body: JSON.stringify({ cancel_at_cycle_end: true }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(502).json({ error: "Razorpay could not schedule cancellation.", details: result?.error?.description || "Provider error" });
    }
    await ref.set({
      status: current.status === "halted" ? "past_due" : current.status,
      cancelAtCycleEnd: true,
      currentEnd: result.current_end || current.current_end || subscription.currentEnd || null,
      cancellationRequestedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastProviderSyncAt: new Date().toISOString(),
    }, { merge: true });
    return res.status(200).json({ cancelled: true, cancelAtCycleEnd: true, message: "Cancellation scheduled for the end of the current billing period." });
  } catch (error) { return handleError(res, error); }
}
