import { isSubscriptionBlockingCheckout } from "../../src/lib/billing.js";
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
    const billingRef = firestore().collection("users").doc(user.uid).collection("billing").doc("subscription");
    const existing = await billingRef.get();
    const existingStatus = String(existing.data()?.status || "");
    if (existing.exists && isSubscriptionBlockingCheckout(existingStatus)) {
      return res.status(409).json({ error: "An existing subscription is already associated with this account. Manage or cancel it before starting another plan." });
    }
    const planId = process.env[plan.env];
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
    if (!planId || !keyId || !keySecret) return res.status(503).json({ error: "Billing is not configured yet. Check Razorpay Test Mode credentials and plan ID in Vercel." });
    if (!keyId.startsWith("rzp_test_")) return res.status(503).json({ error: "PAYTRACK expects Razorpay Test Mode credentials. Configure a matching rzp_test_ key ID and secret." });

    const auth = "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64");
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
    await firestore().collection("users").doc(user.uid).collection("billing").doc("subscription").set({
      provider: "razorpay", subscriptionId: data.id, plan: planKey, planName: plan.label,
      amount: plan.amount, currency: "INR", status: data.status || "created",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }, { merge: true });
    // Use Standard Checkout with subscription_id so eligible recurring methods
    // (card recurring and eMandate) are offered in the modal.
    return res.status(200).json({ subscriptionId: data.id, plan: plan.label, status: data.status, keyId });
  } catch (error) { return handleError(res, error); }
}
