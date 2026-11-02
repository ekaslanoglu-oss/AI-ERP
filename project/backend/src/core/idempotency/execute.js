// İstek içeriğinin SHA-256 özeti için.
import { createHash } from 'node:crypto';
// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Etkin transaction zorunluluğu.
import { requireTransaction } from '../transaction.js';
// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from '../http-error.js';
// İstemcinin gönderdiği başlık adı.
export const IDEMPOTENCY_HEADER='Idempotency-Key';
// Anahtar biçimi: 16–128 karakter harf, rakam, '-' veya '_' (UUID uyar). DB CHECK ile aynı.
const KEY=/^[A-Za-z0-9_-]{16,128}$/;
// Kayıt bu süre boyunca geçerli; sonra aynı anahtar yeni istek sayılır.
const TTL_HOURS=24;
// Saklanan yanıt en çok 64 KB (DB CHECK ile aynı).
const MAX_RESPONSE_BYTES=64*1024;
// Başlıktaki anahtarı doğrular; yoksa veya biçimi yanlışsa 400.
export function idempotencyKey(value) {
 // Başlık hiç gönderilmemiş veya boş.
 if(value===undefined || value===null || value==='') throw new HttpError(400,'IDEMPOTENCY_KEY_REQUIRED');
 // Biçim uymazsa ayrı kod (istemci hatası, sessizce düzeltilmez).
 if(typeof value!=='string' || !KEY.test(value)) throw new HttpError(400,'IDEMPOTENCY_KEY_INVALID');
 // Doğrulanmış anahtar.
 return value;
// idempotencyKey sonu.
}
// Değeri anahtarları sıralı, kararlı bir JSON metnine çevirir (aynı içerik → aynı özet).
export function canonicalJson(value) {
 // Diziler sırası korunarak.
 if(Array.isArray(value)) return '['+value.map(item=>canonicalJson(item===undefined?null:item)).join(',')+']';
 // Düz nesneler: undefined alanlar atlanır, anahtarlar sıralanır.
 if(value && typeof value==='object') return '{'+Object.keys(value).filter(key=>value[key]!==undefined).sort()
  // Her alan 'anahtar:değer' olarak.
  .map(key=>JSON.stringify(key)+':'+canonicalJson(value[key])).join(',')+'}';
 // İlkel değerler (null dahil) standart JSON.
 return JSON.stringify(value===undefined?null:value);
// canonicalJson sonu.
}
// İsteği tanımlayan parçaların (hedef kayıt, gövde) SHA-256 özeti.
export const requestHash=parts=>createHash('sha256').update(canonicalJson(parts)).digest('hex');
// Komutu tekrar korumalı çalıştırır: aynı (scope,key) ilk sonucun aynısını döndürür. work(transaction) → {status, body}.
export async function executeIdempotent(transaction,{scope,key,requestHash:hash,actorId=null},work) {
 // Kayıt iş verisiyle aynı transaction'da yazılmak zorunda.
 requireTransaction(transaction);
 // Programlama hatalarına karşı alan denetimi (istemci girdisi idempotencyKey ile ayrıca doğrulanır).
 if(typeof scope!=='string' || !scope.length || scope.length>200) throw new TypeError('Idempotency scope geçersiz.');
 // Anahtar ve özet biçimi.
 if(!KEY.test(key ?? '') || !/^[a-f0-9]{64}$/.test(hash ?? '')) throw new TypeError('Idempotency key/hash geçersiz.');
 // İş fonksiyonu zorunlu.
 if(typeof work!=='function') throw new TypeError('Idempotency work fonksiyonu gerekli.');
 // Parametreli sorgu yardımcısı (çağıranın transaction'ı).
 const query=(sql,replacements)=>transaction.sequelize.query(sql,{transaction,type:QueryTypes.SELECT,replacements});
 // Süresi dolmuş eski kayıt varsa silinir; anahtar yeniden kullanılabilir.
 await query('DELETE FROM core.idempotency_records WHERE scope=:scope AND key=:key AND expires_at<=now() RETURNING id',{scope,key});
 // Yeni kayıt denenir. Aynı anahtarla eşzamanlı başka transaction varsa PostgreSQL o bitene kadar bekletir.
 const inserted=await query(`INSERT INTO core.idempotency_records(created_by,updated_by,scope,key,request_hash,status,expires_at)
  VALUES(:actor,:actor,:scope,:key,:hash,'processing',now()+make_interval(hours=>:ttl))
  ON CONFLICT (scope,key) DO NOTHING RETURNING id::text AS id`,{actor:actorId,scope,key,hash,ttl:TTL_HOURS});
 // Kayıt eklenemediyse aynı anahtar daha önce kullanılmış (commit olmuş) demektir.
 if(!inserted.length) {
  // Önceki kayıt okunur.
  const [row]=await query('SELECT request_hash,status,response_status,response_body FROM core.idempotency_records WHERE scope=:scope AND key=:key',{scope,key});
  // Arada silinmişse (süre dolumu yarışı) istemci tekrar denemeli.
  if(!row) throw new HttpError(409,'IDEMPOTENCY_IN_PROGRESS');
  // Aynı anahtar başka içerikle: çakışma (docs/v3/api-and-security.md: 409).
  if(row.request_hash!==hash) throw new HttpError(409,'IDEMPOTENCY_KEY_REUSED');
  // Tamamlanmamış kayıt dışarıdan görünmez; görünürse güvenli tarafta kalınır.
  if(row.status!=='completed') throw new HttpError(409,'IDEMPOTENCY_IN_PROGRESS');
  // İlk yanıtın aynısı döner; iş tekrar yapılmaz.
  return {replayed:true,status:row.response_status,body:row.response_body};
 // Tekrar dalı sonu.
 }
 // İş aynı transaction'da yapılır; hata fırlatırsa kayıt da geri alınır (başarısız komut saklanmaz, tekrar denenebilir).
 const result=await work(transaction);
 // Yalnız başarılı (2xx) ve düz nesne gövdeli sonuç saklanabilir.
 if(!result || !Number.isInteger(result.status) || result.status<200 || result.status>299 || !result.body || typeof result.body!=='object' || Array.isArray(result.body))
  // Programlama hatası: işi de geri alır.
  throw new TypeError('Idempotent komut {status: 2xx, body: nesne} döndürmeli.');
 // Yanıt JSON metni.
 const body=JSON.stringify(result.body);
 // Boyut sınırı aşılırsa iş de geri alınır (fail-closed).
 if(Buffer.byteLength(body)>MAX_RESPONSE_BYTES) throw new RangeError('Idempotent yanıt 64 KB sınırını aşıyor.');
 // Kayıt tamamlandı olarak yanıtla güncellenir.
 await query(`UPDATE core.idempotency_records SET status='completed',response_status=:status,response_body=CAST(:body AS jsonb),
  updated_at=now(),version=version+1 WHERE id=CAST(:id AS bigint) RETURNING id`,{status:result.status,body,id:inserted[0].id});
 // İlk çalıştırmanın sonucu.
 return {replayed:false,status:result.status,body:result.body};
// executeIdempotent sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / tekrar istek koruması (Idempotency-Key). Bütün modüllerin kritik POST komutları kullanır.
 * Kural (docs/v3/api-and-security.md): anahtar kullanıcı + komut bağlamında (scope) tekildir ve istek özetiyle eşlenir.
 * Aynı anahtar + aynı içerik → ilk yanıtın aynısı (iş tekrar yapılmaz). Aynı anahtar + farklı içerik → 409 IDEMPOTENCY_KEY_REUSED.
 * Eşzamanlılık: kayıt iş transaction'ının başında eklenir. Aynı anahtarlı ikinci istek UNIQUE (scope,key) üzerinde birincinin
 * bitmesini bekler; birinci commit olursa saklanan yanıtı alır, geri alınırsa kendisi işlenir. Böylece iş en fazla bir kez yapılır.
 * Başarısız komut politikası: iş hata fırlatırsa transaction geri alınır ve kayıt kalmaz; istemci aynı anahtarla tekrar
 * deneyebilir. Yalnız 2xx yanıtlar saklanır. Kayıt 24 saat geçerlidir; süresi dolan kayıt aynı anahtar gelince silinir.
 * Saklanan gövde istemciye zaten dönen veridir (presenter'dan geçmiş); parola/belirteç içermez.
 */
