// Ortak uyarı yardımcıları.
import { alertQuery,joinText } from '../../core/alerts.js';
import { trimDecimal } from '../../core/format.js';
// Satış uyarıları (K-134): kalite onayı bekleyen sevkiyatlar.
export function createSalesAlerts(db) {
 const query=alertQuery(db);
 return Object.freeze({
  async shipmentsAwaitingQuality() {
   const rows=await query(`SELECT s.id::text AS id,s.number,l.part_no,c.code AS customer_code,s.quantity::text AS quantity,to_char(s.created_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS date
    FROM sales.shipments s JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id JOIN sales.customers c ON c.id=o.customer_id
    WHERE s.status='draft' ORDER BY s.id`);
   return rows.map(row=>({key:`shipment-approval:${row.id}`,type:'shipment_approval',severity:'info',title:'Sevkiyat kalite onayı bekliyor',
    text:joinText(row.number,row.part_no,row.customer_code,trimDecimal(row.quantity)+' adet'),date:row.date}));
  },
 });
}
