// Ortak scrypt özetleme (eşzamanlılık sınırlı; parola ve PIN aynı ayarı kullanır).
import { hashSecret, verifySecret } from '../../core/security/kdf.js';
// Parola kuralı: metin, 12–128 karakter (Unicode karakter sayısı), en çok 512 bayt.
export function validPassword(value) {
 // Karakter sayısı [...value] ile hesaplanır (emoji/Türkçe karakter tek sayılır).
 return typeof value==='string' && [...value].length>=12 && [...value].length<=128 && Buffer.byteLength(value)<=512;
// validPassword sonu.
}
// Parolayı saklanabilir özet metnine çevirir.
export async function hashPassword(password) {
 // Kurala uymayan parola reddedilir.
 if (!validPassword(password)) throw new Error('Parola 12–128 karakter olmalı.');
 // Biçim: scrypt$N$r$p$tuz$anahtar (ayarlar ileride değişirse eski özetler ayırt edilebilir).
 return hashSecret(password);
// hashPassword sonu.
}
// Girilen parolanın kayıtlı özetle eşleşip eşleşmediğini sabit sürede denetler; 512 bayttan uzun girdi işlenmez (DoS koruması).
export const verifyPassword=(password,stored)=>verifySecret(password,stored,512);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / parola kuralı ve özetleme.
 * Parolalar scrypt ile (N=32768, r=8, p=3) her parolaya özel rastgele tuzla özetlenir; düz parola hiçbir yerde saklanmaz.
 * Hesap src/core/security/kdf.js'tedir (PIN ile ortak): aynı anda en çok 2 hesap yapılır, fazlası sırada bekler.
 * Zamanlama güvenliği: kullanıcı yoksa sahte özetle aynı maliyetli hesap yapılır ve karşılaştırma sabit süreli yapılır;
 * yanıt süresinden hesabın var olup olmadığı anlaşılamaz.
 * DoS koruması: 512 bayttan uzun girdi işlenmez. Parola kuralı 12–128 karakterdir.
 */
