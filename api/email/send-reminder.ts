import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const user = await requireUser(req);
    const invoiceId = String(req.body?.invoiceId || "");
    if (!invoiceId) return res.status(400).json({ error: "invoiceId is required" });
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;
    if (!apiKey || !from) return res.status(503).json({ error: "Email delivery is not configured yet" });

    const db = firestore();
    const invoiceRef = db.collection("users").doc(user.uid).collection("invoices").doc(invoiceId);
    const invoiceSnap = await invoiceRef.get();
    if (!invoiceSnap.exists) return res.status(404).json({ error: "Invoice not found" });
    const invoice = invoiceSnap.data()!;
    const clientSnap = await db.collection("users").doc(user.uid).collection("clients").doc(String(invoice.clientId)).get();
    if (!clientSnap.exists) return res.status(404).json({ error: "Invoice client not found" });
    const client = clientSnap.data()!;
    if (!client.email || typeof client.email !== "string") return res.status(400).json({ error: "Client has no email address" });
    const amount = Number(invoice.amount) - Number(invoice.paid || 0);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: "Invoice has no outstanding balance" });

    const businessName = user.name || "PAYTRACK";
    const subject = "Payment reminder: " + String(invoice.number || "Invoice");
    const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172033"><h2>Payment reminder</h2><p>Hi ${escapeHtml(String(client.name || "there"))},</p><p>This is a friendly reminder that invoice <strong>${escapeHtml(String(invoice.number || ""))}</strong> for <strong>${amount.toFixed(2)}</strong> remains outstanding.</p><p>Due date: ${escapeHtml(String(invoice.due || "Not specified"))}</p><p>Please let us know if you have any questions.</p><p>Thank you,<br/>${escapeHtml(String(businessName))}</p></div>`;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [client.email], subject, html }),
    });
    const result = await response.json();
    if (!response.ok) return res.status(502).json({ error: "Email provider rejected the message", details: result?.message || "Provider error" });
    const reminderRef = await db.collection("users").doc(user.uid).collection("reminders").add({
      invoiceId, channel: "email", status: "accepted", message: subject, recipient: client.email,
      providerId: result.id || null, createdAt: new Date().toISOString(),
    });
    if (result.id) {
      try {
        await db.collection("resendEmailMessages").doc(String(result.id)).set({
          userId: user.uid, reminderId: reminderRef.id, providerId: String(result.id), createdAt: new Date().toISOString(),
        });
      } catch (mappingError) {
        console.error("Resend delivery mapping could not be stored", mappingError);
      }
    }
    return res.status(200).json({ accepted: true, delivered: false, id: result.id });
  } catch (error) { return handleError(res, error); }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]!));
}
