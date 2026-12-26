// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Liste sorgu metni üretir; boş alanlar gönderilmez.
function queryString(filters,beforeId) {
 // Yalnız dolu değerler parametre olur.
 const params=new URLSearchParams(Object.entries({...filters,before_id:beforeId}).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 // Parametre varsa '?' ile döner.
 const text=params.toString(); return text?'?'+text:'';
// queryString sonu.
}
// Teslim sayfası: {items, next_before_id}.
export const listFailedDeliveries=(filters,beforeId)=>api('/settings/failed-deliveries'+queryString(filters,beforeId));
// Tek teslim ve olay payload'ı: {item}.
export const getFailedDelivery=id=>api('/settings/failed-deliveries/'+encodeURIComponent(id));
// Başarısız teslimi yeniden başlatır: {item}. Aynı içerik tekrar gönderilirse aynı anahtar kullanılır.
// Firma profili (Adım 08).
export const getCompanyProfile=()=>api('/settings/company-profile');
export const updateCompanyProfile=(body,idempotencyKey)=>api('/settings/company-profile/actions/update',{method:'POST',body,idempotencyKey});
// Sistem ayarları (K-139).
export const getSettings=()=>api('/settings/settings');
export const updateSettings=(body,idempotencyKey)=>api('/settings/settings/actions/update',{method:'POST',body,idempotencyKey});
// Dış proses türleri (Adım 09).
export const listProcessTypes=()=>api('/settings/process-types');
export const createProcessType=(body,idempotencyKey)=>api('/settings/process-types',{method:'POST',body,idempotencyKey});
export const deleteProcessType=(id,body,idempotencyKey)=>api('/settings/process-types/'+encodeURIComponent(id)+'/actions/delete',{method:'POST',body,idempotencyKey});
export const updateProcessType=(id,body,idempotencyKey)=>api('/settings/process-types/'+encodeURIComponent(id)+'/actions/update',{method:'POST',body,idempotencyKey});
// Tanım listeleri (Adım 10): liste, ekle, güncelle, sil (yalnız kullanılmamış kayıt). path ör. '/settings/machines', '/users/staff'.
export const definitionApi=path=>({list:()=>api(path),create:(body,idempotencyKey)=>api(path,{method:'POST',body,idempotencyKey}),
 update:(id,body,idempotencyKey)=>api(path+'/'+encodeURIComponent(id)+'/actions/update',{method:'POST',body,idempotencyKey}),
 remove:(id,body,idempotencyKey)=>api(path+'/'+encodeURIComponent(id)+'/actions/delete',{method:'POST',body,idempotencyKey})});
export const retryFailedDelivery=(id,body,idempotencyKey)=>api('/settings/failed-deliveries/'+encodeURIComponent(id)+'/actions/retry',{method:'POST',body,idempotencyKey});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — HTTP çağrıları (şimdilik olay teslimleri).
 * Liste anahtar tabanlı sayfalanır (before_id). Yeniden deneme komutu Idempotency-Key ile gider. Yetki kararı burada
 * verilmez; backend her çağrıda oturum ve izin denetler.
 */
