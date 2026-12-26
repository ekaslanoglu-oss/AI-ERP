// Ortak biçim yardımcıları (core/format.js).
import { iso } from '../../core/format.js';
export function productionRow(type,r){
 if(type==='part-revisions')return {id:String(r.id),part_id:String(r.part_id),part_no:r.part_no,part_name:r.part_name??null,customer_code:r.customer_code,
  revision:r.revision??null,created_at:iso(r.created_at),lines:r.lines,
  // K-116: durum (draft / released / obsolete), not, yayın / geçersiz kılma, iş emri sayısı, rota ve reçete.
  status:r.status??'released',notes:r.notes??null,version:r.version??0,released_at:iso(r.released_at),released_by:r.released_by_name??null,
  obsoleted_at:iso(r.obsoleted_at),obsoleted_by:r.obsoleted_by_name??null,obsolete_reason:r.obsolete_reason??null,work_orders:r.work_orders??0,
  routing_id:r.routing_id??null,bom_id:r.bom_id??null};
 return {id:String(r.id),work_order_id:String(r.work_order_id),number:r.number,work_status:r.work_status,part_no:r.part_no,
  drawing_revision:r.drawing_revision,step_no:r.step_no,execution:r.execution,status:r.status,name:r.name,machine:r.machine,
  description:r.description,planned_quantity:r.planned_quantity,started_at:iso(r.started_at),completed_at:iso(r.completed_at),document_no:r.document_no};
}
// Parça kartı (liste ve ayrıntı).
export function presentPart(row) {
 return {id:String(row.id),customer:{id:String(row.customer_id),code:row.customer_code,name:row.customer_name},part_no:row.part_no,name:row.name??null,
  material_grade:row.material_grade??null,material_size:row.material_size??null,active:row.active===true,is_critical:row.is_critical===true,version:row.version,
  revisions:(row.revisions??[]).map(item=>({id:String(item.id),revision:item.revision??null,status:item.status??'released',created_at:iso(item.created_at)})),
  created_at:iso(row.created_at),updated_at:iso(row.updated_at)};
}
// Parçanın sipariş geçmişi satırı (fiyatsız).
export const presentPartOrder=row=>({id:String(row.id),order_id:String(row.order_id),customer_po:row.customer_po,work_order_number:row.work_order_number??null,
 work_order:row.work_order??null,order_status:row.order_status,status:row.status,drawing_revision:row.drawing_revision??null,quantity:row.quantity,
 due_date:row.due_date??null,lot_no:row.lot_no??null});
// İş emri (fiyat içermez; termin/kafile/malzeme sipariş kaleminden).
export function presentWorkOrder(row) {
 return {id:String(row.id),number:row.number,status:row.status,is_urgent:row.is_urgent===true,urgent_note:row.urgent_note??null,line_no:row.line_no,
  method:row.method??null,first_article_required:row.first_article_required===true,routing_summary:row.routing_summary??null,released_at:iso(row.released_at),completed_at:iso(row.completed_at),completed_quantity:row.completed_quantity??null,current_step:row.current_step??null,
  part_no:row.part_no,part_critical:row.part_critical===true,description:row.description??null,drawing_revision:row.drawing_revision??null,quantity:row.quantity,shipped_quantity:row.shipped_quantity??'0',due_date:row.due_date??null,
  lot_no:row.lot_no??null,material_grade:row.material_grade??null,material_standard:row.material_standard??null,material_size:row.material_size??null,processes:row.processes??[],
  cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,version:row.version,
  ...(row.work_order_number?{order:{id:String(row.order_id),work_order_number:row.work_order_number,customer_po:row.customer_po,
   customer:{code:row.customer_code,name:row.customer_name}}}:{})};
}
// Gruplu liste: sipariş iş emri numarası başlığı + kalem iş emirleri (numara sırasıyla).
export function presentWorkOrderGroups({groups,rows}) {
 const byOrder=new Map(groups.map(group=>[group.order_id,[]]));
 for(const row of rows) byOrder.get(String(row.order_id))?.push(presentWorkOrder(row));
 return groups.map(group=>({order:{id:group.order_id,work_order_number:group.work_order_number,customer_po:group.customer_po,order_date:group.order_date,
  status:group.order_status,customer:{code:group.customer_code,name:group.customer_name}},has_urgent:group.has_urgent===true,nearest_due:group.nearest_due??null,
  work_orders:byOrder.get(group.order_id)}));
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / presenter (Adım 09). İş emri yanıtları fiyat içermez (üretim rolü fiyat görmez, Q13 önerisi).
 */
