// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Etkin transaction zorunluluğu.
import { requireTransaction } from '../transaction.js';
// Maskelenen alanın yerine yazılan sabit değer.
export const MASK='[MASKED]';
// Anahtar adında bu parçalardan biri geçen alanın değeri kayda yazılmaz.
const SENSITIVE=new Set(['password','passwd','secret','token','hash','salt','pin','otp','mfa','cookie','authorization','credential','credentials','apikey']);
// before/after için en fazla 64 KB JSON (DB CHECK kısıtıyla aynı sınır).
const MAX_JSON_BYTES=64*1024;
// İç içe nesne derinliği sınırı (döngüsel/aşırı büyük veriye karşı).
const MAX_DEPTH=8;
// Eylem adı: 'modül.kaynak.olay' biçimi (DB CHECK ile aynı).
const ACTION=/^[a-z][a-z0-9_-]*([.][a-z0-9_-]+)+$/;
// Varlık/kaynak tipi: 'şema.tablo' biçimi (DB CHECK ile aynı).
const ENTITY=/^[a-z][a-z0-9_]*[.][a-z][a-z0-9_]*$/;
// Anahtar adı hassas mı? camelCase ve snake_case parçalara bölünerek bakılır ('shipping' içindeki 'pin' yakalanmaz).
export function isSensitiveKey(key) {
 // camelCase sınırlarına '_' eklenir, küçük harfe çevrilir, harf/rakam dışı karakterlerden bölünür.
 const parts=String(key).replace(/([a-z0-9])([A-Z])/g,'$1_$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
 // Parçalardan biri hassassa veya ad birleşik hâlde 'password'/'apikey' içeriyorsa maskelenir.
 return parts.some(part=>SENSITIVE.has(part)) || /password|apikey/.test(parts.join(''));
// isSensitiveKey sonu.
}
// Değeri JSON'a uygun hâle getirir ve hassas anahtarları maskeler; desteklenmeyen tipte hata fırlatır.
export function maskSensitive(value,depth=0) {
 // Derinlik sınırı aşılırsa kayıt reddedilir.
 if(depth>MAX_DEPTH) throw new TypeError('Audit verisi çok derin.');
 // Boş değer null olarak saklanır.
 if(value===null || value===undefined) return null;
 // BIGINT değerler hassasiyet kaybı olmadan metne çevrilir.
 if(typeof value==='bigint') return value.toString();
 // Tarihler ISO metnine çevrilir.
 if(value instanceof Date) return value.toISOString();
 // Diziler eleman eleman işlenir.
 if(Array.isArray(value)) return value.map(item=>maskSensitive(item,depth+1));
 // Nesneler: yalnız düz nesne kabul edilir (model nesnesi gizli alan taşıyabilir).
 if(typeof value==='object') {
  // Prototipi düz nesne olmayan değer reddedilir.
  const prototype=Object.getPrototypeOf(value);
  // Model örneği, Map, Buffer vb. kabul edilmez; çağıran açıkça düz nesne vermeli.
  if(prototype!==Object.prototype && prototype!==null) throw new TypeError('Audit verisi düz nesne olmalı.');
  // Hassas anahtarların değeri maskelenir, diğerleri özyinelemeli işlenir.
  return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,isSensitiveKey(key)?MASK:maskSensitive(item,depth+1)]));
 // Nesne dalı sonu.
 }
 // Sonlu sayı olmayan değer (NaN, Infinity) JSON'da temsil edilemez.
 if(typeof value==='number' && !Number.isFinite(value)) throw new TypeError('Audit verisi sonlu sayı olmalı.');
 // Metin, sayı ve mantıksal değerler aynen kalır.
 if(['string','number','boolean'].includes(typeof value)) return value;
 // Fonksiyon, symbol vb. reddedilir.
 throw new TypeError('Audit verisi JSON olmalı.');
