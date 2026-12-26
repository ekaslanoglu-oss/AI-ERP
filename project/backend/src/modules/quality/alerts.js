// Ortak uyarı yardımcıları.
import { alertQuery,joinText,trDate,todayIso } from '../../core/alerts.js';
import { settingSql } from '../../core/app-settings.js';
import { QUALITY_PERMISSIONS } from './policies.js';
import { trimDecimal } from '../../core/format.js';
// Kalite uyarıları (K-134): karar bekleyen uygunsuzluklar, cevap günü yaklaşan / geçen müşteri şikâyetleri (K-142).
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
  // Cevap verilmemiş şikâyet: sorumlusuna ve şikâyetleri yönetenlere. Cevap yazılınca uyarı kalkar.
  async complaints(actor) {
   const rows=await query(`SELECT k.id::text AS id,k.number,c.code,ow.full_name AS owner,k.due_date::text AS date FROM quality.customer_complaints k JOIN sales.customers c ON c.id=k.customer_id JOIN system.users ow ON ow.id=k.owner_user_id
    WHERE k.status='open' AND k.answered_on IS NULL AND k.due_date<=(now() AT TIME ZONE 'Europe/Istanbul')::date+${settingSql('complaint_due_days')} AND (:manager OR k.owner_user_id=CAST(:actorId AS bigint)) ORDER BY k.due_date,k.id`,
    {actorId:actor.id,manager:actor.permissions.includes(QUALITY_PERMISSIONS.complaintsManage)}), today=todayIso();
   return rows.map(row=>{const base={text:joinText(row.number,row.code,'son gün '+trDate(row.date),'sorumlu '+row.owner),date:row.date,record_id:row.id};
    return row.date<today?{key:`complaint-overdue:${row.id}:${row.date}`,type:'complaint_overdue',severity:'danger',title:'Müşteri şikâyetine cevap gecikti',...base}
     :{key:`complaint-due:${row.id}:${row.date}`,type:'complaint_due',severity:'warning',title:'Müşteri şikâyetinin cevap günü yaklaşıyor',...base};});
  },
 });
}
