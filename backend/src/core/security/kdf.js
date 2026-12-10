// Rastgele tuz üretimi, scrypt anahtar türetme ve sabit süreli karşılaştırma.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
// Geri çağrılı fonksiyonu Promise'e çevirmek için.
import { promisify } from 'node:util';
// scrypt'in await ile kullanılabilen sürümü.
const derive=promisify(scrypt);
// Maliyet ayarları: N=32768 (CPU/bellek), r=8, p=3; tek hesap ~32 MB bellek kullanır, sınır 64 MB.
const OPTIONS=Object.freeze({ N:32768, r:8, p:3, maxmem:64*1024*1024 });
// Kabul edilen özet biçimi: scrypt$N$r$p$tuz(32 hex)$anahtar(128 hex). Ayarlar değişirse eski özetler ayırt edilebilir.
const FORMAT=/^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/;
// Kayıt bulunamadığında kullanılan sahte özet: doğrulama süresi aynı kalır, kaydın var olup olmadığı yanıt süresinden anlaşılmaz.
const DUMMY='scrypt$32768$8$3$'+'0'.repeat(32)+'$'+'0'.repeat(128);
// Aynı anda en çok bu kadar scrypt hesabı yapılır. Node'un iş parçacığı havuzu varsayılan 4'tür; 2'si dosya/DNS/TLS gibi
// diğer işlere kalır. Fazla istek bellekte sıra bekler; sırada beklerken DB bağlantısı veya satır kilidi tutulmaz.
export const MAX_CONCURRENT_DERIVATIONS=2;
// Çalışan hesap sayısı ve sırada bekleyenlerin devam fonksiyonları.
let active=0; const waiting=[];
// Hesap hakkı alır: yer varsa hemen, yoksa sıradaki boşalan yeri bekler.
function acquire() {
 // Boş yer varsa sayaç artar ve hemen devam edilir.
 if(active<MAX_CONCURRENT_DERIVATIONS){active++;return Promise.resolve();}
 // Yoksa sıraya girilir; yer, biten hesaptan doğrudan devredilir (sayaç değişmez).
 return new Promise(resolve=>waiting.push(resolve));
// acquire sonu.
}
// Hesap hakkını bırakır: sırada bekleyen varsa yer ona devredilir, yoksa sayaç azalır.
function release() {
 // Sıradaki ilk bekleyen.
 const next=waiting.shift();
 // Yer devredilir veya boşaltılır.
 if(next) next(); else active--;
// release sonu.
}
// scrypt hesabını eşzamanlılık sınırı içinde yapar.
async function limitedDerive(value,salt) {
 // Hak alınır.
 await acquire();
 // Hesap yapılır; hata olsa da hak bırakılır.
 try { return await derive(value,salt,64,OPTIONS); } finally { release(); }
// limitedDerive sonu.
}
// Değer (parola veya PIN) saklanabilir özet metnine çevrilir. Kural denetimi (uzunluk vb.) çağıranın işidir.
export async function hashSecret(value) {
 // Metin olmayan değer programlama hatasıdır.
 if(typeof value!=='string' || !value.length) throw new TypeError('Özetlenecek değer metin olmalı.');
 // Her değere özel 16 baytlık rastgele tuz.
 const salt=randomBytes(16).toString('hex');
 // 64 baytlık anahtar türetilir (sınır içinde).
 const key=await limitedDerive(value,salt);
 // Biçim: scrypt$N$r$p$tuz$anahtar.
 return `scrypt$32768$8$3$${salt}$${key.toString('hex')}`;
// hashSecret sonu.
}
// Girilen değerin kayıtlı özetle eşleşip eşleşmediğini sabit sürede denetler. maxBytes üstü girdi boş metinle hesaplanır (DoS koruması).
export async function verifySecret(value,stored,maxBytes) {
 // Kayıtlı özet var ve biçimi doğru mu?
 const usable=isSecretHash(stored);
 // Kullanılamıyorsa sahte özetle aynı maliyette devam edilir; parçalar '$' ile ayrılır.
 const parts=(usable?stored:DUMMY).split('$');
 // Metin değilse veya sınırdan uzunsa boş metinle hesaplanır.
 const input=typeof value==='string' && Buffer.byteLength(value)<=maxBytes?value:'';
 // Girilen değer kayıtlı tuzla yeniden türetilir.
 const actual=await limitedDerive(input,parts[4]);
 // Sabit süreli karşılaştırma; hem gerçek bir özet olmalı hem eşleşmeli.
 return timingSafeEqual(actual,Buffer.from(parts[5],'hex')) && usable;
// verifySecret sonu.
}
// Değer bu modülün ürettiği biçimde bir özet mi?
export const isSecretHash=value=>typeof value==='string' && FORMAT.test(value);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / güvenlik — parola ve atölye PIN'i özetlemesi (scrypt) için tek nokta.
 * Önceden auth/password.js ve users/pin.js aynı ayarları ve biçimi ayrı ayrı tutuyordu; burada birleşti.
 * Eşzamanlılık sınırı: scrypt yavaş ve bellek yoğun bir hesaptır. Aynı anda en çok MAX_CONCURRENT_DERIVATIONS hesap yapılır;
 * kalan istekler bellekte sıra bekler. Çağıranlar bu hesabı DB transaction'ı ve satır kilidi dışında yapar (giriş, parola
 * değiştirme, PIN doğrulama); böylece birkaç eşzamanlı giriş denemesi 5 bağlantılık havuzu doldurup bütün API'yi kilitleyemez.
 * Zamanlama güvenliği: kayıt yoksa sahte özetle aynı maliyetli hesap yapılır, karşılaştırma sabit sürelidir.
 */
