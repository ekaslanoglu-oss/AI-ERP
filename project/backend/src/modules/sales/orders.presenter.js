// Ortak biçim yardımcıları (core/format.js).
import { iso } from '../../core/format.js';
// Liste satırı.
export function presentOrderSummary(row) {
 return {id:String(row.id),customer_po:row.customer_po,work_order_number:row.work_order_number??null,status:row.status,order_date:row.order_date,currency:row.currency,
  customer:{id:String(row.customer_id),code:row.customer_code,name:row.customer_name},quote:{id:String(row.quote_id),number:row.quote_number,revision:row.quote_revision},
  line_count:row.line_count,nearest_due:row.nearest_due??null,subtotal:row.subtotal,version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at)};
}
// Kalem.
function presentLine(row) {
 return {id:String(row.id),line_no:row.line_no,quote_line_id:String(row.quote_line_id),part_no:row.part_no,description:row.description??null,
  drawing_revision:row.drawing_revision??null,part_id:row.part_id??null,quantity:row.quantity,unit_price:row.unit_price,line_total:row.line_total,
  original_due_date:row.original_due_date??null,due_date:row.due_date??null,effective_due_date:row.effective_due_date??null,
  effective_original_due_date:row.effective_original_due_date??null,lot_no:row.lot_no??null,lot_no_reused:row.lot_no_reused===true,
  material_grade:row.material_grade??null,material_standard:row.material_standard??null,material_size:row.material_size??null,customer_inspection_required:row.customer_inspection_required===true,status:row.status,cancelled_at:iso(row.cancelled_at),cancel_reason:row.cancel_reason??null,
  quote_quantity:row.quote_quantity,ordered_elsewhere:row.ordered_elsewhere,
  processes:(row.processes??[]).map(item=>({process_type_id:String(item.process_type_id),name:item.name,active:item.active===true,stage:item.stage,standard:item.standard??null,notes:item.notes??null})),
  work_order:row.work_order?{id:String(row.work_order.id),number:row.work_order.number,status:row.work_order.status,is_urgent:row.work_order.is_urgent===true}:null};
}
// Ayrıntı.
export function presentOrder(row,lines) {
 return {...presentOrderSummary(row),due_date:row.due_date??null,original_due_date:row.original_due_date??null,vat_rate:row.vat_rate,delivery_place:row.delivery_place??null,freight_by:row.freight_by??null,payment_terms:row.payment_terms??null,
  notes:row.notes??null,vat_amount:row.vat_amount,total:row.total,
  customer:{id:String(row.customer_id),code:row.customer_code,name:row.customer_name,active:row.customer_active===true},
  confirmation:row.confirmed_at?{at:iso(row.confirmed_at),by:{id:row.confirmed_by,name:row.confirmed_by_name}}:null,
  cancellation:row.cancelled_at?{at:iso(row.cancelled_at),by:{id:row.cancelled_by,name:row.cancelled_by_name},reason:row.cancel_reason}:null,
  lines:lines.map(presentLine)};
}
// Komut yanıtı: kısa (idempotency kaydı 64 KB sınırı); ayrıntı GET ile okunur.
export const presentOrderResult=row=>({item:{id:String(row.id),customer_po:row.customer_po,work_order_number:row.work_order_number??null,status:row.status,version:row.version}});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / sipariş presenter (Adım 09). Para ve miktarlar NUMERIC string olarak döner.
 * Sipariş uçları sales.orders.read ister; fiyatlar bu izinle görünür. Üretim rolü iş emirlerini production uçlarından fiyatsız okur.
 */
