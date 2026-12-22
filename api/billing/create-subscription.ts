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
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!planId || !keyId || !keySecret) return res.status(503).json({ error: "Billing is not configured yet" });
    if (!keyId.startsWith("rzp_test_")) return res.status(409).json({ error: "Test Mode checkout is disabled because the configured Razorpay key is not a Test Mode key." });

    // Validate the selected plan against the same Razorpay account before creating a subscription.
    const auth = "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64");
    const planResponse = await fetch("https://api.razorpay.com/v1/plans/" + encodeURIComponent(planId), { headers: { Authorization: auth } });
    const planData = await planResponse.json();
    if (!planResponse.ok || planData.id !== planId) return res.status(502).json({
      error: plan.label + " plan is not available in this Razorpay Test Mode account.",
      providerCode: planData?.error?.code || null,
      details: planData?.error?.description || "Check the plan ID and Test Mode account.",
    });
    const expectedAmount = plan.amount * 100;
    if (planData.item?.amount !== expectedAmount || planData.item?.currency !== "INR") return res.status(409).json({ error: plan.label + " plan amount or currency does not match PAYTRACK pricing.", expectedAmount, expectedCurrency: "INR", actualAmount: planData.item?.amount ?? null, actualCurrency: planData.item?.currency ?? null });

    const response = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json" },
      body: JSON.stringify({
        plan_id: planId, total_count: 120, quantity: 1, customer_notify: 1,
        notes: { userId: user.uid, plan: planKey, email: user.email || "" },
      }),
    });
    const data = await response.json();
    if (!response.ok) return res.status(502).json({
      error: "Razorpay could not create the subscription.",
      providerCode: data?.error?.code || null,
      details: data?.error?.description || "Provider error",
    });
    if (!data.id) return res.status(502).json({ error: "Razorpay returned no subscription ID." });
    await firestore().collection("users").doc(user.uid).collection("billing").doc("subscription").set({
      provider: "razorpay", subscriptionId: data.id, plan: planKey, planName: plan.label,
      amount: plan.amount, currency: "INR", status: data.status || "created",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }, { merge: true });
    // Standard Checkout needs the subscription ID and public key; it opens the card/mandate UI in-page.
    return res.status(200).json({ subscriptionId: data.id, keyId, plan: plan.label, status: data.status });
  } catch (error) { return handleError(res, error); }
}
