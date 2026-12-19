import { collectPages } from '../../lib/collect-pages.js';
// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş alanlar gönderilmez.
function queryString(values) {
 // Yalnız dolu değerler.
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 // '?' ile.
 const text=params.toString(); return text?'?'+text:'';
// queryString sonu.
}
// Müşteri sayfası: {items, total, limit, offset}.
export const listCustomers=filters=>api('/sales/customers'+queryString(filters));
// Müşteri ayrıntısı (taraf, adres, yetkili, şartlar): {item}.
export const getCustomer=id=>api('/sales/customers/'+encodeURIComponent(id));
// Kod ön izlemesi: {prefix, code}.
export const previewCustomerCode=({prefix,legalName})=>api('/sales/customers/code-preview'+queryString({prefix,legal_name:legalName}));
// Müşteri oluşturma ve güncelleme komutları.
export const createCustomer=(body,key)=>api('/sales/customers',{method:'POST',body,idempotencyKey:key});
export const updateCustomer=(id,body,key)=>api('/sales/customers/'+encodeURIComponent(id)+'/actions/update',{method:'POST',body,idempotencyKey:key});
// Şart komutları.
export const createRequirement=(body,key)=>api('/sales/customer-requirements',{method:'POST',body,idempotencyKey:key});
// Teklif (Adım 08).
export const listQuotes=filters=>api('/sales/quotes'+queryString(filters));
export const getQuote=id=>api('/sales/quotes/'+encodeURIComponent(id));
export const listQuoteRevisions=id=>api('/sales/quotes/'+encodeURIComponent(id)+'/revisions');
export const getQuoteRevision=(id,revision)=>api('/sales/quotes/'+encodeURIComponent(id)+'/revisions/'+encodeURIComponent(revision));
export const getQuoteDocument=id=>api('/sales/quotes/'+encodeURIComponent(id)+'/document');
// Fiyat oluşturmada malzeme listesi (yoğunluk, kg fiyatı TL; K-098). sales.quotes.costing ister.
export const listMaterialPrices=()=>api('/sales/quotes/material-prices');
export const createQuote=(body,key)=>api('/sales/quotes',{method:'POST',body,idempotencyKey:key});
// Durum ve düzenleme eylemleri: update, send, revise, accept, reject, cancel.
export const quoteAction=(id,action,body,key)=>api('/sales/quotes/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
// Teklif kopyalama ve siparişe dönüştürme (Adım 09).
export const copyQuote=(id,key)=>api('/sales/quotes/'+encodeURIComponent(id)+'/actions/copy',{method:'POST',body:{},idempotencyKey:key});
export const convertQuote=(id,body,key)=>api('/sales/quotes/'+encodeURIComponent(id)+'/actions/convert-to-order',{method:'POST',body,idempotencyKey:key});
// Sipariş (Adım 09).
export const listOrders=filters=>api('/sales/orders'+queryString(filters));
export const getOrder=id=>api('/sales/orders/'+encodeURIComponent(id));
// Sipariş formu çıktısı (müşteriye sipariş onayı).
export const getOrderDocument=id=>api('/sales/orders/'+encodeURIComponent(id)+'/document');
export const listOrderProcessTypes=()=>api('/sales/orders/process-types');
// Sipariş eylemleri: update, confirm, cancel.
export const orderAction=(id,action,body,key)=>api('/sales/orders/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
// Onaylı sipariş kalemi eylemleri: update (kafile/malzeme/dış proses), change-due, cancel.
export const orderLineAction=(id,lineId,action,body,key)=>api('/sales/orders/'+encodeURIComponent(id)+'/lines/'+encodeURIComponent(lineId)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
// Sevkiyat (Adım 12): liste {items,has_more}, sevke hazır iş emirleri {items}, ayrıntı {item} (kalite onayından sonra certificate ile).
export const listShipments=filters=>api('/sales/shipments'+queryString(filters));
export const readyShipments=()=>collectPages(offset=>api('/sales/shipments/ready?offset='+offset));
export const getShipment=id=>api('/sales/shipments/'+encodeURIComponent(id));
export const createShipment=(body,key)=>api('/sales/shipments',{method:'POST',body,idempotencyKey:key});
// Sevkiyat eylemleri: approve (kalite onayı), inspect (denetim), ship, cancel.
// Müşteri iadesi (K-115).
export const listReturns=filters=>api('/sales/returns'+queryString(filters));
export const getReturn=id=>api('/sales/returns/'+encodeURIComponent(id));
export const returnableShipments=q=>api('/sales/returns/shipments'+queryString({q}));
export const createReturn=(body,key)=>api('/sales/returns',{method:'POST',body,idempotencyKey:key});
export const returnAction=(id,action,body,key)=>api('/sales/returns/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
export const shipmentAction=(id,action,body,key)=>api('/sales/shipments/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
export const updateRequirement=(id,body,key)=>api('/sales/customer-requirements/'+encodeURIComponent(id)+'/actions/update',{method:'POST',body,idempotencyKey:key});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — HTTP çağrıları (müşteri ve müşteri şartları). Komutlar Idempotency-Key ile gider.
 * Yetki kararı burada verilmez; backend her çağrıda oturum ve izin denetler.
 */

// Gerçek teklif e-postası (yalnız dondurulmuş güncel sürüm). Alıcı/ek istemciden gönderilmez.
export const getQuoteEmailPreview=(id,revision,language)=>api('/sales/quotes/'+encodeURIComponent(id)+'/email/preview'+queryString({revision,language}));
export const listQuoteEmailDeliveries=id=>api('/sales/quotes/'+encodeURIComponent(id)+'/email/history');
export const getQuoteEmailAttachment=(id,deliveryId)=>api('/sales/quotes/'+encodeURIComponent(id)+'/email/history/'+encodeURIComponent(deliveryId)+'/document');
export const sendQuoteEmail=(id,body,key)=>api('/sales/quotes/'+encodeURIComponent(id)+'/actions/email',{method:'POST',body,idempotencyKey:key});
export const resolveQuoteEmail=(id,deliveryId,body,key)=>api('/sales/quotes/'+encodeURIComponent(id)+'/email/history/'+encodeURIComponent(deliveryId)+'/actions/resolve',{method:'POST',body,idempotencyKey:key});
