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
export const updateRequirement=(id,body,key)=>api('/sales/customer-requirements/'+encodeURIComponent(id)+'/actions/update',{method:'POST',body,idempotencyKey:key});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — HTTP çağrıları (müşteri ve müşteri şartları). Komutlar Idempotency-Key ile gider.
 * Yetki kararı burada verilmez; backend her çağrıda oturum ve izin denetler.
 */
