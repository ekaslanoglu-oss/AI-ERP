// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş alanlar gönderilmez.
const queryString=values=>{
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 return params.size?'?'+params:'';
};
// Tezgâh bakım durumu (K-106).
export const machineStatus=()=>api('/machines/status');
// Bakım planları.
export const listPlans=filters=>api('/machines/maintenance-plans'+queryString(filters));
export const getPlan=id=>api('/machines/maintenance-plans/'+encodeURIComponent(id));
export const createPlan=(body,key)=>api('/machines/maintenance-plans',{method:'POST',body,idempotencyKey:key});
export const updatePlan=(id,body,key)=>api('/machines/maintenance-plans/'+encodeURIComponent(id)+'/actions/update',{method:'POST',body,idempotencyKey:key});
// Bakım ve arıza emirleri.
export const listOrders=filters=>api('/machines/maintenance-orders'+queryString(filters));
export const getOrder=id=>api('/machines/maintenance-orders/'+encodeURIComponent(id));
export const createOrder=(body,key)=>api('/machines/maintenance-orders',{method:'POST',body,idempotencyKey:key});
export const orderAction=(id,action,body,key)=>api('/machines/maintenance-orders/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / machines özelliği — tezgâh bakımı HTTP çağrıları. Yetki ve doğrulama backend'dedir; komutlar Idempotency-Key ile gider.
 */
