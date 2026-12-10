// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Varsayılan deneme sınırı.
import { OUTBOX_DEFAULTS } from './dispatcher.js';
// Kaydedilebilir hata kodu biçimi (DB CHECK ile aynı).
const ERROR_CODE=/^[A-Z][A-Z0-9_]{0,63}$/;
// Abonenin bilinçli olarak fırlattığı, koduyla kaydedilecek hata.
export class OutboxHandlerError extends Error {
 // Kod zorunlu; mesaj kayda yazılmaz.
 constructor(code,message=code) {
  // Temel hata.
  super(message); this.name='OutboxHandlerError';
  // Biçimsiz kod genel koda düşer.
  this.code=ERROR_CODE.test(code??'')?code:'HANDLER_FAILED';
 // constructor sonu.
 }
// OutboxHandlerError sonu.
}
// Hatayı kaydedilebilir koda çevirir; ham mesaj (SQL, kişisel veri içerebilir) asla yazılmaz.
export function deliveryErrorCode(error) {
 // Abone kodu veya kod alanı biçime uyan hata.
 if(typeof error?.code==='string' && ERROR_CODE.test(error.code)) return error.code;
 // PostgreSQL hata kodu (ör. 23505 → DB_23505).
 const sqlState=error?.original?.code ?? error?.parent?.code;
 // Yalnız harf/rakam SQLSTATE.
 if(typeof sqlState==='string' && /^[0-9A-Z]{5}$/.test(sqlState)) return 'DB_'+sqlState;
 // Diğer her şey.
 return 'HANDLER_FAILED';
// deliveryErrorCode sonu.
}
// N. başarısız denemeden sonraki bekleme (sn): 30, 60, 120 ... en çok 1 saat.
export function retryDelaySeconds(attempt) {
 // Üs en çok 7 (taşma yok); 1 saatle sınırlı.
 return Math.min(30*2**Math.min(Math.max(attempt,1)-1,7),3600);
// retryDelaySeconds sonu.
}
// İşleyiciye verilen olay görünümü (camelCase, kimlikler metin).
const eventView=row=>Object.freeze({eventId:row.event_id,eventName:row.event_name,schemaVersion:row.schema_version,aggregateType:row.aggregate_type,
 // Nesne ve olay bilgisi.
 aggregateId:row.aggregate_id,aggregateVersion:row.aggregate_version,payload:row.payload,correlationId:row.correlation_id,actorId:row.actor_id,
 occurredAt:row.occurred_at instanceof Date?row.occurred_at.toISOString():row.occurred_at});
