import type {Invoice} from './types';

export type InvoiceAdjustment = { taxRate: number; discountRate: number };
export type InvoiceTotals = { subtotal: number; discount: number; tax: number; total: number };

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function calculateInvoiceTotals(subtotal: number, adjustment: InvoiceAdjustment): InvoiceTotals {
  if (!Number.isFinite(subtotal) || subtotal <= 0) throw new Error('Invoice subtotal must be greater than zero.');
  const { taxRate, discountRate } = adjustment;
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) throw new Error('Tax rate must be between 0 and 100%.');
  if (!Number.isFinite(discountRate) || discountRate < 0 || discountRate > 100) throw new Error('Discount must be between 0 and 100%.');
  const discount = roundMoney(subtotal * discountRate / 100);
  const taxable = roundMoney(subtotal - discount);
  const tax = roundMoney(taxable * taxRate / 100);
  return { subtotal: roundMoney(subtotal), discount, tax, total: roundMoney(taxable + tax) };
}

export function getInvoiceStatus(invoice: Pick<Invoice, 'amount' | 'paid' | 'due'>, today = new Date().toISOString().slice(0, 10)): Invoice['status'] {
  if (invoice.paid >= invoice.amount) return 'Paid';
  if (invoice.paid > 0) return 'Partial';
  return invoice.due < today ? 'Overdue' : 'Pending';
}

export function validatePayment(amount: number, remaining: number): void {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Payment must be greater than zero.');
  if (!Number.isFinite(remaining) || remaining < 0) throw new Error('Invoice balance is invalid.');
  if (amount > remaining + 0.000001) throw new Error('Payment exceeds the remaining balance.');
}

export function nextInvoiceNumber(invoices: Pick<Invoice, 'number'>[], year = new Date().getFullYear()): string {
  const prefix = `INV-${year}-`;
  const highest = invoices.reduce((max, invoice) => {
    if (!invoice.number.startsWith(prefix)) return max;
    const parsed = Number(invoice.number.slice(prefix.length));
    return Number.isInteger(parsed) ? Math.max(max, parsed) : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(3, '0')}`;
}