// maskSensitive sonu.
}
// Maskelenmiş değeri JSON metnine çevirir; boyut sınırını aşarsa reddeder.
function jsonText(value) {
 // Boş değer SQL NULL olur.
 const masked=maskSensitive(value); if(masked===null) return null;
 // JSON metni üretilir.
 const text=JSON.stringify(masked);
 // 64 KB üstü kayıt reddedilir (iş transaction'ı da geri alınır).
 if(Buffer.byteLength(text)>MAX_JSON_BYTES) throw new RangeError('Audit verisi 64 KB sınırını aşıyor.');
 // Metin döner.
 return text;
// jsonText sonu.
}
// Metin alanı doğrulayıcı: boş olmayan, sınırlı uzunlukta, istenirse biçime uyan metin.
function textValue(value,name,max,pattern) {
 // Sayı/BIGINT kimlikler metne çevrilir.
 const text=typeof value==='number'||typeof value==='bigint'?String(value):value;
 // Biçim veya uzunluk uymazsa programlama hatası olarak reddedilir.
 if(typeof text!=='string' || !text.length || text.length>max || (pattern && !pattern.test(text))) throw new TypeError('Audit alanı geçersiz: '+name);
 // Doğrulanmış metin döner.
 return text;
// textValue sonu.
}
// İsteğe bağlı kimlik (kullanıcı ID) doğrulayıcı: null veya pozitif tam sayı metni.
function optionalId(value,name) {
 // Boşsa null.
 if(value===null || value===undefined) return null;
 // Yalnız pozitif tam sayı kabul edilir.
 return textValue(value,name,19,/^[1-9][0-9]*$/);
// optionalId sonu.
}
// Çağıranın transaction'ında core.audit_logs'a tek satır ekler ve yeni kaydın ID'sini döndürür.
export async function appendAudit(transaction,{action,entityType,entityId,before=null,after=null,requestId,reason=null,actorId=null,actorKind}) {
 // Audit, iş verisiyle aynı transaction'da yazılmak zorundadır.
 requireTransaction(transaction);
 // Aktör ID'si doğrulanır; tür verilmemişse ID'ye göre 'user' veya 'system' seçilir.
 const actor=optionalId(actorId,'actorId'); const kind=actorKind ?? (actor ? 'user' : 'system');
 // Kullanıcı işlemi aktörsüz olamaz; bilinmeyen tür reddedilir.
 if(!['user','system'].includes(kind) || (kind==='user' && !actor)) throw new TypeError('Audit alanı geçersiz: actorKind');
 // Önceki ve sonraki durum maskelenip JSON'a çevrilir.
 const beforeText=jsonText(before), afterText=jsonText(after);
 // En az biri dolu olmalı (boş değişiklik kaydı anlamsız).
 if(beforeText===null && afterText===null) throw new TypeError('Audit kaydı before veya after içermeli.');
 // Açıklama verilmişse en çok 1000 karakter metin.
 if(reason!==null && (typeof reason!=='string' || reason.length>1000)) throw new TypeError('Audit alanı geçersiz: reason');
 // Parametreli ekleme; created_by aktörle aynıdır. Satırlar: (1) sütunlar, (2) değerler, (3) yeni ID.
 const [row]=await transaction.sequelize.query(`INSERT INTO core.audit_logs(created_by,action,entity_type,entity_id,before,after,request_id,reason,actor_id,actor_kind)
  VALUES(:actor,:action,:entityType,:entityId,CAST(:before AS jsonb),CAST(:after AS jsonb),:requestId,:reason,:actor,:kind)
  RETURNING id::text AS id`,{transaction,type:QueryTypes.SELECT,replacements:{actor,kind,reason,before:beforeText,after:afterText,
  // Biçim kontrollü alanlar.
  action:textValue(action,'action',100,ACTION),entityType:textValue(entityType,'entityType',100,ENTITY),
  // Kayıt kimliği ve istek kimliği.
  entityId:textValue(entityId,'entityId',100),requestId:textValue(requestId,'requestId',100)}});
 // Yeni audit kaydının ID'si (string).
 return row.id;
// appendAudit sonu.
}
// Çağıranın transaction'ında core.access_logs'a hassas okuma kaydı ekler ve ID'sini döndürür.
export async function appendAccess(transaction,{resourceType,resourceId,purpose=null,userId}) {
 // Okuma izi de çağıranın transaction'ında yazılır.
 requireTransaction(transaction);
 // Okuyan kullanıcı zorunludur.
 const user=optionalId(userId,'userId'); if(!user) throw new TypeError('Audit alanı geçersiz: userId');
 // Amaç verilmişse en çok 500 karakter metin.
 if(purpose!==null && (typeof purpose!=='string' || purpose.length>500)) throw new TypeError('Audit alanı geçersiz: purpose');
 // Parametreli ekleme. Satırlar: (1) sütunlar, (2) değerler, (3) yeni ID.
 const [row]=await transaction.sequelize.query(`INSERT INTO core.access_logs(created_by,resource_type,resource_id,purpose,user_id)
  VALUES(:user,:resourceType,:resourceId,:purpose,:user)
  RETURNING id::text AS id`,{transaction,type:QueryTypes.SELECT,replacements:{user,purpose,
  // Kaynak tipi ve kimliği.
  resourceType:textValue(resourceType,'resourceType',100,ENTITY),resourceId:textValue(resourceId,'resourceId',100)}});
 // Yeni kaydın ID'si (string).
 return row.id;
// appendAccess sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / denetim izi yazıcısı. Bütün modüller veri değiştirirken bunu kullanır.
 * Mimari kural: "iş olayı ve audit aynı transaction" — appendAudit transaction'sız çağrılamaz. İş geri alınırsa audit de
 * geri alınır; iş commit olursa audit kesin yazılır. Ayrı bağlantı veya ikinci havuz açılmaz (transaction.sequelize).
 * Gizlilik: before/after içindeki parola, belirteç, özet, PIN, OTP, gizli anahtar gibi alanlar '[MASKED]' olarak yazılır.
 * Yalnız düz nesne kabul edilir; model örneği verilirse reddedilir (gizli alan sızmasın diye çağıran açık alan seçer).
 * Geçersiz alan veya 64 KB üstü veri hata fırlatır; bu iş transaction'ını da durdurur (fail-closed, sessiz atlama yok).
 * Tablo DB tarafında salt-eklemedir: UPDATE/DELETE/TRUNCATE trigger ile reddedilir (migration 20261030000100).
 * appendAccess, hassas veri ve dosya okumalarını core.access_logs'a yazar (files modülü uygulanınca kullanılacak).
 */
