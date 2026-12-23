import type { VercelRequest, VercelResponse } from "../_lib/server.js";
import { firestore, handleError, methodNotAllowed, requireUser } from "../_lib/server.js";
import { getMonthlyInvoiceLimit, isWithinMonthlyInvoiceLimit } from "../../src/lib/billing.js";
import { calculateInvoiceTotals } from "../../src/lib/finance.js";

function validRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, "POST");
  try {
    const user = await requireUser(req);
    const { clientId, title, amount, due, subtotal, taxRate = 0, taxAmount = 0, discountRate = 0, discountAmount = 0 } = req.body || {};
    if (typeof clientId !== "string" || !clientId.trim() || typeof title !== "string" || !title.trim() || title.length > 180) {
      return res.status(400).json({ error: "Choose a client and enter an invoice description." });
    }
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      return res.status(400).json({ error: "Invoice total must be a valid positive amount." });
    }
    if (typeof due !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(Date.parse(due + "T00:00:00Z"))) {
      return res.status(400).json({ error: "Enter a valid invoice due date." });
    }
    if (subtotal !== undefined && (typeof subtotal !== "number" || !Number.isFinite(subtotal) || subtotal <= 0)) return res.status(400).json({ error: "Invalid invoice subtotal." });
    if (!validRate(taxRate) || !validRate(discountRate)) return res.status(400).json({ error: "Tax and discount rates must be between 0 and 100." });
    for (const value of [taxAmount, discountAmount]) {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return res.status(400).json({ error: "Invoice adjustments are invalid." });
    }

    const db = firestore();
    const userRef = db.collection("users").doc(user.uid);
    const clientRef = userRef.collection("clients").doc(clientId);
    const invoiceRef = userRef.collection("invoices").doc();
    const billingRef = userRef.collection("billing").doc("subscription");
    const now = new Date();
    const monthKey = now.toISOString().slice(0, 7).replace("-", "");
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const usageRef = userRef.collection("usage").doc("invoices_" + monthKey);
    const sequenceRef = userRef.collection("counters").doc("invoice_sequence_" + now.getUTCFullYear());
    let created: Record<string, unknown> | null = null;

    await db.runTransaction(async tx => {
      const [clientSnap, billingSnap, usageSnap, sequenceSnap] = await Promise.all([
        tx.get(clientRef), tx.get(billingRef), tx.get(usageRef), tx.get(sequenceRef),
      ]);
      if (!clientSnap.exists) throw Object.assign(new Error("The selected client does not exist in this workspace."), { status: 404 });
      const subscription = billingSnap.data() || {};
      const limit = getMonthlyInvoiceLimit(
        String(subscription.plan || ""),
        String(subscription.status || ""),
        Boolean(subscription.cancelAtCycleEnd),
        typeof subscription.currentEnd === "number" ? subscription.currentEnd : null,
      );
      const currentCount = Number(usageSnap.data()?.count || 0);
      if (!isWithinMonthlyInvoiceLimit(currentCount, limit)) {
        throw Object.assign(new Error("You have reached this month's invoice limit. Upgrade your PAYTRACK plan to create more invoices."), { status: 402 });
      }
      const nextSequence = Number(sequenceSnap.data()?.value || 0) + 1;
      const invoiceNumber = "INV-" + now.getUTCFullYear() + "-" + String(nextSequence).padStart(3, "0");
      const status = due < now.toISOString().slice(0, 10) ? "Overdue" : "Pending";
      created = {
        id: invoiceRef.id, number: invoiceNumber, clientId, title: title.trim(),
        amount: Math.round(amount * 100) / 100, paid: 0, due, status,
        subtotal: typeof subtotal === "number" ? Math.round(subtotal * 100) / 100 : Math.round(amount * 100) / 100,
        taxRate, taxAmount: Math.round(taxAmount * 100) / 100,
        discountRate, discountAmount: Math.round(discountAmount * 100) / 100,
        createdAt: now.toISOString(),
      };
      tx.create(invoiceRef, created);
      tx.set(usageRef, { count: currentCount + 1, monthStart, updatedAt: now.toISOString() }, { merge: true });
      tx.set(sequenceRef, { value: nextSequence, updatedAt: now.toISOString() }, { merge: true });
    });
    return res.status(201).json({ invoice: created });
  } catch (error) { return handleError(res, error); }
}
