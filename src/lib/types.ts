export type Client={id:string;name:string;company:string;email:string;phone:string};
export type Invoice={id:string;number:string;clientId:string;title:string;amount:number;paid:number;due:string;status:'Paid'|'Pending'|'Overdue'|'Partial'};
export type Payment={id:string;invoiceId:string;amount:number;date:string;method:string};