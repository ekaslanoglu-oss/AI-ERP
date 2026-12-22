import { collectPages } from '../../lib/collect-pages.js';
// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş alanlar gönderilmez.
const queryString=values=>{
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 return params.size?'?'+params:'';
};
// Dış proses gönderimleri, dönüş ve GKK (K-076, K-077).
export const listDispatches=filters=>collectPages(offset=>api('/external/dispatches'+queryString({...filters,offset})));
export const readyDispatches=()=>collectPages(offset=>api('/external/dispatches/ready?offset='+offset),row=>row.operation.id);
export const getDispatch=id=>api('/external/dispatches/'+encodeURIComponent(id));
export const createDispatch=(body,key)=>api('/external/dispatches',{method:'POST',body,idempotencyKey:key});
export const dispatchAction=(id,action,body,key)=>api('/external/dispatches/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
export const listReceipts=filters=>collectPages(offset=>api('/external/receipts'+queryString({...filters,offset})));
export const decideReceipt=(id,body,key)=>api('/external/receipts/'+encodeURIComponent(id)+'/actions/decide-quality',{method:'POST',body,idempotencyKey:key});
// Dış proses siparişleri: SAS siparişlerinin fason / dış proses / hazır parça kalemleri, fiyatsız.
export const listExternalOrders=filters=>collectPages(offset=>api('/external/orders'+queryString({...filters,limit:100,offset})));
// Tedarikçiye giden e-posta (K-114): geçmiş, önizleme, gönderim, belirsiz sonucu sonuçlandırma.
export const listSupplierEmails=(type,id)=>api('/external/emails'+queryString({document_type:type,document_id:id}));
export const previewSupplierEmail=(type,id,recipient)=>api('/external/emails/preview'+queryString({document_type:type,document_id:id,recipient}));
export const sendSupplierEmail=(body,key)=>api('/external/emails',{method:'POST',body,idempotencyKey:key});
export const resolveSupplierEmail=(id,body,key)=>api('/external/emails/'+encodeURIComponent(id)+'/actions/resolve',{method:'POST',body,idempotencyKey:key});
// Gönderimde seçilebilir tedarikçiler (etkin + geçerli onaylı).
export const usableSuppliers=()=>collectPages(offset=>api('/purchasing/suppliers?usable=true&limit=100&offset='+offset));
// Form çıktısı için firma bilgileri.
export const companyProfile=()=>api('/settings/company-profile');

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / external özelliği — HTTP çağrıları. Yetki ve doğrulama backend'dedir; komutlar Idempotency-Key ile gider.
 */
