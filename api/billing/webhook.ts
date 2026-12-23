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
    let supplied: Buffer;
    try { supplied = Buffer.from(signature, "hex"); } catch { return res.status(400).end(); }
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return res.status(400).json({ error: "Invalid webhook signature" });

    const event = JSON.parse(new TextDecoder().decode(body));
    const eventId = String(req.headers["x-razorpay-event-id"] || "");
    const subscription = event?.payload?.subscription?.entity;
    const userId = String(subscription?.notes?.userId || "");
    if (!eventId || !subscription?.id || !userId) return res.status(200).json({ received: true, ignored: true });

    const db = firestore();
    const eventRef = db.collection("razorpayWebhookEvents").doc(eventId);
    const subscriptionRef = db.collection("users").doc(userId).collection("billing").doc("subscription");
    const statusByEvent: Record<string,string> = {
      "subscription.activated": "active",
      "subscription.charged": "active",
      "subscription.authenticated": "pending",
      "subscription.pending": "pending",
      "subscription.halted": "past_due",
      "subscription.paused": "paused",
      "subscription.resumed": "active",
      "subscription.cancelled": "cancelled",
      "subscription.completed": "expired",
    };
    const status = statusByEvent[event.event];
    const eventCreatedAt = Number(event.created_at) || Math.floor(Date.now() / 1000);

    await db.runTransaction(async tx => {
      const [seen, saved] = await Promise.all([tx.get(eventRef), tx.get(subscriptionRef)]);
      if (seen.exists) return;
      if (!saved.exists || saved.data()?.subscriptionId !== subscription.id) {
        throw new Error("Webhook subscription does not match the account pending subscription");
      }
      const previousEventAt = Number(saved.data()?.lastWebhookEventAt) || 0;
      if (status && eventCreatedAt >= previousEventAt) {
        tx.set(subscriptionRef, {
          provider: "razorpay",
          subscriptionId: subscription.id,
          plan: subscription.notes?.plan || saved.data()?.plan || "unknown",
          status,
          currentEnd: subscription.current_end || null,
          updatedAt: new Date().toISOString(),
          lastWebhookEvent: event.event,
          lastWebhookEventId: eventId,
          lastWebhookEventAt: eventCreatedAt,
        }, { merge: true });
      }
      tx.create(eventRef, {
        event: event.event || "unknown",
        subscriptionId: subscription.id,
        userId,
        eventCreatedAt,
        receivedAt: new Date().toISOString(),
        processed: Boolean(status),
      });
    });
    return res.status(200).json({ received: true, processed: Boolean(status) });
  } catch { return res.status(400).json({ error: "Invalid webhook payload" }); }
}
