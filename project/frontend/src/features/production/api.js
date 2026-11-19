// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş alanlar gönderilmez.
function queryString(values) {
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 const text=params.toString(); return text?'?'+text:'';
}
// İş emirleri (sipariş iş emri numarasına göre gruplu): {items:[{order, has_urgent, nearest_due, work_orders}], total, limit, offset}.
export const listWorkOrders=filters=>api('/production/work-orders'+queryString(filters));
// Üretim / Parça Takip Tablosu.
export const listTracking=filters=>api('/production/tracking'+queryString(filters));
// Acil işareti.
export const markWorkOrderUrgent=(id,body,key)=>api('/production/work-orders/'+encodeURIComponent(id)+'/actions/mark-urgent',{method:'POST',body,idempotencyKey:key});
// İş emri planı (Adım 10): seçenekler, plan, şablon, FRM-10 verisi, kaydetme ve üretime açma.
export const getPlanOptions=()=>api('/production/work-orders/plan-options');
export const getWorkOrderPlan=id=>api('/production/work-orders/'+encodeURIComponent(id)+'/plan');
export const getPlanTemplate=(id,query)=>api('/production/work-orders/'+encodeURIComponent(id)+'/plan-template'+queryString(query));
export const getWorkOrderDocument=id=>api('/production/work-orders/'+encodeURIComponent(id)+'/document');
export const updateWorkOrderPlan=(id,body,key)=>api('/production/work-orders/'+encodeURIComponent(id)+'/actions/update-plan',{method:'POST',body,idempotencyKey:key});
export const releaseWorkOrder=(id,body,key)=>api('/production/work-orders/'+encodeURIComponent(id)+'/actions/release',{method:'POST',body,idempotencyKey:key});
// Atölye (Adım 11): pano, adım, kalite kutusu, personel; PIN'li komutlar (gövdede staff_id + pin).
export const shopStaff=()=>api('/production/shop-floor/staff');
export const shopBoard=filters=>api('/production/shop-floor/work-orders'+queryString(filters));
export const shopInbox=()=>api('/production/shop-floor/inbox');
export const shopOperation=id=>api('/production/shop-floor/operations/'+encodeURIComponent(id));
export const shopCommand=(path,body,key)=>api('/production/shop-floor'+path,{method:'POST',body,idempotencyKey:key});
// Ofis: iş emri ilerlemesi ve adet kaydı iptali.
export const getWorkOrderProgress=id=>api('/production/work-orders/'+encodeURIComponent(id)+'/progress');
export const cancelOperationEntry=(id,body,key)=>api('/production/operation-entries/'+encodeURIComponent(id)+'/actions/cancel',{method:'POST',body,idempotencyKey:key});
// Parça kartları.
export const listParts=filters=>api('/production/parts'+queryString(filters));
export const getPart=id=>api('/production/parts/'+encodeURIComponent(id));
export const updatePart=(id,body,key)=>api('/production/parts/'+encodeURIComponent(id)+'/actions/update',{method:'POST',body,idempotencyKey:key});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — HTTP çağrıları (Adım 09: iş emri listesi, acil işareti, parça kartı).
 * Komutlar Idempotency-Key ile gider; yetki kararı backend'dedir.
 */
