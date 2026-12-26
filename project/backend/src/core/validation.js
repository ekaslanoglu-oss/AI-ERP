// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from './http-error.js';
// BIGINT kimlik metni: 1–18 hane.
const ID=/^[1-9][0-9]{0,17}$/;
// Kontrol karakterleri (satır sonu ve sekme dahil) tek satırlık alanlarda kabul edilmez.
export const CONTROL=/[\u0000-\u001f\u007f]/;
// Çok satırlı alanlarda yalnız satır sonu serbest.
export const CONTROL_MULTILINE=/[\u0000-\u0009\u000b-\u001f\u007f]/;
// 400 hata kısayolu.
export const bad=code=>new HttpError(400,code);
// Gövde düz nesne olmalı ve yalnız izinli alanları içermeli (kitlesel atama koruması).
export function plainBody(body,keys) {
 // Dizi, null veya ilkel değer reddedilir.
 if(!body || typeof body!=='object' || Array.isArray(body)) throw bad('INVALID_INPUT');
 // Bilinmeyen alan reddedilir.
 if(Object.keys(body).some(key=>!keys.includes(key))) throw bad('UNKNOWN_FIELD');
 // Gövde.
 return body;
// plainBody sonu.
}
// İyimser kilit sürümü.
export function versionValue(value,code='INVALID_VERSION') {
 // 0..int4 tam sayı.
 if(!Number.isInteger(value) || value<0 || value>2147483647) throw bad(code);
 // Sürüm.
 return value;
// versionValue sonu.
}
// Kırpılmış zorunlu metin: 1..max karakter, kontrol karakteri yok.
export function requiredText(value,max,code,{multiline=false}={}) {
 // Metin değilse hata.
 if(typeof value!=='string') throw bad(code);
 // Kırpılır.
 const text=value.trim();
 // Boş, uzun veya kontrol karakterli metin reddedilir.
 if(!text.length || [...text].length>max || (multiline?CONTROL_MULTILINE:CONTROL).test(text)) throw bad(code);
 // Metin.
 return text;
// requiredText sonu.
}
// İsteğe bağlı metin: null/boş → null.
export function optionalText(value,max,code) {
 // Boş değer.
 if(value===undefined || value===null || (typeof value==='string' && !value.trim())) return null;
 // Doluysa zorunlu metin kuralı.
 return requiredText(value,max,code);
// optionalText sonu.
}
// Mantıksal alan.
export function booleanValue(value,code) {
 // Yalnız true/false.
 if(typeof value!=='boolean') throw bad(code);
 // Değer.
 return value;
// booleanValue sonu.
}
// Yol parametresindeki kayıt kimliği; geçersiz biçim kayıt yok sayılır (404).
export function recordId(value) {
 // Biçim uymazsa 404.
 if(typeof value!=='string' || !ID.test(value)) throw new HttpError(404,'NOT_FOUND');
 // Kimlik.
 return value;
// recordId sonu.
}
// Gövdedeki kimlik alanı (ör. party_id); biçim hatası 400.
export function bodyId(value,code) {
 // Metin kimlik.
 if(typeof value!=='string' || !ID.test(value)) throw bad(code);
 // Kimlik.
 return value;
// bodyId sonu.
}
// Sorgu: yalnız izinli anahtarlar ve tekil metin değerler.
export function onlyQuery(query,keys) {
 // Bilinmeyen parametre veya dizi/nesne değer reddedilir.
 for(const key of Object.keys(query)) if(!keys.includes(key) || typeof query[key]!=='string') throw bad('INVALID_FILTER');
// onlyQuery sonu.
}
// Sayfalama: limit 1–100 (varsayılan 50), offset 0–100000.
export function paging(query) {
 // Rakam biçimi ve sınırlar.
 if(query.limit!==undefined && (!/^[0-9]{1,3}$/.test(query.limit) || Number(query.limit)<1 || Number(query.limit)>100)) throw bad('INVALID_FILTER');
 if(query.offset!==undefined && (!/^[0-9]{1,6}$/.test(query.offset) || Number(query.offset)>100000)) throw bad('INVALID_FILTER');
 // Değerler.
 return {limit:query.limit===undefined?50:Number(query.limit),offset:query.offset===undefined?0:Number(query.offset)};
// paging sonu.
}
// Arama metni: 1–100 karakter; boşsa süzgeç yok.
export function searchText(value) {
 // Verilmemiş veya boş.
 if(value===undefined || !value.trim()) return null;
 // Uzun veya kontrol karakterli arama reddedilir.
 if([...value.trim()].length>100 || CONTROL.test(value)) throw bad('INVALID_FILTER');
 // Kırpılmış metin.
 return value.trim();
// searchText sonu.
}
// Etkinlik süzgeci: 'true' / 'false' / yok.
export function activeFilter(value) {
 // Verilmemiş.
 if(value===undefined) return null;
 // Yalnız iki değer.
 if(value!=='true' && value!=='false') throw bad('INVALID_FILTER');
 // Mantıksal değer.
 return value==='true';
// activeFilter sonu.
}
// LIKE özel karakterleri kaçışlanır; arama metni desen olarak yorumlanmaz.
export const likePattern=text=>'%'+text.replace(/[\\%_]/g,match=>'\\'+match)+'%';
// PostgreSQL tekillik ihlalinin kısıt adı (yoksa null).
// Kayıt başka bir tablodan kullanılıyor: PostgreSQL 23503 (foreign_key_violation) veya 23001 (restrict_violation; ON DELETE RESTRICT, yeni sürümler).
export const foreignKeyViolation=error=>['23503','23001'].includes(error?.original?.code??error?.parent?.code);
export const uniqueViolation=error=>(error?.original?.code==='23505'||error?.parent?.code==='23505')?(error.original?.constraint??error.parent?.constraint??''):null;

// Kritik ölçü işareti ve sıklığı (K-145): "kaç parçada bir" 1–1000; boş bırakılırsa null (varsayılan sistem ayarından gelir). İşaretsizde sıklık tutulmaz.
export function keyFlags(item) {
 const isKey=item.is_key===undefined?false:booleanValue(item.is_key,'INVALID_CHARACTERISTIC'), interval=item.key_interval??null;
 if(!isKey || interval===null) return {is_key:isKey,key_interval:null};
 if(!Number.isInteger(interval) || interval<1 || interval>1000) throw bad('INVALID_KEY_INTERVAL');
 return {is_key:true,key_interval:interval};
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / ortak girdi doğrulayıcıları. Modül schemas.js dosyaları bunları kullanır; servis katmanına
 * yalnız doğrulanmış veri girer. Kurallar users modülündeki ilk uygulamayla aynıdır (kitlesel atama reddi, sürüm, kimlik
 * biçimi 404, süzgeç allowlist'i, limit ≤ 100, LIKE kaçışı). users modülü de bunları kullanır.
 * uniqueViolation: PostgreSQL 23505 hatasının kısıt adını döndürür; servisler bunu alan bazlı 409 koduna çevirir.
 */
