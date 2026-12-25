import { hit,searchRows } from '../../core/search.js';
// Üretim kayıtlarında arama (K-135; salt okuma).
export const createProductionSearch=db=>Object.freeze({
 workOrders:async input=>(await searchRows(db,{from:`production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id
  JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties p ON p.id=c.party_id`,id:'w.id',head:'w.number',select:'l.part_no,l.description,c.code AS customer_code,w.status',
  texts:['l.part_no','l.description','l.lot_no','o.customer_po','c.code','p.legal_name']},input)).map(row=>hit(row,row.part_no,row.description,row.customer_code,row.status==='cancelled'&&'iptal')),
 parts:async input=>(await searchRows(db,{from:'production.parts t JOIN sales.customers c ON c.id=t.customer_id JOIN accounting.parties p ON p.id=c.party_id',id:'t.id',head:'t.part_no',
  select:'t.name,c.code AS customer_code,t.active',texts:['t.name','c.code','p.legal_name']},input)).map(row=>hit(row,row.name,row.customer_code,!row.active&&'pasif')),
});
