import {useEffect,useState} from 'react';
import {doc,getDoc} from 'firebase/firestore';
import {db} from './lib/firebase';

type PublicInvoice={invoiceNumber:string;title:string;amount:number;paid:number;due:string;status:string;clientName:string;businessName:string};
const money=(value:number)=>new Intl.NumberFormat(undefined,{style:'currency',currency:'EUR'}).format(value);

export default function ClientPortal({token}:{token:string}){
 const [invoice,setInvoice]=useState<PublicInvoice|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{let active=true;const load=async()=>{if(!db){setError('The invoice portal is temporarily unavailable.');setLoading(false);return}try{const snapshot=await getDoc(doc(db,'publicInvoiceLinks',token));if(!snapshot.exists())throw new Error('This invoice link is invalid or has been revoked.');const data=snapshot.data() as PublicInvoice;if(active)setInvoice(data)}catch(e){if(active)setError(e instanceof Error?e.message:'Could not load invoice.')}finally{if(active)setLoading(false)}};void load();return()=>{active=false}},[token]);
 const balance=invoice?Math.max(0,invoice.amount-invoice.paid):0;
 return <main className="portal-shell"><section className="portal-card"><div className="auth-brand">paytrack<span>.</span></div><p className="auth-kicker">SECURE CLIENT PORTAL</p>{loading?<h1>Loading invoice…</h1>:error?<><h1>Invoice unavailable</h1><p className="auth-error">{error}</p></>:invoice&&<><h1>{invoice.businessName}</h1><p className="auth-sub">Invoice shared securely with {invoice.clientName}.</p><div className="portal-invoice-head"><div><small>INVOICE</small><h2>{invoice.invoiceNumber}</h2></div><span className={'status '+invoice.status.toLowerCase()}>{invoice.status}</span></div><h3>{invoice.title}</h3><p className="auth-sub">Due date: {invoice.due}</p><div className="portal-amounts"><div><span>Total</span><b>{money(invoice.amount)}</b></div><div><span>Paid</span><b>{money(invoice.paid)}</b></div><div><span>Balance due</span><b>{money(balance)}</b></div></div><p className="auth-foot">This is a read-only invoice view. Contact the business directly to arrange payment. Sharing this link grants access to this invoice only.</p></>}</section></main>;
}
