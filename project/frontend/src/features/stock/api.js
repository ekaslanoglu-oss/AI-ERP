import {allAt} from '../../lib/page-data.js';
import { collectPages } from '../../lib/collect-pages.js';
// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş alanlar gönderilmez.
const queryString=values=>{
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 return params.size?'?'+params:'';
};
const post=(path,body,key)=>api(path,{method:'POST',body,idempotencyKey:key});
// Depo (K-079…K-082).
export const listItems=filters=>api('/stock/items'+queryString(filters));
// Stok türleri (K-109): depo kendi türlerini ekler.
export const listItemKinds=()=>api('/stock/item-kinds');
export const createItemKind=(body,key)=>post('/stock/item-kinds',body,key);
export const updateItemKind=(id,body,key)=>post('/stock/item-kinds/'+encodeURIComponent(id)+'/actions/update',body,key);
export const deleteItemKind=(id,body,key)=>post('/stock/item-kinds/'+encodeURIComponent(id)+'/actions/delete',body,key);
export const itemCodePreview=kind=>api('/stock/items/code-preview'+queryString({kind}));
export const getItem=id=>api('/stock/items/'+encodeURIComponent(id));
export const createItem=(body,key)=>post('/stock/items',body,key);
export const updateItem=(id,body,key)=>post('/stock/items/'+encodeURIComponent(id)+'/actions/update',body,key);
export const listLocations=filters=>api('/stock/locations'+queryString(filters??{}));
export const getLocation=id=>api('/stock/locations/'+encodeURIComponent(id));
export const createLocation=(body,key)=>post('/stock/locations',body,key);
export const updateLocation=(id,body,key)=>post('/stock/locations/'+encodeURIComponent(id)+'/actions/update',body,key);
export const listLots=filters=>api('/stock/lots'+queryString(filters));
export const getLot=id=>api('/stock/lots/'+encodeURIComponent(id));
export const receiveLot=(body,key)=>post('/stock/lots',body,key);
export const lotAction=(id,action,body,key)=>post('/stock/lots/'+encodeURIComponent(id)+'/actions/'+action,body,key);
// Çıkış istekleri (K-085).
export const listRequests=filters=>api('/stock/requests'+queryString(filters??{}));
export const createRequest=(body,key)=>post('/stock/requests',body,key);
export const toPurchasing=(id,key)=>post('/stock/requests/'+encodeURIComponent(id)+'/actions/to-purchasing',{},key);
export const activePurchaseRequests=itemId=>allAt(api,'/purchasing/requests?status=active&limit=100&item_id='+encodeURIComponent(itemId));
export const cancelRequest=(id,body,key)=>post('/stock/requests/'+encodeURIComponent(id)+'/actions/cancel',body,key);
export const listReservations=filters=>api('/stock/reservations'+queryString(filters));
export const reserve=(body,key)=>post('/stock/reservations',body,key);
export const reservationAction=(id,action,body,key)=>post('/stock/reservations/'+encodeURIComponent(id)+'/actions/'+action,body,key);
export const returnIssue=(id,body,key)=>post('/stock/issues/'+encodeURIComponent(id)+'/actions/return',body,key);
// Ölçüm aletleri ve kalibrasyon (K-084).
export const listInstruments=filters=>api('/stock/instruments'+queryString(filters??{}));
export const getInstrument=id=>api('/stock/instruments/'+encodeURIComponent(id));
export const createInstrument=(body,key)=>post('/stock/instruments',body,key);
export const instrumentAction=(id,action,body,key)=>post('/stock/instruments/'+encodeURIComponent(id)+'/actions/'+action,body,key);
export const listMovements=filters=>api('/stock/movements'+queryString(filters));
// Hareket defteri (bütün depo olayları) ve teslim alabilecek personel (K-103).
export const listLedger=filters=>api('/stock/ledger'+queryString(filters));
export const listReceivers=()=>api('/stock/receivers');
// Yarı mamul depo (K-078, K-088): dış proses / fason dönüşünün GKK kabulü → depo girişi → üretime ver.
export const listSemiFinished=filters=>api('/stock/semi-finished'+queryString(filters??{}));
export const storeSemiFinished=(receiptId,body,key)=>post('/stock/semi-finished/receipts/'+encodeURIComponent(receiptId)+'/actions/store',body,key);
export const issueSemiFinished=(id,body,key)=>post('/stock/semi-finished/'+encodeURIComponent(id)+'/actions/issue',body,key);
// Tahsis için açık iş emirleri ve mal kabul için tedarikçiler (izin yoksa boş).
export const openWorkOrders=()=>allAt(api,'/production/work-orders?status=open&limit=100',group=>group.order.id);
export const suppliers=()=>allAt(api,'/purchasing/suppliers?limit=100');
// Seçilen malzemenin gönderilmiş satın alma siparişlerindeki bekleyen kalemleri (fiyatsız; K-099).
export const receivableOrderLines=itemId=>collectPages(offset=>api('/purchasing/orders/receivable-lines?item_id='+encodeURIComponent(itemId)+'&offset='+offset));
// Mal kabul bekleyenler: bütün malzemelerin gönderilmiş sipariş kalemleri ve sipariş verilmiş talepler (izin yoksa boş gösterilir).
export const allReceivableOrderLines=()=>collectPages(offset=>api('/purchasing/orders/receivable-lines?offset='+offset));
export const orderedPurchaseRequests=()=>allAt(api,'/purchasing/requests?status=ordered&limit=100');

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / stock özelliği — HTTP çağrıları. Yetki ve doğrulama backend'dedir; komutlar Idempotency-Key ile gider.
 */
