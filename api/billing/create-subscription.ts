import { canResumeRazorpayCheckout, isSubscriptionBlockingCheckout, mapRazorpaySubscriptionStatus } from "../../src/lib/billing.js";
import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";

const plans = {
  starter: { env: "RAZORPAY_PLAN_STARTER", label: "Starter", amount: 299 },
  professional: { env: "RAZORPAY_PLAN_PROFESSIONAL", label: "Professional", amount: 799 },
  agency: { env: "RAZORPAY_PLAN_AGENCY", label: "Agency", amount: 1499 },
} as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const user = await requireUser(req);
    const planKey = String(req.body?.plan || "") as keyof typeof plans;
    if (!Object.prototype.hasOwnProperty.call(plans, planKey)) return res.status(400).json({ error: "Choose a valid plan" });
    const plan = plans[planKey];
    const planId = process.env[plan.env];
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (!planId || !keyId || !keySecret) return res.status(503).json({ error: "Billing is not configured yet. Check Razorpay Test Mode credentials and plan ID in Vercel." });
    if (!keyId.startsWith("rzp_test_")) return res.status(503).json({ error: "PAYTRACK expects Razorpay Test Mode credentials. Configure a matching rzp_test_ key ID and secret." });

    const auth = "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64");
    const db = firestore();
    const userRef = db.collection("users").doc(user.uid);
    const billingRef = userRef.collection("billing").doc("subscription");
    const existing = await billingRef.get();
    const saved = existing.data() || {};
    const existingStatus = String(saved.status || "");
    if (existing.exists && isSubscriptionBlockingCheckout(existingStatus)) {
      const existingId = String(saved.subscriptionId || "");
      if (!existingId) return res.status(409).json({ error: "An incomplete subscription record exists. Contact support before retrying checkout." });
      const currentResponse = await fetch("https://api.razorpay.com/v1/subscriptions/" + encodeURIComponent(existingId), {
        headers: { Authorization: auth },
      });
      const current = await currentResponse.json();
      if (!currentResponse.ok || current?.id !== existingId) {
        return res.status(502).json({ error: "PAYTRACK could not verify your existing Razorpay subscription. Check Test Mode credentials and refresh billing status.", details: current?.error?.description || "Subscription lookup failed." });
      }
      if (saved.plan === planKey && current.plan_id && current.plan_id !== planId) {
        return res.status(409).json({ error: "The existing subscription uses a different Razorpay plan ID. Resolve it in Razorpay Dashboard before retrying." });
      }
      // Only release an abandoned checkout when Razorpay confirms it is still
      // created and has no successful charges. Never auto-cancel an authorized,
      // pending, or paid subscription.
      if (saved.plan !== planKey) {
        if (String(current.status) !== "created" || Number(current.paid_count || 0) !== 0) {
          return res.status(409).json({ error: "Your existing subscription is not an unpaid abandoned checkout. Finish or cancel it before switching plans." });
        }
        const cancelResponse = await fetch("https://api.razorpay.com/v1/subscriptions/" + encodeURIComponent(existingId) + "/cancel", {
          method: "POST",
          headers: { Authorization: auth, "Content-Type": "application/json" },
          body: JSON.stringify({ cancel_at_cycle_end: 0 }),
        });
        const cancelled = await cancelResponse.json();
        if (!cancelResponse.ok || cancelled?.status !== "cancelled") {
          return res.status(409).json({ error: "The previous unpaid checkout could not be safely cancelled. Cancel it in Razorpay Dashboard and refresh billing status.", details: cancelled?.error?.description || "Cancellation was not confirmed." });
        }
        await billingRef.set({ status: "cancelled", previousSubscriptionId: existingId, previousPlan: saved.plan || null, updatedAt: new Date().toISOString() }, { merge: true });
      }
      const syncedStatus = mapRazorpaySubscriptionStatus(String(current.status || ""));
      if (saved.plan === planKey && canResumeRazorpayCheckout(String(current.status))) {
        await billingRef.set({
          status: syncedStatus,
          currentEnd: current.current_end || null,
          updatedAt: new Date().toISOString(),
          lastProviderSyncAt: new Date().toISOString(),
        }, { merge: true });
        return res.status(200).json({ subscriptionId: existingId, plan: plan.label, status: syncedStatus, keyId, reused: true });
      }
      if (saved.plan === planKey) await billingRef.set({
        status: syncedStatus,
        currentEnd: current.current_end || null,
        updatedAt: new Date().toISOString(),
        lastProviderSyncAt: new Date().toISOString(),
      }, { merge: true });
      if (saved.plan === planKey && !["cancelled", "completed", "expired"].includes(String(current.status))) {
        return res.status(409).json({ error: "Your existing Razorpay subscription is " + (current.status || "in an unresolved state") + ". Refresh billing status or manage that subscription before starting another." });
      }
    }

    const planResponse = await fetch("https://api.razorpay.com/v1/plans/" + encodeURIComponent(planId), {
      headers: { Authorization: auth },
    });
    const planData = await planResponse.json();
    if (!planResponse.ok || planData?.id !== planId) {
      return res.status(502).json({ error: plan.label + " plan could not be verified in this Razorpay Test Mode account.", details: planData?.error?.description || "Check the configured plan ID." });
    }
    const expectedAmount = plan.amount * 100;
    if (planData?.item?.amount !== expectedAmount || planData?.item?.currency !== "INR" || planData?.period !== "monthly" || planData?.interval !== 1) {
      console.error("Razorpay plan configuration mismatch", { plan: planKey, expectedAmount, actualAmount: planData?.item?.amount, actualCurrency: planData?.item?.currency, period: planData?.period, interval: planData?.interval });
      return res.status(409).json({ error: plan.label + " plan does not match PAYTRACK pricing.", expected: { amount: expectedAmount, currency: "INR", period: "monthly", interval: 1 }, actual: { amount: planData?.item?.amount ?? null, currency: planData?.item?.currency ?? null, period: planData?.period ?? null, interval: planData?.interval ?? null } });
    }

    const response = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json" },
      body: JSON.stringify({ plan_id: planId, total_count: 120, quantity: 1, customer_notify: 1, notes: { userId: user.uid, plan: planKey, email: user.email || "" } }),
    });
    const data = await response.json();
    if (!response.ok) {
      const description = data?.error?.description || "Provider error";
      const code = data?.error?.code || null;
      console.error("Razorpay subscription creation failed", { status: response.status, code, description });
      return res.status(502).json({ error: "Razorpay could not create the subscription", providerCode: code, details: description });
    }

    if (!data?.id) return res.status(502).json({ error: "Razorpay returned no subscription ID." });
    await billingRef.set({
      provider: "razorpay", subscriptionId: data.id, plan: planKey, planName: plan.label,
      amount: plan.amount, currency: "INR", status: data.status || "created",
      currentEnd: data.current_end || null,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }, { merge: true });
    return res.status(200).json({ subscriptionId: data.id, plan: plan.label, status: data.status, keyId });
  } catch (error) { return handleError(res, error); }
}
