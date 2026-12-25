import { hit,searchRows } from '../../core/search.js';
// Dış proses gönderimlerinde arama (K-135; salt okuma). Dönüşün GKK numarası da gönderimi bulur.
export const createExternalSearch=db=>Object.freeze({
 dispatches:async input=>(await searchRows(db,{from:`external.dispatches d JOIN purchasing.suppliers s ON s.id=d.supplier_id JOIN accounting.parties p ON p.id=s.party_id
  JOIN production.work_orders w ON w.id=d.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id`,id:'d.id',head:'d.number',select:'w.number AS work_order_number,l.part_no,p.legal_name AS name,d.status',
  texts:['w.number','l.part_no','s.code','p.legal_name','d.waybill_no',`(SELECT string_agg(concat_ws(' ',r.number,r.certificate_no),' ') FROM external.receipts r WHERE r.dispatch_id=d.id)`]},input))
  .map(row=>hit(row,row.work_order_number,row.part_no,row.name,row.status==='cancelled'&&'iptal')),
});
