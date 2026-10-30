// Express uygulaması (route'lar ve middleware'ler app.js'te kurulur).
import { app } from './app.js';
// Doğrulanmış ortam ayarları (port vb.).
import { env } from './config/environment.js';
// Kapanışta bağlantı havuzunu kapatmak için Sequelize bağlantısı.
import { sequelize } from './config/database-sequelize.js';
// HTTP sunucusu başlatılır; sync/migration yapılmaz.
const server = app.listen(env.port, () => console.log(`ERP API ${env.port} portunda çalışıyor.`));
// Kapanışın iki kez tetiklenmesini önleyen bayrak.
let shuttingDown = false;
// Düzgün kapanış: yeni istek kabul etme, açık istekleri bitir, DB'yi kapat.
async function shutdown() {
  // Zaten kapanıyorsa tekrar başlatma.
  if (shuttingDown) return; shuttingDown = true;
  // 10 sn içinde kapanamazsa süreç zorla sonlandırılır.
  const deadline = setTimeout(() => { console.error('Kapanış zaman aşımı.'); process.exit(1); }, 10000);
  // Bu zamanlayıcı tek başına süreci ayakta tutmaz.
  deadline.unref();
  // Sunucu yeni bağlantı almayı bırakır; açık istekler bitince geri çağrı çalışır.
  server.close(async error => {
    // DB havuzu kapatılır, zamanlayıcı iptal edilir, hata varsa 1 ile çıkılır.
    try { if (sequelize) await sequelize.close(); clearTimeout(deadline); process.exit(error ? 1 : 0); }
    // DB kapatılamazsa hata koduyla çıkılır.
    catch { console.error('Veritabanı bağlantısı kapatılamadı.'); process.exit(1); }
  // server.close geri çağrısı sonu.
  });
  // Boşta bekleyen keep-alive bağlantılar hemen kapatılır (Node 18.2+).
  server.closeIdleConnections?.();
// shutdown sonu.
}
// Port doluysa vb. sunucu başlatma hatasında süreç sonlanır.
server.on('error', () => { console.error('HTTP sunucusu başlatılamadı. Port kullanımını kontrol edin.'); process.exit(1); });
// Ctrl+C (SIGINT) ve servis durdurma (SIGTERM) sinyallerinde düzgün kapanış.
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Uygulama giriş noktası / süreç yaşam döngüsü (npm start).
 * HTTP sunucusunu başlatan ve düzgün kapatan dosyadır. Uygulamanın kendisi (route'lar, ara katmanlar) app.js'te kurulur;
 * bu ayrım sayesinde testler sunucuyu port açmadan veya kendi portunda başlatabilir.
 * Mimari kural: başlangıçta sync veya otomatik migration yapılmaz; şema yalnız migration komutuyla değişir.
 * Kapanışta (SIGTERM/SIGINT) yeni istek alınmaz, süren istekler bitirilir, DB havuzu kapatılır; 10 sn'de bitmezse süreç
 * zorla sonlanır. Bu, konteyner/servis yöneticisinin yeniden başlatmalarında yarım kalan işlemleri önler.
 */
