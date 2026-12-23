import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { handleError, methodNotAllowed, requireUser } from "../_lib/server.js";

const plans = {
  starter: { env: "RAZORPAY_PLAN_STARTER", label: "Starter" },
  professional: { env: "RAZORPAY_PLAN_PROFESSIONAL", label: "Professional" },
  agency: { env: "RAZORPAY_PLAN_AGENCY", label: "Agency" },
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

    const response = await fetch("https://api.razorpay.com/v1/subscriptions", {
      method: "POST",
      headers: { Authorization: "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64"), "Content-Type": "application/json" },
      body: JSON.stringify({ plan_id: planId, total_count: 120, quantity: 1, customer_notify: 1, notes: { userId: user.uid, plan: planKey, email: user.email || "" } }),
    });
    const data = await response.json();
    if (!response.ok) {
      const description = data?.error?.description || "Provider error";
      const code = data?.error?.code || null;
      console.error("Razorpay subscription creation failed", { status: response.status, code, description });
      return res.status(502).json({ error: "Razorpay could not create the subscription", providerCode: code, details: description });
    }

    // Use Standard Checkout with subscription_id so eligible recurring methods
    // (card recurring and eMandate) are offered in the modal.
    return res.status(200).json({ subscriptionId: data.id, plan: plan.label, status: data.status, keyId });
  } catch (error) { return handleError(res, error); }
}
