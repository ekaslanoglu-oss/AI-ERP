// Ortak girdi doğrulayıcıları.
import { bad,plainBody,versionValue,optionalText,booleanValue,bodyId,onlyQuery,paging,searchText,activeFilter } from '../../core/validation.js';
// İş emri liste süzgeci: open = planlanmış (iptal olmayan) iş emri olan siparişler.
export const WORK_ORDER_FILTERS=Object.freeze(['open','completed','cancelled','all']);
// Parça listesi süzgeci.
export function partListQuery(query={}) {
 onlyQuery(query,['q','customer_id','active','limit','offset']);
 return {q:searchText(query.q),customerId:query.customer_id===undefined?null:bodyId(query.customer_id,'INVALID_FILTER'),active:activeFilter(query.active),...paging(query)};
}
// Parça kartı güncellemesi: ad, malzeme önerisi, etkinlik (tam belge). Parça no ve müşteri değişmez.
export function partUpdateInput(body) {
 plainBody(body,['version','name','material_grade','material_size','active','is_critical']);
 return {version:versionValue(body.version),name:optionalText(body.name,500,'INVALID_NAME'),material_grade:optionalText(body.material_grade,100,'INVALID_MATERIAL'),
  material_size:optionalText(body.material_size,100,'INVALID_MATERIAL'),active:booleanValue(body.active,'INVALID_ACTIVE'),
  // Kritik parça işareti (K-145); gönderilmezse değişmez.
  ...(body.is_critical===undefined?{}:{is_critical:booleanValue(body.is_critical,'INVALID_CRITICAL')})};
}
// İş emri listesi (sipariş iş emri numarasına göre gruplu).
export function workOrderListQuery(query={}) {
 onlyQuery(query,['q','status','urgent','limit','offset']);
 if(query.status!==undefined && !WORK_ORDER_FILTERS.includes(query.status)) throw bad('INVALID_FILTER');
 if(query.urgent!==undefined && query.urgent!=='true') throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'open',urgent:query.urgent==='true',...paging(query)};
}
// Acil işareti: urgent=true/false; not isteğe bağlı.
export function markUrgentInput(body) {
 plainBody(body,['version','urgent','note']);
 const urgent=booleanValue(body.urgent,'INVALID_URGENT');
 return {version:versionValue(body.version),urgent,note:urgent?optionalText(body.note,500,'INVALID_NOTE'):null};
}
// Sipariş iş emri numarası: IE-2026-0001 (yıl + firma geneli yıllık sıra, en az 4 hane).
export const formatOrderWorkOrderNumber=(year,sequence)=>`IE-${year}-${String(sequence).padStart(4,'0')}`;
// Kalem iş emri numarası: sipariş numarası + kalem eki (3 hane), IE-2026-0001-001.
export const formatWorkOrderNumber=(base,lineNo)=>`${base}-${String(lineNo).padStart(3,'0')}`;

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / girdi şeması (Adım 09): parça kartı ve iş emri uçları, iş emri numara biçimleri.
 * Numara sipariş bazlıdır (kullanıcı kararı, 9 Kasım 2026): sipariş onayında IE-YYYY-NNNN verilir, kalemler -001, -002… eki
 * alır. Ek, onaydaki kalem sırasıdır ve değişmez.
 */
