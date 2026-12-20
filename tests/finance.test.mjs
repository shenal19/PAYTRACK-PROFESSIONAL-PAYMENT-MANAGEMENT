import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateInvoiceTotals,getInvoiceStatus,validatePayment,nextInvoiceNumber} from '../src/lib/finance.ts';

test('calculates tax and discount using rounded currency values',()=>{
 assert.deepEqual(calculateInvoiceTotals(100,{discountRate:10,taxRate:20}),{subtotal:100,discount:10,tax:18,total:108});
});
test('rejects invalid invoice amounts and adjustment rates',()=>{
 assert.throws(()=>calculateInvoiceTotals(0,{discountRate:0,taxRate:0}),/greater than zero/);
 assert.throws(()=>calculateInvoiceTotals(100,{discountRate:101,taxRate:0}),/Discount/);
 assert.throws(()=>calculateInvoiceTotals(100,{discountRate:0,taxRate:-1}),/Tax rate/);
});
test('derives paid, partial, overdue and pending states',()=>{
 assert.equal(getInvoiceStatus({amount:100,paid:100,due:'2026-12-01'},'2026-12-20'),'Paid');
 assert.equal(getInvoiceStatus({amount:100,paid:25,due:'2026-12-30'},'2026-12-20'),'Partial');
 assert.equal(getInvoiceStatus({amount:100,paid:0,due:'2026-12-01'},'2026-12-20'),'Overdue');
 assert.equal(getInvoiceStatus({amount:100,paid:0,due:'2026-12-30'},'2026-12-20'),'Pending');
});
test('validates payments against remaining balances',()=>{
 assert.doesNotThrow(()=>validatePayment(25,25));
 assert.throws(()=>validatePayment(0,25),/greater than zero/);
 assert.throws(()=>validatePayment(26,25),/exceeds/);
});
test('generates the next invoice number without reusing a sequence',()=>{
 assert.equal(nextInvoiceNumber([{number:'INV-2026-001'},{number:'INV-2026-009'}],2026),'INV-2026-010');
 assert.equal(nextInvoiceNumber([{number:'INV-2025-099'}],2026),'INV-2026-001');
});
