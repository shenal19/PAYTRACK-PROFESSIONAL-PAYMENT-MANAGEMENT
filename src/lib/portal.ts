import type {Client,Invoice} from './types';

export type PublicInvoiceSnapshot = {
  ownerUid:string; invoiceNumber:string; title:string; amount:number; paid:number;
  due:string; status:Invoice['status']; clientName:string; businessName:string; createdAt:string;
};

export function generatePortalToken():string {
  const bytes=new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}

export function buildPublicInvoiceSnapshot(invoice:Invoice,client:Client|undefined,ownerUid:string,businessName:string,createdAt=new Date().toISOString()):PublicInvoiceSnapshot {
  if(!ownerUid.trim()) throw new Error('An authenticated owner is required.');
  if(!Number.isFinite(invoice.amount)||invoice.amount<0||!Number.isFinite(invoice.paid)||invoice.paid<0||invoice.paid>invoice.amount) throw new Error('Invoice amounts are invalid.');
  return {ownerUid,invoiceNumber:invoice.number,title:invoice.title,amount:invoice.amount,paid:invoice.paid,due:invoice.due,status:invoice.status,clientName:client?.name||'Client',businessName:businessName||'PAYTRACK workspace',createdAt};
}
