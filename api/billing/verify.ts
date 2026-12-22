import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const user = await requireUser(req);
    const paymentId = String(req.body?.paymentId || "");
    const subscriptionId = String(req.body?.subscriptionId || "");
    const signature = String(req.body?.signature || "");
    const returnedSubscriptionId = String(req.body?.returnedSubscriptionId || subscriptionId);
    const secret = process.env.RAZORPAY_KEY_SECRET || "";
    const keyId = process.env.RAZORPAY_KEY_ID || "";
    if (!paymentId || !subscriptionId || !signature || returnedSubscriptionId !== subscriptionId) return res.status(400).json({ error: "Missing Razorpay checkout verification fields." });
    if (!keyId.startsWith("rzp_test_") || !secret) return res.status(503).json({ error: "Razorpay Test Mode credentials are not configured." });

    const ref = firestore().collection("users").doc(user.uid).collection("billing").doc("subscription");
    const saved = await ref.get();
    if (!saved.exists || saved.data()?.subscriptionId !== subscriptionId) return res.status(404).json({ error: "This subscription does not belong to your account." });

    const expected = createHmac("sha256", secret).update(paymentId + "|" + subscriptionId).digest();
    const supplied = Buffer.from(signature, "hex");
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return res.status(400).json({ error: "Razorpay payment signature verification failed." });

    await ref.set({
      status: "authenticated", paymentId, authenticatedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(), lastEvent: "checkout.signature_verified",
    }, { merge: true });
    return res.status(200).json({ verified: true, status: "authenticated" });
  } catch (error) { return handleError(res, error); }
}
