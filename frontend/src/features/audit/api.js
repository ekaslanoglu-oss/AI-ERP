// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Tarih alanındaki 'YYYY-AA-GG' değerini kullanıcının yerel gün başlangıcı/sonu olarak ISO metnine çevirir.
function dayBoundary(value,end) {
 // Boşsa süzgeç gönderilmez.
 if(!value) return undefined;
 // Gün başı 00:00:00.000, gün sonu 23:59:59.999 (yerel saat) → UTC ISO.
 return new Date(value+(end?'T23:59:59.999':'T00:00:00')).toISOString();
// dayBoundary sonu.
}
// Liste sorgu metni üretir; boş alanlar gönderilmez.
function queryString(filters,beforeId) {
 // Tarih alanları gün sınırına çevrilir, diğerleri kırpılır.
 const values={...filters,from:dayBoundary(filters.from,false),to:dayBoundary(filters.to,true),before_id:beforeId};
 // Yalnız dolu değerler parametre olur.
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 // Parametre varsa '?' ile döner (URLSearchParams.size eski tarayıcılarda yok; metne bakılır).
 const text=params.toString(); return text?'?'+text:'';
// queryString sonu.
}
// Denetim kayıtları sayfası: {items, next_before_id}.
export const listAuditLogs=(filters,beforeId)=>api('/audit/audit-logs'+queryString(filters,beforeId));
// Hassas okuma kayıtları sayfası: {items, next_before_id}.
export const listAccessLogs=(filters,beforeId)=>api('/audit/access-logs'+queryString(filters,beforeId));

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / audit özelliği — HTTP çağrıları.
 * Denetim ve okuma izi listelerini backend'den sayfa sayfa ister (before_id ile anahtar tabanlı sayfalama).
 * Tarih süzgeçleri kullanıcının yerel gününe göre UTC'ye çevrilir. Yetki kararı burada verilmez; backend her çağrıda
 * oturum ve izin denetler (401/403 hataları lib/api.js tarafından Türkçe mesaja çevrilir).
 */
