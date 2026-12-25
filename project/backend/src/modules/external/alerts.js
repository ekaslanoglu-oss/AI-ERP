// Ortak uyarı yardımcıları.
import { alertQuery,joinText } from '../../core/alerts.js';
import { trimDecimal } from '../../core/format.js';
// Dış proses uyarıları (K-134): GKK kararı bekleyen dönüşler.
export function createExternalAlerts(db) {
 const query=alertQuery(db);
 return Object.freeze({
  async pendingReceipts() {
   const rows=await query(`SELECT r.id::text AS id,r.number,w.number AS work_order_number,l.part_no,s.code AS supplier_code,r.quantity::text AS quantity,to_char(r.received_on,'YYYY-MM-DD') AS date
    FROM external.receipts r JOIN external.dispatches d ON d.id=r.dispatch_id JOIN purchasing.suppliers s ON s.id=d.supplier_id
    JOIN production.work_orders w ON w.id=d.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id WHERE r.status='pending' ORDER BY r.received_on,r.id`);
   return rows.map(row=>({key:`external-receipt:${row.id}`,type:'external_receipt',severity:'info',title:'Dış prosesten dönen parça kalite onayı bekliyor',
    text:joinText(row.number,row.work_order_number,row.part_no,row.supplier_code,trimDecimal(row.quantity)+' adet'),date:row.date}));
  },
 });
}
