import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";

// Sends one explicit test message to the authenticated account's own verified login email.
// No caller-supplied recipient is accepted.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const user = await requireUser(req);
    if (!user.email || !user.email_verified) {
      return res.status(400).json({ error: "A verified email address is required on your signed-in account." });
    }
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;
    if (!apiKey || !from) return res.status(503).json({ error: "Resend is not configured. Check RESEND_API_KEY and RESEND_FROM_EMAIL in Vercel." });

    const db = firestore();
    const throttleRef = db.collection("users").doc(user.uid).collection("private").doc("resendTest");
    const now = Date.now();
    const allowed = await db.runTransaction(async tx => {
      const previous = await tx.get(throttleRef);
      const lastSentAt = Number(previous.data()?.lastSentAt || 0);
      if (now - lastSentAt < 60_000) return false;
      tx.set(throttleRef, { lastSentAt: now }, { merge: true });
      return true;
    });
    if (!allowed) return res.status(429).json({ error: "A test email was sent recently. Please wait one minute before trying again." });

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [user.email],
        subject: "PAYTRACK email delivery test",
        html: "<div style=\"font-family:Arial,sans-serif;color:#172033\"><h2>PAYTRACK email test</h2><p>Your Resend connection is working. This message was sent to the email address on your signed-in PAYTRACK account.</p></div>",
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      await throttleRef.delete();
      return res.status(502).json({ error: "Resend rejected the test email.", providerMessage: result?.message || "Provider error" });
    }
    const reminderRef = await db.collection("users").doc(user.uid).collection("reminders").add({
      channel: "email_test", status: "accepted", recipient: user.email,
      providerId: result.id || null, message: "PAYTRACK email delivery test",
      createdAt: new Date().toISOString(),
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
    return res.status(200).json({ accepted: true, delivered: false, recipient: user.email, providerId: result.id || null });
  } catch (error) { return handleError(res, error); }
}
