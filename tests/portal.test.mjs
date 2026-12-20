import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPublicInvoiceSnapshot,generatePortalToken} from '../src/lib/portal.ts';

const invoice={id:'i1',number:'INV-2026-001',clientId:'c1',title:'Design work',amount:120,paid:20,due:'2027-01-10',status:'Partial'};
const client={id:'c1',name:'A Client',company:'Example Co',email:'private@example.com',phone:'+10000000000'};

test('portal tokens contain 256 bits of random entropy in hex form',()=>{
 const token=generatePortalToken();
 assert.match(token,/^[a-f0-9]{64}$/);
 assert.notEqual(token,generatePortalToken());
});

test('public invoice projection exposes only the intended read-only fields',()=>{
 const data=buildPublicInvoiceSnapshot(invoice,client,'owner-1','Balaji Studio','2026-12-20T00:00:00.000Z');
 assert.deepEqual(Object.keys(data).sort(),['ownerUid','invoiceNumber','title','amount','paid','due','status','clientName','businessName','createdAt'].sort());
 assert.equal(data.clientName,'A Client');
 assert.equal('email' in data,false);
 assert.equal('phone' in data,false);
});

test('portal projection rejects missing owner and inconsistent invoice amounts',()=>{
 assert.throws(()=>buildPublicInvoiceSnapshot(invoice,client,' ','Studio'),/authenticated owner/);
 assert.throws(()=>buildPublicInvoiceSnapshot({...invoice,paid:130},client,'owner','Studio'),/amounts are invalid/);
});
