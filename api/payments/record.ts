import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";
import { validatePayment } from "../../src/lib/finance.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const user = await requireUser(req);
    const invoiceId = typeof req.body?.invoiceId === "string" ? req.body.invoiceId.trim() : "";
    const amount = req.body?.amount;
    const method = typeof req.body?.method === "string" ? req.body.method.trim() : "";
    if (!invoiceId || invoiceId.length > 160) return res.status(400).json({ error: "A valid invoice is required." });
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      return res.status(400).json({ error: "Payment amount must be a valid positive number." });
    }
    if (!method || method.length > 60) return res.status(400).json({ error: "Choose a valid payment method." });

    const db = firestore();
    const userRef = db.collection("users").doc(user.uid);
    const invoiceRef = userRef.collection("invoices").doc(invoiceId);
    const paymentRef = userRef.collection("payments").doc();
    const now = new Date();
    let paidTotal = 0;
    await db.runTransaction(async tx => {
      const invoiceSnap = await tx.get(invoiceRef);
      if (!invoiceSnap.exists) throw Object.assign(new Error("Invoice not found in this workspace."), { status: 404 });
      const invoice = invoiceSnap.data() || {};
      const total = Number(invoice.amount);
      const alreadyPaid = Number(invoice.paid || 0);
      const roundedAmount = Math.round(amount * 100) / 100;
      const remaining = Math.round((total - alreadyPaid) * 100) / 100;
      validatePayment(roundedAmount, remaining);
      paidTotal = Math.round((alreadyPaid + roundedAmount) * 100) / 100;
      tx.create(paymentRef, {
        id: paymentRef.id,
        invoiceId,
        amount: roundedAmount,
        date: now.toISOString().slice(0, 10),
        method,
        createdAt: now.toISOString(),
      });
      tx.update(invoiceRef, { paid: paidTotal, status: paidTotal >= total ? "Paid" : "Partial" });
    });
    return res.status(201).json({ success: true, paymentId: paymentRef.id, paid: paidTotal });
  } catch (error) { return handleError(res, error); }
}
