// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Denetim izi yazıcısı (çağıranın transaction'ında).
import { appendAudit } from '../../core/audit/append.js';
// Etkin transaction zorunluluğu (yazma fonksiyonları).
import { requireTransaction } from '../../core/transaction.js';
// Sırayı korumayan abone listesi boşsa kullanılan yer tutucu (abone adı ':' içeremez).
const NONE=':none';
// Teslim satırının ortak sütunları ve sıra koruması nedeniyle bekliyorsa önündeki teslimin kimliği.
const DELIVERY_COLUMNS=`d.id::text AS id,d.event_id::text AS event_id,d.subscriber,d.status,d.attempts,d.next_attempt_at,d.lease_until,
 d.last_error_code,d.last_error_at,d.processed_at,d.version,d.created_at,d.updated_at,
 e.event_name,e.schema_version,e.aggregate_type,e.aggregate_id,e.aggregate_version,e.occurred_at,
 (SELECT d2.id::text FROM core.outbox_events e2 JOIN core.event_deliveries d2 ON d2.event_id=e2.event_id AND d2.subscriber=d.subscriber
  WHERE d.status='pending' AND NOT (d.subscriber = ANY(ARRAY[:unordered]::text[]))
   AND e2.aggregate_type=e.aggregate_type AND e2.aggregate_id=e.aggregate_id
   AND (e2.aggregate_version,e2.id)<(e.aggregate_version,e.id) AND d2.status<>'done'
  ORDER BY e2.aggregate_version,e2.id LIMIT 1) AS blocked_by`;
// settings modülünün DB erişimi (şimdilik yalnız olay teslimleri).
export function createSettingsRepository(db) {
 // Parametreli sorgu yardımcısı.
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 // Yer tutuculu abone listesi.
 const names=list=>list.length?list:[NONE];
 // Repository fonksiyonları.
 return {
  // Verilen işi yeni bir transaction içinde çalıştırır.
  transaction:work=>db.transaction(work),
  // Süzgeçli teslim sayfası (en yeni önce); limit+1 satır okunur.
  async listDeliveries(filter,unordered,transaction) {
   // Koşullar ve parametreler.
   const where=['d.status=:status'],replacements={status:filter.status,limit:filter.limit+1,unordered:names(unordered)};
   // Abone süzgeci.
   if(filter.subscriber){where.push('d.subscriber=:subscriber');replacements.subscriber=filter.subscriber;}
   // Olay adı süzgeci.
   if(filter.eventName){where.push('e.event_name=:eventName');replacements.eventName=filter.eventName;}
   // Sayfa imleci.
   if(filter.beforeId){where.push('d.id<CAST(:beforeId AS bigint)');replacements.beforeId=filter.beforeId;}
   // Sayfa.
   return query(`SELECT ${DELIVERY_COLUMNS} FROM core.event_deliveries d JOIN core.outbox_events e ON e.event_id=d.event_id
    WHERE ${where.join(' AND ')} ORDER BY d.id DESC LIMIT :limit`,replacements,transaction);
  // listDeliveries sonu.
  },
  // Tek teslim, olay payload'ı ve aktör adıyla; lock verilirse teslim satırı kilitlenir.
  async getDelivery(id,unordered,transaction,{lock=false}={}) {
   // Kilitli okuma (yazma transaction'ında).
   if(lock){requireTransaction(transaction);await query('SELECT id FROM core.event_deliveries WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);}
   // Satır.
   const [row]=await query(`SELECT ${DELIVERY_COLUMNS},e.payload,e.correlation_id,e.actor_id::text AS actor_id,u.full_name AS actor_name
    FROM core.event_deliveries d JOIN core.outbox_events e ON e.event_id=d.event_id LEFT JOIN system.users u ON u.id=e.actor_id
    WHERE d.id=CAST(:id AS bigint)`,{id,unordered:names(unordered)},transaction);
   // Satır veya null.
   return row??null;
  // getDelivery sonu.
  },
  // 'dead' teslimi iyimser kilitle yeniden bekleyen yapar; deneme sayısı sıfırlanır. Sürüm/durum uymazsa null.
  async retryDelivery(id,version,actorId,transaction) {
   // Yazma: transaction zorunlu.
   requireTransaction(transaction);
   // Son hata kodu tarih için korunur.
   const [row]=await query(`UPDATE core.event_deliveries SET status='pending',attempts=0,next_attempt_at=now(),updated_at=now(),
    updated_by=CAST(:actorId AS bigint),version=version+1 WHERE id=CAST(:id AS bigint) AND version=:version AND status='dead' RETURNING id::text AS id,version`,
    {id,version,actorId},transaction);
   // Güncellenen satır veya null.
   return row??null;
  // retryDelivery sonu.
  },
  // Denetim izine kayıt ekler (iş transaction'ında).
  audit:(entry,transaction)=>appendAudit(transaction,entry),
 // Repository nesnesi sonu.
 };
// createSettingsRepository sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / repository (veri erişimi). SQL yalnız burada; tüm sorgular parametrelidir.
 * Teslim listesi core.event_deliveries + core.outbox_events birleşimidir; sıralama sabittir (id DESC), anahtar tabanlı
 * sayfalama (before_id) kullanılır. blocked_by: sıralı abonenin bekleyen teslimi, aynı nesnenin daha eski bir olayı
 * 'done' olmadığı için bekliyorsa önündeki teslimin kimliği (B10; ekranda "sıra bekliyor" olarak gösterilir).
 * retryDelivery yalnız 'dead' ve istemcinin gördüğü sürümdeki satırı değiştirir; payload/olay kaydı değişmez (salt-ekleme).
 */
