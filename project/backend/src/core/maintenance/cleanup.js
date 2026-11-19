// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Varsayılanlar: saatte bir tur; tek turda tablo başına en çok 1000 satır; deneme kayıtları 30 gün saklanır.
export const CLEANUP_DEFAULTS=Object.freeze({intervalMs:60*60*1000,firstDelayMs:60*1000,batchSize:1000,attemptRetentionDays:30});
// Tek temizlik turu: silinen satır sayılarını döndürür. Her DELETE kendi kısa ifadesidir (uzun kilit yok, tur küçük parçalar hâlinde).
export async function cleanupOnce(db,{batchSize=CLEANUP_DEFAULTS.batchSize,attemptRetentionDays=CLEANUP_DEFAULTS.attemptRetentionDays}={}) {
 // Parametre denetimi (programlama hatası).
 if(!Number.isInteger(batchSize) || batchSize<1 || batchSize>10000 || !Number.isInteger(attemptRetentionDays) || attemptRetentionDays<1) throw new TypeError('Temizlik ayarı geçersiz.');
 // Parametreli sorgu yardımcısı.
 const query=(sql,replacements)=>db.query(sql,{type:QueryTypes.SELECT,replacements});
 // Süresi dolmuş tekrar-istek kayıtları (24 saat geçerli; süresi dolan anahtar zaten yeni istek sayılır, kayıt işe yaramaz).
 const idempotency=await query(`DELETE FROM core.idempotency_records WHERE id IN (
  SELECT id FROM core.idempotency_records WHERE expires_at<=now() ORDER BY id LIMIT :batchSize) RETURNING id`,{batchSize});
 // Eski giriş/PIN deneme kayıtları: sayaç yalnız son 15 dakikaya bakar; olay incelemesi için 30 gün tutulur (HMAC'li, düz kimlik yok).
 const attempts=await query(`DELETE FROM system.login_attempts WHERE id IN (
  SELECT id FROM system.login_attempts WHERE occurred_at<now()-make_interval(days=>:days) ORDER BY id LIMIT :batchSize) RETURNING id`,{batchSize,days:attemptRetentionDays});
 // Silinen satır sayıları.
 return {idempotency:idempotency.length,attempts:attempts.length};
// cleanupOnce sonu.
}
// Temizlik çalıştırıcısı: API sürecinde saatte bir tur atar; turlar üst üste binmez. Hata yalnız SQLSTATE koduyla loglanır.
export function createCleanupRunner({db,intervalMs=CLEANUP_DEFAULTS.intervalMs,firstDelayMs=CLEANUP_DEFAULTS.firstDelayMs,logger=console,...options}={}) {
 // DB zorunlu.
 if(!db || typeof db.query!=='function') throw new TypeError('Temizlik için DB bağlantısı gerekli.');
 // Zamanlayıcı, süren tur ve durum.
 let timer=null, current=null, stopped=true;
 // Tek tur: sonuç veya hata kodu loglanır (silinen yoksa sessiz).
 async function tick() {
  try {
   const counts=await cleanupOnce(db,options);
   if(counts.idempotency || counts.attempts) logger.log(JSON.stringify({level:'info',code:'MAINTENANCE_CLEANUP',...counts}));
  } catch(error) {
   const state=error?.original?.code??error?.parent?.code;
   logger.error(JSON.stringify({level:'error',code:'MAINTENANCE_CLEANUP_FAILED',sql_state:typeof state==='string'&&/^[0-9A-Z]{5}$/.test(state)?state:'UNKNOWN'}));
  }
 // tick sonu.
 }
 // Sonraki turu planlar (durdurulduysa planlamaz); zamanlayıcı süreci tek başına ayakta tutmaz.
 function schedule(delay) {
  if(stopped) return;
  timer=setTimeout(()=>{timer=null;current=tick().finally(()=>{current=null;schedule(intervalMs);});},delay);
  timer.unref?.();
 // schedule sonu.
 }
 // Dışa açılan fonksiyonlar.
 return Object.freeze({
  start(){if(!stopped)return;stopped=false;schedule(firstDelayMs);},
  async stop(){stopped=true;if(timer){clearTimeout(timer);timer=null;}if(current) await current;},
 });
// createCleanupRunner sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / bakım — teknik kayıtların temizliği (iş verisi değildir).
 * Tekrar-istek kayıtları (core.idempotency_records) 24 saat geçerlidir; süresi dolanlar silinir. Giriş, parola değiştirme ve atölye
 * PIN deneme kayıtları (system.login_attempts) sayaç için yalnız son 15 dakikada okunur; 30 günden eskiler silinir (varsayım: olay
 * incelemesi için 30 gün yeterli; saklama politikası Q12 kesinleşince gözden geçirilir). Audit, erişim ve outbox kayıtları salt-eklemedir,
 * bu temizliğe girmez. server.js API sürecinde başlatır (ilk tur 1 dk sonra, sonra saatte bir); her tur tablo başına en çok 1000 satır siler.
 */
