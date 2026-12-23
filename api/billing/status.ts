import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";

// Authenticated read-only view of the subscription state written by the Razorpay webhook.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  try {
    const user = await requireUser(req);
    const snapshot = await firestore().collection("users").doc(user.uid)
      .collection("billing").doc("subscription").get();
    if (!snapshot.exists) {
      return res.status(200).json({ persisted: false, message: "No Razorpay webhook subscription record has been stored for this account yet." });
    }
    const data = snapshot.data() || {};
    return res.status(200).json({
      persisted: true,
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
