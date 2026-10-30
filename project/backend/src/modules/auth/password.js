// Rastgele tuz üretimi, scrypt anahtar türetme ve sabit süreli karşılaştırma.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
// Geri çağrılı fonksiyonu Promise'e çevirmek için.
import { promisify } from 'node:util';
// scrypt'in await ile kullanılabilen sürümü.
const derive=promisify(scrypt);
// scrypt maliyet ayarları: N=32768 (CPU/bellek maliyeti), r=8, p=3; en çok 64 MB bellek.
const options={ N:32768, r:8, p:3, maxmem:64*1024*1024 };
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
 // Her parolaya özel 16 baytlık rastgele tuz.
 const salt=randomBytes(16).toString('hex');
 // 64 baytlık anahtar türetilir.
 const key=await derive(password,salt,64,options);
 // Biçim: scrypt$N$r$p$tuz$anahtar (ayarlar ileride değişirse eski özetler ayırt edilebilir).
 return `scrypt$32768$8$3$${salt}$${key.toString('hex')}`;
// hashPassword sonu.
}
// Kullanıcı bulunamadığında kullanılan sahte özet; doğrulama süresi aynı kalır, kullanıcı varlığı sızmaz.
const dummy='scrypt$32768$8$3$'+'0'.repeat(32)+'$'+'0'.repeat(128);
// Girilen parolanın kayıtlı özetle eşleşip eşleşmediğini sabit sürede denetler.
export async function verifyPassword(password, stored) {
 // Kabul edilen özet biçimi.
 const format=/^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/;
 // Kayıtlı özet var ve biçimi doğru mu?
 const usable=typeof stored==='string' && format.test(stored);
 // Kullanılabilir değilse sahte özetle devam edilir; parçalar '$' ile ayrılır.
 const parts=(usable?stored:dummy).split('$');
 // Parola metin değilse veya 512 bayttan uzunsa boş metinle hesaplanır (DoS koruması).
 const input=typeof password==='string' && Buffer.byteLength(password)<=512?password:'';
 // Girilen parola kayıtlı tuzla yeniden türetilir.
 const actual=await derive(input,parts[4],64,options);
 // Sabit süreli karşılaştırma (zamanlama saldırısına karşı).
 const match=timingSafeEqual(actual,Buffer.from(parts[5],'hex'));
 // Hem gerçek bir özet olmalı hem eşleşmeli.
 return usable && match;
// verifyPassword sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / kriptografi yardımcısı (parola özetleme).
 * Parolalar scrypt ile (N=32768, r=8, p=3) her parolaya özel rastgele tuzla özetlenir; düz parola hiçbir yerde saklanmaz.
 * Özet metni ayarları içerir (scrypt$N$r$p$tuz$anahtar); ileride maliyet artırılırsa eski özetler ayırt edilebilir.
 * Zamanlama güvenliği: kullanıcı yoksa sahte özetle aynı maliyetli hesap yapılır ve karşılaştırma sabit süreli yapılır;
 * yanıt süresinden hesabın var olup olmadığı anlaşılamaz.
 * DoS koruması: 512 bayttan uzun girdi işlenmez. Parola kuralı 12–128 karakterdir.
 */
