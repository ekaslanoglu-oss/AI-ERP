// Ortak girdi doğrulayıcıları.
import { bad,plainBody,versionValue,requiredText,optionalText,bodyId,onlyQuery,paging,searchText } from '../../core/validation.js';
// Teklif şemasındaki ondalık doğrulayıcı ve seçenekler.
import { decimalValue,FREIGHT } from './quotes.schemas.js';
// Sabit listeler.
export const ORDER_STATUSES=Object.freeze(['draft','confirmed','completed','cancelled']);
export const PROCESS_STAGES=Object.freeze(['pre','post']);
// Sınırlar: sipariş en çok 100 kalem (iş emri eki 3 hane), kalem başına en çok 20 dış proses.
export const MAX_ORDER_LINES=100, MAX_PROCESSES=20;
const ID=/^[1-9][0-9]{0,17}$/;
// Takvim günü: YYYY-MM-DD, gerçek tarih, yıl 2000–2999.
export function dateValue(value,code) {
 if(typeof value!=='string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) throw bad(code);
 const [year,month,day]=value.split('-').map(Number), date=new Date(Date.UTC(year,month-1,day));
 if(year<2000 || year>2999 || date.getUTCMonth()!==month-1 || date.getUTCDate()!==day) throw bad(code);
 return value;
}
// İsteğe bağlı tarih (null/boş = yok).
const optionalDate=(value,code)=>value===undefined||value===null||value===''?null:dateValue(value,code);
// Müşteri sipariş numarası (PO): 1–100 karakter, kontrol karakteri yok.
// PO isteğe bağlıdır (K-105): müşteri numarayı sonradan gönderebilir; boş → null ("PO bekleniyor").
const poValue=value=>optionalText(value,100,'INVALID_CUSTOMER_PO');
// Gerekçe (iptal, termin değişikliği).
function reasonValue(value) {
 if(value===undefined || value===null || (typeof value==='string' && !value.trim())) throw bad('REASON_REQUIRED');
 return requiredText(value,1000,'INVALID_REASON',{multiline:true});
}
// Liste süzgeci.
export function orderListQuery(query={}) {
 onlyQuery(query,['q','customer_id','status','limit','offset']);
 if(query.status!==undefined && !ORDER_STATUSES.includes(query.status)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),customerId:query.customer_id===undefined?null:bodyId(query.customer_id,'INVALID_FILTER'),status:query.status??null,...paging(query)};
}
// Teklif → sipariş: müşteri PO zorunlu; kalemler verilmezse teklifin bütün kalemleri.
export function convertInput(body) {
 plainBody(body,['customer_po','order_date','quote_line_ids']);
 let lineIds=null;
 if(body.quote_line_ids!==undefined) {
  if(!Array.isArray(body.quote_line_ids) || !body.quote_line_ids.length || body.quote_line_ids.length>MAX_ORDER_LINES
   || body.quote_line_ids.some(id=>typeof id!=='string' || !ID.test(id)) || new Set(body.quote_line_ids).size!==body.quote_line_ids.length) throw bad('INVALID_LINES');
  lineIds=body.quote_line_ids;
 }
 return {customer_po:poValue(body.customer_po),order_date:optionalDate(body.order_date,'INVALID_ORDER_DATE'),quoteLineIds:lineIds};
}
// Kalem dış prosesi.
function processValue(item) {
 plainBody(item,['process_type_id','stage','standard','notes']);
 if(!PROCESS_STAGES.includes(item.stage)) throw bad('INVALID_PROCESS');
 return {process_type_id:bodyId(item.process_type_id,'INVALID_PROCESS'),stage:item.stage,
  // Uygulanacak standart (K-070): iş emrindeki dış proses adımına geçer.
  standard:optionalText(item.standard,200,'INVALID_PROCESS'),notes:optionalText(item.notes,500,'INVALID_PROCESS')};
}
function processesValue(value) {
 if(value===undefined) return [];
 if(!Array.isArray(value) || value.length>MAX_PROCESSES) throw bad('INVALID_PROCESS');
 return value.map(processValue);
}
// Müşteri / denetçi muayenesi şartı (K-122): true/false; verilmezse yok.
function inspectionFlag(value) {
 if(value===undefined || value===null) return false;
 if(typeof value!=='boolean') throw bad('INVALID_CUSTOMER_INSPECTION');
 return value;
}
// Kalemin üretim bilgileri: kafile no (K-033), malzeme cinsi, standardı ve ölçüsü, dış prosesler, müşteri muayenesi şartı (K-122).
function productionInfo(item) {
 return {customer_inspection_required:inspectionFlag(item.customer_inspection_required),lot_no:optionalText(item.lot_no,60,'INVALID_LOT_NO'),material_grade:optionalText(item.material_grade,100,'INVALID_MATERIAL'),
  material_standard:optionalText(item.material_standard,100,'INVALID_MATERIAL'),  material_size:optionalText(item.material_size,100,'INVALID_MATERIAL'),processes:processesValue(item.processes)};
}
// Taslak kalemi: teklif kalemi + adet + termin + üretim bilgileri. Fiyat ve parça bilgisi teklif kaleminden gelir (girilmez).
function draftLineValue(item) {
 plainBody(item,['id','quote_line_id','quantity','due_date','lot_no','material_grade','material_standard','material_size','processes','customer_inspection_required']);
 if(item.id!==undefined && (typeof item.id!=='string' || !ID.test(item.id))) throw bad('INVALID_LINE');
 return {id:item.id??null,quote_line_id:bodyId(item.quote_line_id,'INVALID_LINE'),quantity:decimalValue(item.quantity,{scale:4,positive:true},'INVALID_QUANTITY'),
  due_date:optionalDate(item.due_date,'INVALID_DUE_DATE'),...productionInfo(item)};
}
// Taslak güncellemesi: tam başlık + kalemlerin tam listesi.
export function orderUpdateInput(body) {
 plainBody(body,['version','customer_po','order_date','due_date','delivery_place','freight_by','payment_terms','notes','lines']);
 if(!Array.isArray(body.lines) || body.lines.length>MAX_ORDER_LINES) throw bad('INVALID_LINES');
 const lines=body.lines.map(draftLineValue), ids=lines.filter(line=>line.id).map(line=>line.id);
 if(new Set(ids).size!==ids.length) throw bad('INVALID_LINES');
 const freight=body.freight_by===undefined||body.freight_by===null||body.freight_by===''?null:body.freight_by;
 if(freight!==null && !FREIGHT.includes(freight)) throw bad('INVALID_FREIGHT');
 return {version:versionValue(body.version),header:{customer_po:poValue(body.customer_po),order_date:dateValue(body.order_date,'INVALID_ORDER_DATE'),
  due_date:optionalDate(body.due_date,'INVALID_DUE_DATE'),
  delivery_place:optionalText(body.delivery_place,200,'INVALID_DELIVERY_PLACE'),freight_by:freight,payment_terms:optionalText(body.payment_terms,300,'INVALID_PAYMENT_TERMS'),
  notes:body.notes===undefined||body.notes===null||(typeof body.notes==='string'&&!body.notes.trim())?null:requiredText(body.notes,4000,'INVALID_NOTES',{multiline:true})},lines};
}
// Onaylı siparişte kalem bilgisi güncellemesi (adet, fiyat, termin hariç).
export function lineInfoInput(body) {
 plainBody(body,['version','lot_no','material_grade','material_standard','material_size','processes','customer_inspection_required']);
 return {version:versionValue(body.version),...productionInfo(body)};
}
// Termin değişikliği: yeni tarih + gerekçe. Sipariş termini zorunlu; kalemde null = kendi terminini kaldır (sipariş terminine uyar).
// Onaylı siparişe sonradan gelen PO (K-105): bir kez girilir, zorunlu.
export function setPoInput(body) {
 plainBody(body,['version','customer_po']);
 return {version:versionValue(body.version),customer_po:requiredText(body.customer_po,100,'INVALID_CUSTOMER_PO')};
}
export function changeDueInput(body,{nullable=false}={}) {
 plainBody(body,['version','due_date','reason']);
 const due=nullable?optionalDate(body.due_date,'INVALID_DUE_DATE'):dateValue(body.due_date,'INVALID_DUE_DATE');
 return {version:versionValue(body.version),due_date:due,reason:reasonValue(body.reason)};
}
// Onay: yalnız sürüm.
export function confirmInput(body) {
 plainBody(body,['version']);
 return {version:versionValue(body.version)};
}
// İptal: sürüm + gerekçe.
export function cancelInput(body) {
 plainBody(body,['version','reason']);
 return {version:versionValue(body.version),reason:reasonValue(body.reason)};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / sipariş girdi şeması (Adım 09).
 * Sipariş müşterinin sipariş numarasıyla (PO) tanınır; iç sipariş numarası yoktur. Kalemler yalnız siparişin teklifindeki
 * kalemlerden gelir (quote_line_id); parça no, açıklama, resim revizyonu ve birim fiyat teklif kaleminden kopyalanır, istemci
 * gönderemez. Adet değiştirilebilir (string ondalık). Aynı teklif kalemi farklı termin/kafile için birden çok kaleme bölünebilir.
 * Tarihler YYYY-MM-DD. Termin siparişin üst kısmındadır (taslakta boş olabilir, onayda zorunlu); kalem termini isteğe bağlıdır,
 * boşsa sipariş termini geçerlidir (kullanıcı kararı, 9 Kasım 2026).
 */
