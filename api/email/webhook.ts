import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { firestore } from "../_lib/server.js";

export const config = { api: { bodyParser: false } };

async function rawBody(req: VercelRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }
  const secret = process.env.RESEND_WEBHOOK_SECRET || "";
  if (!secret.startsWith("whsec_")) return res.status(503).json({ error: "Resend webhook signing secret is not configured." });
  try {
    const body = await rawBody(req);
    const id = String(req.headers["svix-id"] || "");
    const timestamp = String(req.headers["svix-timestamp"] || "");
    const signature = String(req.headers["svix-signature"] || "");
    if (!id || !timestamp || !signature) return res.status(400).json({ error: "Missing webhook signature headers." });
    const timestampSeconds = Number(timestamp);
    if (!Number.isFinite(timestampSeconds) || Math.abs(Date.now() / 1000 - timestampSeconds) > 300) {
      return res.status(400).json({ error: "Webhook timestamp is outside the accepted window." });
    }
    const key = Buffer.from(secret.slice("whsec_".length), "base64");
    const expected = createHmac("sha256", key).update(id + "." + timestamp + "." + body.toString("utf8")).digest("base64");
    const candidates = signature.split(" ").map(part => part.split(",")).filter(parts => parts.length === 2 && parts[0] === "v1").map(parts => parts[1]);
    const valid = candidates.some(candidate => {
      const supplied = Buffer.from(candidate);
      const wanted = Buffer.from(expected);
      return supplied.length === wanted.length && timingSafeEqual(supplied, wanted);
    });
    if (!valid) return res.status(400).json({ error: "Invalid Resend webhook signature." });

    const event = JSON.parse(body.toString("utf8"));
    const providerId = String(event?.data?.email_id || event?.data?.id || "");
    const statusByType: Record<string, string> = {
      "email.delivered": "delivered",
      "email.bounced": "bounced",
      "email.complained": "complained",
      "email.delivery_delayed": "delayed",
      "email.failed": "failed",
    };
    const status = statusByType[String(event?.type || "")];
    if (!providerId || !status) return res.status(200).json({ received: true, ignored: true });

    const db = firestore();
    const eventRef = db.collection("resendWebhookEvents").doc(id);
    const mappingRef = db.collection("resendEmailMessages").doc(providerId);
    await db.runTransaction(async tx => {
      const [seen, mapping] = await Promise.all([tx.get(eventRef), tx.get(mappingRef)]);
      if (seen.exists) return;
      let processed = false;
      if (mapping.exists) {
        const record = mapping.data()!;
        const reminderRef = db.collection("users").doc(String(record.userId)).collection("reminders").doc(String(record.reminderId));
        const reminder = await tx.get(reminderRef);
        const eventCreatedAt = Number(event.created_at) || timestampSeconds;
        const previousEventAt = Number(reminder.data()?.deliveryEventAt) || 0;
        if (eventCreatedAt >= previousEventAt) {
          tx.set(reminderRef, { status, deliveryEvent: event.type, deliveryEventAt: eventCreatedAt, deliveryUpdatedAt: new Date().toISOString() }, { merge: true });
        }
        processed = true;
      }
      tx.create(eventRef, { event: event.type, providerId, receivedAt: new Date().toISOString(), processed });
    });
    return res.status(200).json({ received: true, processed: true });
  } catch {
    return res.status(400).json({ error: "Invalid Resend webhook payload." });
  }
}
