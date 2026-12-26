// Ortak uyarı yardımcıları.
import { alertQuery,joinText,todayIso,trDate } from '../../core/alerts.js';
import { trimDecimal } from '../../core/format.js';
import { settingSql } from '../../core/app-settings.js';
import { PRODUCTION_PERMISSIONS } from './policies.js';
// Üretim uyarıları (K-134): termin ve atölyede kalite bekleyen kayıtlar.
export function createProductionAlerts(db) {
 const query=alertQuery(db);
 const step=row=>joinText(row.work_order_number,row.part_no,`${row.step_no}. adım ${row.operation_name??''}`.trim());
 return Object.freeze({
  // Termini geçen veya yaklaşan (sistem ayarı: work_order_due_days) açık iş emirleri.
  async dueWorkOrders() {
   const today=todayIso();
   const rows=await query(`SELECT * FROM (SELECT w.id::text AS id,w.number,l.part_no,c.code AS customer_code,to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due
    FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers c ON c.id=o.customer_id
    WHERE w.status IN ('planned','released') AND COALESCE(l.due_date,o.due_date)<=CAST(:today AS date)+${settingSql('work_order_due_days')}) x ORDER BY due,number`,{today});
   return rows.map(row=>{
    const late=row.due<today;
    return {key:`work-order-${late?'overdue':'due-soon'}:${row.id}:${row.due}`,type:late?'work_order_overdue':'work_order_due_soon',severity:late?'danger':'warning',
     title:late?'İş emrinin termini geçti':row.due===today?'İş emrinin termini bugün':'İş emrinin termini yaklaşıyor',text:joinText(row.number,row.part_no,row.customer_code,'termin '+trDate(row.due)),date:row.due};
   });
  },
  // Kalitenin kontrol etmesi beklenen adet kayıtları.
  async pendingEntries() {
   const rows=await query(`SELECT e.id::text AS id,w.number AS work_order_number,l.part_no,op.step_no,COALESCE(ot.name,pt.name) AS operation_name,
    (e.good_quantity+e.nonconforming_quantity)::text AS quantity,to_char(e.recorded_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS date
    FROM production.operation_entries e JOIN production.work_order_operations op ON op.id=e.operation_id JOIN production.work_orders w ON w.id=op.work_order_id
    JOIN sales.order_lines l ON l.id=w.order_line_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
    WHERE e.check_status='pending' AND w.status='released' ORDER BY e.recorded_at,e.id`);
   return rows.map(row=>({key:`shop-entry:${row.id}`,type:'shop_entry',severity:'info',title:'Kontrol bekleyen parça',text:joinText(step(row),trimDecimal(row.quantity)+' adet'),date:row.date}));
  },
  // Proje yöneticisinin kararını bekleyen adım atlama istekleri (K-136). record_id: tıklayınca açılacak iş emri.
  // İş emrinde hesabı olan proje yöneticisi seçiliyse yalnız ona, yoksa onay izni olanlara gider.
  async pendingSkips(actor) {
   const rows=await query(`SELECT q.id::text AS id,w.id::text AS work_order_id,w.number AS work_order_number,l.part_no,q.step_no,q.step_name AS operation_name,q.reason,
    to_char(q.created_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS date
    FROM production.operation_skip_requests q JOIN production.work_orders w ON w.id=q.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id
    JOIN production.work_order_operations op ON op.id=q.operation_id
    LEFT JOIN system.staff pm ON pm.id=w.project_manager_id AND pm.active LEFT JOIN system.users mu ON mu.id=pm.user_id AND mu.active WHERE q.status='pending' AND w.status='released' AND op.status='planned'
    AND CASE WHEN mu.id IS NOT NULL THEN mu.id=CAST(:actorId AS bigint) ELSE :approver END ORDER BY q.id`,{actorId:actor.id,approver:actor.permissions.includes(PRODUCTION_PERMISSIONS.skipApprove)});
   return rows.map(row=>({key:`operation-skip:${row.id}`,type:'operation_skip',severity:'warning',title:'Adım atlama onayınızı bekliyor',text:joinText(step(row),row.reason),date:row.date,record_id:row.work_order_id}));
  },
  // Kalitenin kararını bekleyen ilk parçalar.
  async pendingFirstPieces() {
   const rows=await query(`SELECT s.id::text AS id,w.number AS work_order_number,l.part_no,op.step_no,COALESCE(ot.name,pt.name) AS operation_name,m.code AS machine_code,
    to_char(s.started_at AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS date
    FROM production.operation_setups s JOIN production.work_order_operations op ON op.id=s.operation_id JOIN production.work_orders w ON w.id=op.work_order_id
    JOIN sales.order_lines l ON l.id=w.order_line_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
    LEFT JOIN system.machines m ON m.id=s.machine_id WHERE s.first_piece_status='pending' AND w.status='released' ORDER BY s.started_at,s.id`);
   return rows.map(row=>({key:`first-piece:${row.id}`,type:'first_piece',severity:'info',title:'İlk parça onayı bekliyor',text:joinText(step(row),row.machine_code),date:row.date}));
  },
 });
}
