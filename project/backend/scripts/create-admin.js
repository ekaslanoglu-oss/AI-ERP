import control from '../config/active-state.cjs';
// Klavye tuşlarını tek tek okumak için (görünmez parola girişi).
import readline from 'node:readline';
// Soru-cevap için Promise tabanlı satır okuyucu.
import { createInterface } from 'node:readline/promises';
// DB bağlantısı, modeller ve migration hazır mı kontrolü.
import { sequelize,models,checkReadiness } from '../src/config/database-sequelize.js';
if(control.enabled(process.env))throw Error('ACTIVATION_MANAGED_ADMIN_OFFLINE_REQUIRED');
// İlk yönetici kullanıcıyı oluşturan auth modülü fonksiyonu.
import { bootstrapAdmin } from '../src/modules/auth/index.js';
// Ekrana yazılmadan (yankısız) parola okuyan yardımcı.
function hidden(prompt) {
 // Etkileşimli terminal yoksa (ör. boru/CI) parola güvenle okunamaz.
 if(!process.stdin.isTTY) throw new Error('Parola için etkileşimli terminal gerekli.');
 // Soru yazdırılır ve stdin tuş olayları üretecek şekilde ayarlanır.
 process.stdout.write(prompt); readline.emitKeypressEvents(process.stdin);
 // Ham mod: tuşlar ekrana yansımaz; okuma başlatılır.
 process.stdin.setRawMode(true); process.stdin.resume();
 // Enter'a basılınca parola ile çözülen Promise.
 return new Promise((resolve,reject)=>{
  // Girilen parola karakterleri burada birikir.
  let value='';
  // Okumayı bitirir: dinleyiciyi kaldırır, terminali eski haline getirir, sonucu döndürür.
  function finish(error) {process.stdin.off('keypress',key);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n');error?reject(error):resolve(value);}
  // Her tuş basışında çağrılır.
  function key(text,event={}) {
   // Ctrl+C işlemi iptal eder.
   if(event.ctrl&&event.name==='c') return finish(new Error('İptal edildi.'));
   // Enter girişi tamamlar.
   if(event.name==='return'||event.name==='enter') return finish();
   // Backspace son karakteri siler (çok baytlı karakterler için dizi üzerinden).
   if(event.name==='backspace') value=[...value].slice(0,-1).join('');
   // Kontrol karakteri olmayan normal metin parolaya eklenir.
   else if(text&&!event.ctrl&&!event.meta&&!/[\r\n\x00-\x1f]/.test(text)) value+=text;
  // key sonu.
  }
  // Tuş dinleyicisi bağlanır.
  process.stdin.on('keypress',key);
 // Promise sonu.
 });
// hidden sonu.
}
// Hata olursa anlamlı mesaj verip çıkış kodu 1 ile biter.
try {
 // DB yapılandırılmamış veya migration'lar eksikse yönetici oluşturulmaz.
 if(!sequelize || !(await checkReadiness()).migrationsReady) throw new Error('Önce doğru DB ve migration kurulmalı.');
 // Görünür sorular için satır okuyucu açılır.
 const rl=createInterface({input:process.stdin,output:process.stdout});
 // Yöneticinin e-posta adresi sorulur.
 const email=await rl.question('Yönetici e-postası: ');
 // Ad soyad sorulur; ardından ham mod için satır okuyucu kapatılır.
 const fullName=await rl.question('Ad soyad: '); rl.close();
 // Parola görünmez şekilde okunur.
 const password=await hidden('Parola (12–128 karakter; görünmez): ');
 // Yazım hatasına karşı parola tekrar okunur.
 const repeat=await hidden('Parola tekrar: ');
 // İki parola aynı değilse işlem durur.
 if(password!==repeat) throw new Error('Parolalar eşleşmiyor.');
 // Kullanıcı, yönetici rolü ve izinleri oluşturulur.
 const user=await bootstrapAdmin(sequelize,models,{email,fullName,password});
 // Yalnız kullanıcı ID'si yazdırılır; parola/e-posta loglanmaz.
 console.log('İlk yönetici oluşturuldu. Kullanıcı ID:',user.id);
// Hata yakalama.
} catch(error) {
 // Sequelize hataları SQL/bağlantı bilgisi taşıyabilir; genel mesaj verilir, diğerleri olduğu gibi.
 console.error(error.name.startsWith('Sequelize')?'Kurulum başarısız; DB şema/yetkisini kontrol edin.':error.message);
 // Süreç hata koduyla biter (betiği çağıran otomasyon başarısızlığı görür).
 process.exitCode=1;
// Her durumda DB bağlantısı kapatılır.
} finally {await sequelize?.close();}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Operasyon aracı / ilk kurulum (npm run admin:create).
 * Boş bir sisteme ilk yönetici hesabını kuran etkileşimli komut satırı betiğidir. Kullanıcı yönetimi ekranı henüz
 * olmadığından sisteme ilk girişi mümkün kılan tek yoldur; bir kez çalışır, kullanıcı varsa reddeder.
 * Güvenlik: parola ekrana yansımadan okunur, iki kez sorulur, hiçbir yere loglanmaz; etkileşimli terminal şarttır
 * (parola komut satırı argümanı veya boru ile verilemez, kabuk geçmişine düşmez).
 * Migration'lar uygulanmamışsa çalışmaz; asıl işi auth modülünün bootstrapAdmin fonksiyonu yapar.
 * Sequelize hata ayrıntıları (SQL, bağlantı adresi) kullanıcıya gösterilmez.
 */
