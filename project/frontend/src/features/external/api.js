// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş alanlar gönderilmez.
const queryString=values=>{
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 return params.size?'?'+params:'';
};
// Dış proses gönderimleri, dönüş ve GKK (K-076, K-077).
export const listDispatches=filters=>api('/external/dispatches'+queryString(filters));
export const readyDispatches=()=>api('/external/dispatches/ready');
export const getDispatch=id=>api('/external/dispatches/'+encodeURIComponent(id));
export const createDispatch=(body,key)=>api('/external/dispatches',{method:'POST',body,idempotencyKey:key});
export const dispatchAction=(id,action,body,key)=>api('/external/dispatches/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
export const listReceipts=filters=>api('/external/receipts'+queryString(filters));
export const decideReceipt=(id,body,key)=>api('/external/receipts/'+encodeURIComponent(id)+'/actions/decide-quality',{method:'POST',body,idempotencyKey:key});
// Gönderimde seçilebilir tedarikçiler (etkin + geçerli onaylı).
export const usableSuppliers=()=>api('/purchasing/suppliers?usable=true&limit=100');
// Form çıktısı için firma bilgileri.
export const companyProfile=()=>api('/settings/company-profile');

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / external özelliği — HTTP çağrıları. Yetki ve doğrulama backend'dedir; komutlar Idempotency-Key ile gider.
 */
