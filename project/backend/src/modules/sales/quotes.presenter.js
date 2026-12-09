// Ortak biçim yardımcıları (core/format.js).
import { iso } from '../../core/format.js';
// Ekranda gösterilen durum: gönderilmiş ve süresi geçmişse "expired".
const displayStatus=row=>row.status==='sent' && row.expired?'expired':row.status;
// Liste satırı (maliyet içermez).
export function presentQuoteSummary(row) {
 return {id:String(row.id),number:row.number,revision:row.revision,status:row.status,display_status:displayStatus(row),currency:row.currency,
  quote_date:row.quote_date??null,valid_until:row.valid_until??null,line_count:row.line_count,subtotal:row.subtotal,total:row.total,
  customer:{id:String(row.customer_id),code:row.customer_code,name:row.customer_name},customer_rfq_no:row.customer_rfq_no??null,
  version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at)};
}
// Kalem; maliyet alanları yalnız costing izniyle.
function presentLine(row,costing) {
 const line={id:String(row.id),line_no:row.line_no,part_no:row.part_no,description:row.description??null,drawing_revision:row.drawing_revision??null,
  material_grade:row.material_grade??null,material_size:row.material_size??null,quantity:row.quantity,unit_price:row.unit_price,line_total:row.line_total,price_source:row.price_source,ordered_quantity:row.ordered_quantity??'0'};
 if(costing) Object.assign(line,{margin_percent:row.margin_percent??null,unit_cost:row.unit_cost??null,suggested_unit_price:row.suggested_unit_price??null,
  cost_components:row.cost_components??[]});
 return line;
}
// Ayrıntı.
export function presentQuote(row,lines,{costing,orders=[]}) {
 return {...presentQuoteSummary(row),vat_rate:row.vat_rate,validity_days:row.validity_days,lead_time_value:row.lead_time_value??null,lead_time_unit:row.lead_time_unit??null,
  delivery_place:row.delivery_place??null,freight_by:row.freight_by??null,payment_terms:row.payment_terms??null,contact_name:row.contact_name??null,
  contact_email:row.contact_email??null,notes:row.notes??null,vat_amount:row.vat_amount,
  customer:{id:String(row.customer_id),code:row.customer_code,name:row.customer_name,party_id:String(row.customer_party_id),active:row.customer_active===true},
  prepared_by:{id:row.prepared_by,name:row.prepared_by_name},
  decision:row.decided_at?{at:iso(row.decided_at),by:{id:row.decided_by,name:row.decided_by_name},reference:row.decision_reference??null,reason:row.decision_reason??null}:null,
  costing_visible:costing===true,lines:lines.map(line=>presentLine(line,costing)),
  orders:orders.map(order=>({id:String(order.id),customer_po:order.customer_po,work_order_number:order.work_order_number??null,status:order.status}))};
}
// Çıktı belgesi; maliyet bölümü yalnız costing izniyle.
export function presentDocument(document,{costing}) {
 const {costing:costs,...rest}=document;
 return costing?{...rest,costing:costs??[]}:rest;
}
// Gönderilmiş sürüm (belge verilirse dahil).
export function presentRevision(row,{costing}={}) {
 const item={revision:row.revision,sent_at:iso(row.sent_at),sent_by:{id:row.sent_by,name:row.sent_by_name},currency:row.currency,subtotal:row.subtotal,
  vat_amount:row.vat_amount,total:row.total};
 if(row.snapshot) item.document=presentDocument(row.snapshot,{costing:costing===true});
 return item;
}
// Komut yanıtı: kısa (idempotency kaydı 64 KB sınırı); ayrıntı GET ile okunur.
export const presentCommandResult=row=>({item:{id:String(row.id),number:row.number,revision:row.revision,status:row.status,version:row.version}});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / teklif presenter (Adım 08).
 * Para ve miktarlar DB'den gelen NUMERIC string'leriyle döner (yuvarlama ekranda yapılmaz, gösterim biçimlenir).
 * Maliyet alanları (kâr oranı, birim maliyet, önerilen fiyat, maliyet satırları, belgedeki costing bölümü) yalnız
 * "sales.quotes.costing" izniyle döner. display_status, süresi geçmiş gönderilmiş teklifi "expired" gösterir (ayrı durum değil).
 */
