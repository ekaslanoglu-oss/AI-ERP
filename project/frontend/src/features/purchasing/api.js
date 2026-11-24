// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş alanlar gönderilmez.
const queryString=values=>{
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 return params.size?'?'+params:'';
};
// Tedarikçiler (K-038, K-075).
export const listSuppliers=filters=>api('/purchasing/suppliers'+queryString(filters));
export const supplierCodePreview=legalName=>api('/purchasing/suppliers/code-preview'+queryString({legal_name:legalName}));
export const getSupplier=id=>api('/purchasing/suppliers/'+encodeURIComponent(id));
export const createSupplier=(body,key)=>api('/purchasing/suppliers',{method:'POST',body,idempotencyKey:key});
// Satın alma talepleri (K-087).
export const listPurchaseRequests=filters=>api('/purchasing/requests'+queryString(filters));
export const purchaseRequestAction=(id,action,body,key)=>api('/purchasing/requests/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
export const supplierAction=(id,action,body,key)=>api('/purchasing/suppliers/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — HTTP çağrıları. Yetki ve doğrulama backend'dedir; komutlar Idempotency-Key ile gider.
 */
