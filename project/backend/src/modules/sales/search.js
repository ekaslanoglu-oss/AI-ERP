import { hit,searchRows } from '../../core/search.js';
const CUSTOMER='JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties p ON p.id=c.party_id';
const cancelled=row=>row.status==='cancelled'&&'iptal';
// Satış kayıtlarında arama (K-135; salt okuma). Fiyat ve vergi numarası aranmaz, gösterilmez.
export const createSalesSearch=db=>Object.freeze({
 customers:async input=>(await searchRows(db,{from:'sales.customers c JOIN accounting.parties p ON p.id=c.party_id',id:'c.id',head:'c.code',select:'p.legal_name AS name,p.active',texts:['p.legal_name']},input))
  .map(row=>hit(row,row.name,!row.active&&'pasif')),
 quotes:async input=>(await searchRows(db,{from:`sales.quotes o ${CUSTOMER}`,id:'o.id',head:'o.number',select:'p.legal_name AS name,o.status',
  texts:['o.customer_rfq_no','c.code','p.legal_name',`(SELECT string_agg(concat_ws(' ',l.part_no,l.description),' ') FROM sales.quote_lines l WHERE l.quote_id=o.id)`]},input)).map(row=>hit(row,row.name,cancelled(row))),
 orders:async input=>(await searchRows(db,{from:`sales.orders o ${CUSTOMER}`,id:'o.id',head:'COALESCE(o.work_order_number,o.customer_po)',select:'o.customer_po,p.legal_name AS name,o.status',
  texts:['o.customer_po','c.code','p.legal_name',`(SELECT string_agg(concat_ws(' ',l.part_no,l.description,l.lot_no),' ') FROM sales.order_lines l WHERE l.order_id=o.id)`]},input))
  .map(row=>hit(row,row.name,'PO '+row.customer_po,cancelled(row))),
 shipments:async input=>(await searchRows(db,{from:`sales.shipments s JOIN production.work_orders w ON w.id=s.work_order_id JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id ${CUSTOMER}`,
  id:'s.id',head:'s.number',select:'l.part_no,p.legal_name AS name,s.coc_number,s.status',texts:['s.coc_number','s.waybill_no','w.number','l.part_no','l.lot_no','o.customer_po','c.code','p.legal_name']},input))
  .map(row=>hit(row,row.part_no,row.name,row.coc_number,cancelled(row))),
 returns:async input=>(await searchRows(db,{from:`sales.returns r JOIN sales.shipments s ON s.id=r.shipment_id JOIN production.work_orders w ON w.id=s.work_order_id JOIN sales.order_lines l ON l.id=s.order_line_id
  JOIN sales.orders o ON o.id=l.order_id ${CUSTOMER}`,id:'r.id',head:'r.number',select:'l.part_no,p.legal_name AS name,r.status',texts:['r.customer_reference','s.number','w.number','l.part_no','c.code','p.legal_name']},input))
  .map(row=>hit(row,row.part_no,row.name,cancelled(row))),
});