// Kiralanmış tek teslimi işler. Sonuç: 'done' | 'duplicate' | 'retry' | 'dead' | 'lost'.
export async function processDelivery(db,claimed,{registry,maxAttempts=OUTBOX_DEFAULTS.maxAttempts}) {
 // Parametreli sorgu yardımcısı.
 const query=(sql,replacements,transaction)=>db.query(sql,{transaction,type:QueryTypes.SELECT,replacements});
 // Kiralama kimliği.
 const lease={id:claimed.id,token:claimed.lease_token};
 // İşleme: abonenin DB etkisi + processed_events + done tek transaction.
 try {
  // Transaction sonucu.
  return await db.transaction(async transaction=>{
   // Teslim satırı kilitlenir; kiralama bu işleyicide değilse dokunulmaz.
   const [row]=await query(`SELECT d.subscriber,e.event_id::text AS event_id,e.event_name,e.schema_version,e.aggregate_type,e.aggregate_id,e.aggregate_version,
    e.payload,e.correlation_id,e.actor_id::text AS actor_id,e.occurred_at FROM core.event_deliveries d JOIN core.outbox_events e ON e.event_id=d.event_id
    WHERE d.id=CAST(:id AS bigint) AND d.lease_token=CAST(:token AS uuid) AND d.status='processing' FOR UPDATE OF d`,lease,transaction);
   // Kiralama kaybedildi (süresi doldu ve başka işleyici aldı).
   if(!row) return 'lost';
   // Abone tanımı; kayıtta yoksa normal hata akışı.
   const subscriber=registry.get(row.subscriber);
   if(!subscriber) throw new OutboxHandlerError('SUBSCRIBER_NOT_REGISTERED');
   // İşlenme kanıtı; zaten varsa etki tekrarlanmaz. Eşzamanlı ekleme, UNIQUE üzerinde öbürünün bitmesini bekler.
   const proof=await query(`INSERT INTO core.processed_events(event_id,subscriber) VALUES(CAST(:eventId AS uuid),:subscriber)
    ON CONFLICT (event_id,subscriber) DO NOTHING RETURNING id`,{eventId:row.event_id,subscriber:row.subscriber},transaction);
   // Yeni kanıtsa abonenin etkisi aynı transaction'da.
   if(proof.length) await subscriber.handle({event:eventView(row),transaction});
   // Teslim tamamlandı.
   await query(`UPDATE core.event_deliveries SET status='done',processed_at=now(),lease_until=NULL,lease_token=NULL,next_attempt_at=NULL,
    updated_at=now(),updated_by=NULL,version=version+1 WHERE id=CAST(:id AS bigint) RETURNING id`,lease,transaction);
   // Sonuç.
   return proof.length?'done':'duplicate';
  // Transaction sonu.
  });
 // Hata: etki, kanıt ve 'done' geri alındı; deneme ayrı transaction'da kaydedilir.
 } catch(error) {
  // Hata kodu ve bekleme süresi (deneme alındığında artmıştı).
  const code=deliveryErrorCode(error), delay=retryDelaySeconds(claimed.attempts);
  // Yalnız kiralama hâlâ bu işleyicideyse; hak bittiyse 'dead', değilse ileri tarihli 'pending'.
  const [row]=await query(`UPDATE core.event_deliveries SET status=CASE WHEN attempts>=:maxAttempts THEN 'dead' ELSE 'pending' END,
   next_attempt_at=CASE WHEN attempts>=:maxAttempts THEN NULL ELSE now()+make_interval(secs=>:delay) END,
   lease_until=NULL,lease_token=NULL,last_error_code=:code,last_error_at=now(),updated_at=now(),updated_by=NULL,version=version+1
   WHERE id=CAST(:id AS bigint) AND lease_token=CAST(:token AS uuid) AND status='processing' RETURNING status`,{...lease,maxAttempts,delay,code});
  // Kiralama kaybedildiyse sonuç başkasınındır.
  return row?(row.status==='dead'?'dead':'retry'):'lost';
 // Hata dalı sonu.
 }
// processDelivery sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / outbox tüketici (tek teslimin işlenmesi).
 * Her teslim kendi transaction'ındadır (B08): teslim satırı FOR UPDATE ile kilitlenir ve lease_token doğrulanır →
 * processed_events'e (event_id, subscriber) eklenir → abonenin DB etkisi → 'done'. Bir adım hata verirse hepsi geri alınır.
 * Kanıt zaten varsa (elle yeniden deneme, süresi dolan kiralama, eşzamanlı işleyici) etki tekrarlanmaz, teslim 'done' olur.
 * Satır kilidi işleme boyunca tutulduğundan süresi dolan kiralama da bu sırada başka işleyiciye geçmez.
 * Hata: ayrı transaction'da deneme kaydı; yalnız hata kodu (OutboxHandlerError kodu, DB_<SQLSTATE> veya HANDLER_FAILED)
 * yazılır, ham mesaj yazılmaz. 30 sn'den başlayıp katlanan, en çok 1 saatlik beklemeyle yeniden denenir; maxAttempts
 * (varsayılan 8) denemeden sonra 'dead' olur. Dış gönderim (e-posta, e-belge) burada yapılmaz; external_deliveries ileride.
 */
