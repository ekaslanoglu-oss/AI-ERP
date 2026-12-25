// Ortak uyarı yardımcıları.
import { alertQuery,joinText } from '../../core/alerts.js';
import { trimDecimal } from '../../core/format.js';
// Kalite uyarıları (K-134): karar bekleyen uygunsuzluklar.
export function createQualityAlerts(db) {
 const query=alertQuery(db);
 return Object.freeze({
  async openNonconformances() {
   const rows=await query(`SELECT n.id::text AS id,n.number,w.number AS work_order_number,l.part_no,n.quantity::text AS quantity,
    to_char(n.detected_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS date
    FROM quality.nonconformances n LEFT JOIN production.work_orders w ON w.id=n.work_order_id LEFT JOIN sales.order_lines l ON l.id=w.order_line_id
    WHERE n.status='open' ORDER BY n.id DESC`);
   return rows.map(row=>({key:`nonconformance:${row.id}`,type:'nonconformance',severity:'danger',title:'Uygunsuzluk açıldı, karar bekliyor',
    text:joinText(row.number,row.work_order_number,row.part_no,trimDecimal(row.quantity)+' adet'),date:row.date}));
  },
 });
}
