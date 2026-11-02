// Uygulamanın abone kaydı.
import { outboxRegistry } from './registry.js';
// Teslim alma, kiralama dolumu ve geri bırakma.
import { OUTBOX_DEFAULTS,claimDeliveries,expireExhaustedLeases,releaseDeliveries } from './dispatcher.js';
// Tek teslimin işlenmesi.
import { processDelivery } from './consumer.js';
// Yapılandırılmış log satırı (ham hata veya payload yazılmaz).
const log=(logger,level,code,extra={})=>logger[level==='error'?'error':'warn'](JSON.stringify({level,code,...extra}));
// Outbox çalıştırıcısı: belirli aralıkla teslimleri alır ve sırayla işler. Turlar üst üste binmez.
export function createOutboxRunner({db,registry=outboxRegistry,intervalMs=5000,batchSize=OUTBOX_DEFAULTS.batchSize,
 // Kiralama, deneme sınırı ve log hedefi.
 leaseSeconds=OUTBOX_DEFAULTS.leaseSeconds,maxAttempts=OUTBOX_DEFAULTS.maxAttempts,logger=console}={}) {
 // DB bağlantısı zorunlu.
 if(!db || typeof db.transaction!=='function') throw new TypeError('Outbox çalıştırıcısı için DB bağlantısı gerekli.');
 // Aralık sınırı.
 if(!Number.isInteger(intervalMs) || intervalMs<100) throw new TypeError('Outbox aralığı geçersiz.');
 // Zamanlayıcı, süren tur ve durma bayrağı.
 let timer=null, current=null, stopped=true, lastFailure=null;
 // Tek tur: dolan kiralamalar → alma → sırayla işleme. Sayımları döndürür.
 async function runOnce() {
  // Sayımlar.
  const counts={claimed:0,done:0,duplicate:0,retry:0,dead:0,lost:0,released:0};
  // Hakkı bitmiş ve kiralaması dolmuş teslimler.
  const expired=await expireExhaustedLeases(db,{maxAttempts});
  // Her biri uyarı olarak loglanır (yalnız kimlik).
  for(const id of expired){counts.dead++;log(logger,'warn','OUTBOX_DELIVERY_DEAD',{delivery_id:id,reason:'LEASE_EXPIRED'});}
  // Teslimler kiralanır.
  const claimed=await claimDeliveries(db,{batchSize,leaseSeconds,unordered:registry.unorderedNames()});
  counts.claimed=claimed.length;
  // Sırayla işlenir; durdurulduysa kalanlar geri bırakılır.
  for(let index=0;index<claimed.length;index++) {
   // Kapanış: işlenmemiş kiralamalar deneme sayılmadan bırakılır.
   if(stopped && current){counts.released=await releaseDeliveries(db,claimed.slice(index));break;}
   // İşleme sonucu.
   const outcome=await processDelivery(db,claimed[index],{registry,maxAttempts});
   counts[outcome]++;
   // 'dead' geçişi loglanır.
   if(outcome==='dead') log(logger,'warn','OUTBOX_DELIVERY_DEAD',{delivery_id:claimed[index].id,subscriber:claimed[index].subscriber});
  // İşleme döngüsü sonu.
  }
  // Sayımlar.
  return counts;
 // runOnce sonu.
 }
 // Zamanlayıcıdan çağrılan tur: hata fırlatmaz, sayımları veya null döndürür.
 async function tick() {
  // Tur çalıştırılır.
  try { const counts=await runOnce(); lastFailure=null; return counts; }
  // Hata kodu loglanır; aynı kod art arda tekrar loglanmaz (DB erişilemezken log seli olmasın).
  catch(error) {
   // SQLSTATE varsa o, yoksa genel kod.
   const state=error?.original?.code??error?.parent?.code, code=typeof state==='string'&&/^[0-9A-Z]{5}$/.test(state)?state:'UNKNOWN';
   // Yeni hata kodu loglanır.
   if(code!==lastFailure) log(logger,'error','OUTBOX_TICK_FAILED',{sql_state:code});
   // Son hata ve boş sonuç.
   lastFailure=code; return null;
  // Hata dalı sonu.
  }
 // tick sonu.
 }
 // Bir sonraki turu planlar; tam dolu tur sonrası beklemeden devam eder.
 function schedule(delay) {
  // Durdurulduysa planlanmaz.
  if(stopped) return;
  // Tur başlar; bitince yenisi planlanır.
  timer=setTimeout(()=>{
   // Süren tur saklanır (stop bunu bekler).
   timer=null; current=tick();
   // Tur bitince sıradaki planlanır.
   current.then(counts=>{current=null;schedule(counts&&counts.claimed===batchSize?0:intervalMs);});
  // setTimeout sonu.
  },delay);
  // Zamanlayıcı süreci tek başına ayakta tutmaz.
  timer.unref?.();
 // schedule sonu.
 }
 // Dış arayüz.
 return Object.freeze({
  // Başlatır (zaten çalışıyorsa bir şey yapmaz).
  start(){if(!stopped)return;stopped=false;schedule(0);},
  // Durdurur; süren tur bitene (kalan kiralamalar bırakılana) kadar bekler.
  async stop(){stopped=true;if(timer){clearTimeout(timer);timer=null;}if(current) await current;},
  // Testler ve elle tetikleme için tek tur.
  runOnce,
  // Çalışıyor mu?
  get running(){return !stopped;},
 // Arayüz sonu.
 });
// createOutboxRunner sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / outbox çalıştırıcısı (karar 2 Kasım 2026: API sürecinde çalışır).
 * server.js, DB yapılandırılmışsa ve OUTBOX_RUNNER=off değilse başlatır; birkaç saniyede bir tur atar. Turlar üst üste
 * binmez (bir sonraki tur öncekinin bitişinden sonra planlanır); dolu tur sonrası beklemeden devam eder.
 * Kapanış: stop() yeni tur planlamaz, süren turdaki işlenmemiş kiralamaları deneme saymadan bırakır ve turu bekler; sonra
 * server.js DB havuzunu kapatır. Render ücretsiz servisi uyurken tur yoktur; olaylar DB'de bekler, kaybolmaz.
 * Aynı uygulama havuzunu kullanır (ikinci pg pool yok); bir anda tek bağlantı tutar.
 * Loglar yalnız kod ve kimlik içerir; payload, hata mesajı veya SQL yazılmaz. worker.js ileride aynı fonksiyonu kullanabilir.
 */
