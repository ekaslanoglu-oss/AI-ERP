// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Geçersiz süzgeç hatası (400).
const invalid=()=>new HttpError(400,'INVALID_FILTER');
// BIGINT kimlik metni: 1–18 hane (BIGINT sınırını aşamaz).
const ID=/^[1-9][0-9]{0,17}$/;
// 'şema.tablo' biçimi (DB CHECK ile aynı).
const ENTITY=/^[a-z][a-z0-9_]*[.][a-z][a-z0-9_]*$/;
// Eylem adı biçimi (DB CHECK ile aynı).
const ACTION=/^[a-z][a-z0-9_-]*([.][a-z0-9_-]+)+$/;
// Yalnız izinli anahtarlar ve tekil değerler kabul edilir (dizi/nesne veya bilinmeyen parametre 400).
function only(query,keys) {
 // Bilinmeyen parametre reddedilir.
 for(const key of Object.keys(query)) if(!keys.includes(key)) throw invalid();
 // Aynı parametre birden çok kez veya nesne olarak gelirse reddedilir.
 for(const key of keys) if(query[key]!==undefined && typeof query[key]!=='string') throw invalid();
// only sonu.
}
// İsteğe bağlı metin süzgeci: boşsa null, doluysa uzunluk ve biçim denetlenir.
function text(value,max,pattern) {
 // Verilmemişse süzgeç yok.
 if(value===undefined) return null;
 // Boş, çok uzun veya biçime uymayan değer reddedilir.
 if(!value.length || value.length>max || (pattern && !pattern.test(value))) throw invalid();
 // Değer döner.
 return value;
// text sonu.
}
// İsteğe bağlı zaman süzgeci: geçerli tarih/saat metni ISO'ya çevrilir.
function time(value) {
 // Verilmemişse süzgeç yok.
 if(value===undefined) return null;
 // 40 karakterden uzun veya tarih olarak okunamayan değer reddedilir.
 const date=new Date(text(value,40)); if(Number.isNaN(date.getTime())) throw invalid();
 // ISO metni döner.
 return date.toISOString();
// time sonu.
}
// Sayfa boyutu: varsayılan 50, 1–100 arası tam sayı.
function limit(value) {
 // Verilmemişse varsayılan.
 if(value===undefined) return 50;
 // 1–3 haneli tam sayı ve 1–100 aralığı.
 if(!/^[0-9]{1,3}$/.test(value) || Number(value)<1 || Number(value)>100) throw invalid();
 // Sayı döner.
 return Number(value);
// limit sonu.
}
// Ortak süzgeçler: zaman aralığı, sayfa boyutu ve önceki sayfanın son kimliği.
function common(query) {
 // Başlangıç ve bitiş zamanı.
 const from=time(query.from), to=time(query.to);
 // Başlangıç bitişten sonra olamaz.
 if(from && to && from>to) throw invalid();
 // Ortak süzgeç nesnesi.
 return {from,to,limit:limit(query.limit),beforeId:text(query.before_id,18,ID)};
// common sonu.
}
// GET /audit-logs sorgu parametreleri.
export function auditLogFilter(query={}) {
 // İzinli parametreler.
 only(query,['entity_type','entity_id','actor_id','action','from','to','limit','before_id']);
 // Doğrulanmış süzgeçler.
 return {...common(query),entityType:text(query.entity_type,100,ENTITY),entityId:text(query.entity_id,100),
  // Aktör ve eylem.
  actorId:text(query.actor_id,18,ID),action:text(query.action,100,ACTION)};
// auditLogFilter sonu.
}
// GET /access-logs sorgu parametreleri.
export function accessLogFilter(query={}) {
 // İzinli parametreler.
 only(query,['resource_type','resource_id','user_id','from','to','limit','before_id']);
 // Doğrulanmış süzgeçler.
 return {...common(query),resourceType:text(query.resource_type,100,ENTITY),resourceId:text(query.resource_id,100),
  // Okuyan kullanıcı.
  userId:text(query.user_id,18,ID)};
// accessLogFilter sonu.
}
// Yol parametresindeki kayıt kimliği; geçersiz biçim kayıt yok sayılır (404).
export function recordId(value) {
 // Biçim uymazsa 404 (var olmayan kayıtla aynı yanıt).
 if(typeof value!=='string' || !ID.test(value)) throw new HttpError(404,'NOT_FOUND');
 // Kimlik metni döner.
 return value;
// recordId sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: audit modülü / girdi şeması (sorgu parametresi doğrulama).
 * Mimari kural: "parametreli SQL, sıralama allowlist". Yalnız bilinen süzgeç parametreleri kabul edilir; bilinmeyen
 * parametre, dizi/nesne değer, hatalı tarih, sınır dışı sayfa boyutu 400 INVALID_FILTER döner. Sıralama istemciden
 * alınmaz; her zaman en yeni kayıt önce (id azalan). Sayfa boyutu en çok 100'dür; sonraki sayfa before_id ile istenir.
 * Kimlik biçimi BIGINT sınırını aşamayacak şekilde 18 hane ile sınırlıdır (DB'de tip dönüşüm hatası oluşmaz).
 */
