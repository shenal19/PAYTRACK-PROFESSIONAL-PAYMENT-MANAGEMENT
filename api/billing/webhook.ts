import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { firestore } from "../_lib/server.js";

export const config = { api: { bodyParser: false } };

async function rawBody(req: VercelRequest): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.status(503).json({ error: "Webhook secret is not configured" });
  try {
    const body = await rawBody(req);
    const signature = String(req.headers["x-razorpay-signature"] || "");
    const expected = createHmac("sha256", secret).update(body).digest();
    const supplied = Buffer.from(signature, "hex");
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return res.status(400).json({ error: "Invalid webhook signature" });

    const event = JSON.parse(new TextDecoder().decode(body));
    const eventId = String(req.headers["x-razorpay-event-id"] || "");
    const subscription = event?.payload?.subscription?.entity;
    if (!eventId) return res.status(400).json({ error: "Missing Razorpay event ID" });
    if (!subscription?.id || !subscription?.notes?.userId) return res.status(200).json({ received: true, ignored: true });

    const db = firestore();
    const userId = String(subscription.notes.userId);
    const eventRef = db.collection("razorpayWebhookEvents").doc(eventId);
    const statusByEvent: Record<string,string> = {
      "subscription.activated": "active",
      "subscription.charged": "active",
      "subscription.authenticated": "authenticated",
      "subscription.pending": "pending",
      "subscription.halted": "past_due",
      "subscription.updated": "active",
      "subscription.paused": "paused",
      "subscription.resumed": "active",
      "subscription.cancelled": "cancelled",
      "subscription.completed": "expired",
    };
    const status = statusByEvent[event.event];
    await db.runTransaction(async tx => {
      const seen = await tx.get(eventRef);
      if (seen.exists) return;
      if (status) {
        tx.set(db.collection("users").doc(userId).collection("billing").doc("subscription"), {
          provider: "razorpay", subscriptionId: subscription.id,
          plan: subscription.notes?.plan || "unknown", status,
          currentStart: subscription.current_start || null,
          currentEnd: subscription.current_end || null,
          updatedAt: new Date().toISOString(),
          lastEvent: event.event,
        }, { merge: true });
      }
      tx.create(eventRef, { event: event.event || "unknown", subscriptionId: subscription.id, userId, receivedAt: new Date().toISOString() });
    });
    return res.status(200).json({ received: true, processed: Boolean(status) });
  } catch { return res.status(400).json({ error: "Invalid webhook payload" }); }
}
