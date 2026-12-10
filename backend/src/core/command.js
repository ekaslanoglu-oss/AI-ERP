// İstemciye gösterilebilir ortak hata sınıfı.
import { HttpError } from './http-error.js';
// Tekrar istek koruması.
import { executeIdempotent,idempotencyKey,requestHash } from './idempotency/execute.js';
// Tekillik ihlali kısıt adı.
import { uniqueViolation } from './validation.js';
// Veri değiştiren komutu çalıştırır: Idempotency-Key + tek transaction (iş + audit + idempotency). work(transaction) → {status, body}.
// conflicts: { kısıt_adı: 'HATA_KODU' } — eşzamanlı yarışta DB tekillik ihlali alan bazlı 409'a çevrilir.
export async function runCommand(transaction,context,{name,parts,conflicts={}},work) {
 // Anahtar doğrulanır (yoksa 400).
 const key=idempotencyKey(context.idempotencyKey);
 // Hata eşlemesi transaction dışında.
 try {
  // Kayıt → iş → yanıt; hata olursa hepsi geri alınır.
  return await transaction(inner=>executeIdempotent(inner,{scope:`user:${context.actor.id}:${name}`,key,
   // İstek özeti: komut + parçalar.
   requestHash:requestHash({command:name,...parts}),actorId:context.actor.id},work));
 // Tekillik ihlali alan bazlı 409; diğerleri olduğu gibi.
 } catch(error) {
  // Kısıt adı.
  const constraint=uniqueViolation(error);
  // Bilinen kısıt → özel kod; bilinmeyen → genel kod. Ayrıntı sızmaz.
  if(constraint!==null) throw new HttpError(409,conflicts[constraint]??'DUPLICATE_VALUE');
  // Diğer hatalar.
  throw error;
 // Hata eşlemesi sonu.
 }
// runCommand sonu.
}
// Kayıt yoksa 404.
export const found=row=>{if(!row) throw new HttpError(404,'NOT_FOUND');return row;};
// İstemcinin gördüğü sürüm güncel değilse 409.
export const sameVersion=(row,version)=>{if(row.version!==version) throw new HttpError(409,'VERSION_CONFLICT');};
// İyimser kilitli UPDATE satır döndürmediyse 409.
export const updated=row=>{if(!row) throw new HttpError(409,'VERSION_CONFLICT');return row;};

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / komut çatısı. Adım 07'den itibaren modül servisleri veri değiştiren POST komutlarını bununla
 * çalıştırır (users modülü aynı akışı kendi içinde uygular). Akış: anahtar doğrulama → tek transaction'da idempotency kaydı
 * → iş (kilitli okuma, sürüm kontrolü, yazma, audit) → yanıtın saklanması. Eşzamanlı iki istekte DB tekillik kısıtı
 * kazananı belirler; kaybeden alan bazlı 409 alır (ör. TAX_ID_TAKEN), ham SQL hatası istemciye gitmez.
 */
