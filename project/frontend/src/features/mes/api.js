// Ortak istek.
import { api } from '../../lib/api.js';
// Boş süzgeçler gönderilmez.
function queryString(values) {
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 const text=params.toString(); return text?'?'+text:'';
}
// Tezgâh duruşları (K-126): liste + özet, seçenekler, ayrıntı, geçmişe kayıt, düzeltme.
export const listDowntime=filters=>api('/mes/downtime'+queryString(filters));
export const downtimeOptions=()=>api('/mes/downtime/options');
export const getDowntime=id=>api('/mes/downtime/'+encodeURIComponent(id));
export const recordDowntime=(body,key)=>api('/mes/downtime/actions/record',{method:'POST',body,idempotencyKey:key});
export const correctDowntime=(id,body,key)=>api('/mes/downtime/'+encodeURIComponent(id)+'/actions/correct',{method:'POST',body,idempotencyKey:key});
// OEE raporu (K-127): {period, totals, groups, machines, daily}; anlık hesap.
export const oeeReport=filters=>api('/mes/oee'+queryString(filters));

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / mes özelliği — HTTP çağrıları. Yetki backend'de denetlenir (mes.downtime.read / mes.downtime.correct).
 * Tabletten duruş başlatma / bitirme production özelliğindedir (/production/shop-floor/machines/...).
 */
