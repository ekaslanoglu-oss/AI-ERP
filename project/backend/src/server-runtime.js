import managed from '../config/managed-state.cjs';
import {supervised} from './modules/backups/managed-bridge.js';
import {closeAllWorkspaces} from './modules/backups/recovery-workspace.js';
// Express uygulaması (route'lar ve middleware'ler app.js'te kurulur).
import { app } from './app.js';
// Doğrulanmış ortam ayarları (port vb.).
import { env } from './config/environment.js';
// Kapanışta bağlantı havuzunu kapatmak için Sequelize bağlantısı.
import { sequelize } from './config/database-sequelize.js';
// Outbox çalıştırıcısı (API sürecinde; karar 2 Kasım 2026) ve abone kaydı.
import { createOutboxRunner, outboxRegistry } from './core/outbox/index.js';
// Teknik kayıt temizliği (süresi dolmuş tekrar-istek kayıtları, eski deneme kayıtları).
import { createCleanupRunner } from './core/maintenance/cleanup.js';
// HTTP sunucusu başlatılır; sync/migration yapılmaz.
const managedChild=supervised();
const listening=()=>{console.log(`ERP API ${env.port} portunda çalışıyor.`);if(managedChild&&process.connected)process.send({type:'managed-ready'});};
const server=managedChild?app.listen(env.port,'127.0.0.1',listening):app.listen(env.port,listening);
// Outbox çalıştırıcısı yalnız DB varsa, kapatılmadıysa ve en az bir abone kayıtlıysa aynı havuzla başlar. Abone yokken teslim satırı
// oluşmaz; 5 sn'de bir boşa sorgu atılmaz (Neon'un uykuya geçmesini engellemez). İlk abone eklenince kendiliğinden çalışır.
const outboxRunner = sequelize && env.outboxRunner && outboxRegistry.hasSubscribers() ? createOutboxRunner({ db: sequelize }) : null;
// Abone olmadığı için çalışmadığı bir kez loglanır.
if (sequelize && env.outboxRunner && !outboxRunner) console.log(JSON.stringify({ level: 'info', code: 'OUTBOX_RUNNER_IDLE', reason: 'NO_SUBSCRIBERS' }));
// Çalıştırıcı başlatılır (ilk tur hemen; tablolar yoksa hata kodu loglanır, süreç durmaz).
outboxRunner?.start();
// DB varsa temizlik çalıştırıcısı başlar (ilk tur 1 dk sonra, sonra saatte bir).
const cleanupRunner = sequelize ? createCleanupRunner({ db: sequelize }) : null;
cleanupRunner?.start();
// Kapanışın iki kez tetiklenmesini önleyen bayrak.
let shuttingDown = false,managedDraining=false,requests=0;
if(managedChild)server.prependListener('request',(_req,res)=>{
 requests++;let counted=true;const done=()=>{if(counted){counted=false;requests--;}};
 res.once('finish',done);res.once('close',done);
});
// Düzgün kapanış: yeni istek kabul etme, outbox ve temizlik turlarını bitir, açık istekleri bitir, DB'yi kapat.
async function shutdown({managedShutdown=false,waitForJobs=false}={}) {
  // Zaten kapanıyorsa tekrar başlatma.
  if (shuttingDown) return; shuttingDown = true;
  // 10 sn içinde kapanamazsa süreç zorla sonlandırılır.
  const deadline = setTimeout(() => { console.error('Kapanış zaman aşımı.'); if(!managedShutdown)process.exit(1); }, managedShutdown?30000:10000);
  // Bu zamanlayıcı tek başına süreci ayakta tutmaz.
  deadline.unref();
  // Sunucu yeni bağlantı almayı bırakır; açık istekler bitince geri çağrı çalışır.
  server.close(async error => {
    // Outbox ve temizlik turları biter (işlenmemiş kiralamalar bırakılır), DB havuzu kapatılır, hata varsa 1 ile çıkılır.
    try { await outboxRunner?.stop(); await cleanupRunner?.stop(); await closeAllWorkspaces();
      // A service stop closes HTTP admission first. Background backup/restore
      // work may outlive the request; wait for its persisted lock, not a timer.
      if(waitForJobs&&managedChild)while(managed.busyArtifacts(process.env))await new Promise(r=>setTimeout(r,250));
      if (sequelize) await sequelize.close(); clearTimeout(deadline); process.exit(error ? 1 : 0); }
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
process.on('SIGINT',()=>shutdown({managedShutdown:managedChild,waitForJobs:managedChild})); process.on('SIGTERM',()=>shutdown({managedShutdown:managedChild,waitForJobs:managedChild}));
if(managedChild){
 async function drainForTransition(){
  if(managedDraining||shuttingDown)return;
  managedDraining=true;
  // The parent has already recorded a busy phase; middleware rejects new work.
  // A request admitted just before that marker may still be creating a
  // background backup/restore. Never stop that work mid-flight for a cutover.
  const deadline=Date.now()+12000;
  try{
   while(requests>0||managed.busyArtifacts(process.env)){
    if(Date.now()>=deadline)throw Error('MANAGED_DRAIN_REFUSED');
    await new Promise(r=>setTimeout(r,100));
   }
   await shutdown({managedShutdown:true});
  }catch{
   managedDraining=false;
   if(process.connected)process.send({type:'managed-drain-refused'},()=>{});
  }
 }
 process.on('message',m=>{if(m?.type==='managed-drain')void drainForTransition();else if(m?.type==='managed-stop')void shutdown({managedShutdown:true,waitForJobs:true});});
 process.on('disconnect',()=>shutdown({managedShutdown:true,waitForJobs:true}));
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Uygulama giriş noktası / süreç yaşam döngüsü (npm start).
 * HTTP sunucusunu başlatan ve düzgün kapatan dosyadır. Uygulamanın kendisi (route'lar, ara katmanlar) app.js'te kurulur;
 * bu ayrım sayesinde testler sunucuyu port açmadan veya kendi portunda başlatabilir.
 * Mimari kural: başlangıçta sync veya otomatik migration yapılmaz; şema yalnız migration komutuyla değişir.
 * Outbox: DB yapılandırılmışsa, OUTBOX_RUNNER=off değilse ve kayıtlı abone varsa çalıştırıcı bu süreçte başlar
 * (src/core/outbox/runner.js); abone yokken çalışmaz (boşa DB sorgusu yok).
 * Temizlik: süresi dolmuş tekrar-istek kayıtları ve 30 günden eski deneme kayıtları saatte bir silinir (src/core/maintenance/cleanup.js).
 * Kapanışta (SIGTERM/SIGINT) yeni istek alınmaz, outbox ve temizlik turları bitirilir, süren istekler bitirilir, DB havuzu kapatılır;
 * 10 sn'de bitmezse süreç zorla sonlanır. Bu, konteyner/servis yöneticisinin yeniden başlatmalarında yarım kalan işlemleri önler.
 */
