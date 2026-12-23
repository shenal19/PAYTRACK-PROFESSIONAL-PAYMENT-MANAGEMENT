export type Client={id:string;name:string;company:string;email:string;phone:string};
export type Invoice={id:string;number:string;clientId:string;title:string;amount:number;paid:number;due:string;status:'Paid'|'Pending'|'Overdue'|'Partial';portalToken?:string;subtotal?:number;taxRate?:number;taxAmount?:number;discountRate?:number;discountAmount?:number};
export type Payment={id:string;invoiceId:string;amount:number;date:string;method:string};
export type Reminder={id:string;invoiceId:string;channel:'copy'|'whatsapp'|'email'|'email_test';status:'draft'|'handed_off'|'accepted'|'sent'|'delivered'|'bounced'|'complained'|'delayed'|'failed';message:string;createdAt:string;recipient:string};

