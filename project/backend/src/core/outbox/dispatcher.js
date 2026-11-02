// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Varsayılanlar: toplu alma, kiralama süresi ve en çok deneme.
export const OUTBOX_DEFAULTS=Object.freeze({batchSize:10,leaseSeconds:60,maxAttempts:8});
// Hiçbir abone adıyla eşleşmeyen yer tutucu (boş dizi parametresi yerine; abone adı ':' içeremez).
const NONE=':none';
// Kiralaması dolmuş ve deneme hakkı bitmiş teslimleri 'dead' yapar; etkilenen kimlikleri döndürür.
export async function expireExhaustedLeases(db,{maxAttempts=OUTBOX_DEFAULTS.maxAttempts}={}) {
 // Başka işleyicinin kilitlediği satır atlanır; satır kilidi işleme sürerken tutulur.
 const rows=await db.query(`UPDATE core.event_deliveries SET status='dead',lease_until=NULL,lease_token=NULL,next_attempt_at=NULL,
  last_error_code='LEASE_EXPIRED',last_error_at=now(),updated_at=now(),updated_by=NULL,version=version+1
  WHERE id IN (SELECT id FROM core.event_deliveries WHERE status='processing' AND lease_until<now() AND attempts>=:maxAttempts
   ORDER BY id FOR UPDATE SKIP LOCKED) RETURNING id::text AS id`,{type:QueryTypes.SELECT,replacements:{maxAttempts}});
 // Kimlikler.
 return rows.map(row=>row.id);
// expireExhaustedLeases sonu.
}
// Zamanı gelmiş bekleyen veya kiralaması dolmuş teslimleri kiralar (processing) ve döndürür.
export async function claimDeliveries(db,{batchSize=OUTBOX_DEFAULTS.batchSize,leaseSeconds=OUTBOX_DEFAULTS.leaseSeconds,unordered=[]}={}) {
 // Sınırlar (programlama hatasına karşı).
 if(!Number.isInteger(batchSize) || batchSize<1 || batchSize>100 || !Number.isInteger(leaseSeconds) || leaseSeconds<5 || leaseSeconds>3600) throw new TypeError('Outbox alma ayarı geçersiz.');
 // Tek ifade: aday seçimi (SKIP LOCKED) + kiralama. Satırlar ayrı ayrı açıklanmıştır:
 return db.query(`WITH candidates AS (
  SELECT d.id FROM core.event_deliveries d JOIN core.outbox_events e ON e.event_id=d.event_id
  WHERE ((d.status='pending' AND d.next_attempt_at<=now()) OR (d.status='processing' AND d.lease_until<now()))
   AND (d.subscriber = ANY(ARRAY[:unordered]::text[]) OR NOT EXISTS (
    SELECT 1 FROM core.outbox_events e2 JOIN core.event_deliveries d2 ON d2.event_id=e2.event_id AND d2.subscriber=d.subscriber
    WHERE e2.aggregate_type=e.aggregate_type AND e2.aggregate_id=e.aggregate_id
     AND (e2.aggregate_version,e2.id)<(e.aggregate_version,e.id) AND d2.status<>'done'))
  ORDER BY d.id LIMIT :batchSize FOR UPDATE OF d SKIP LOCKED
 )
 UPDATE core.event_deliveries d SET status='processing',attempts=d.attempts+1,lease_until=now()+make_interval(secs=>:leaseSeconds),
  lease_token=gen_random_uuid(),next_attempt_at=NULL,updated_at=now(),updated_by=NULL,version=d.version+1
 FROM candidates c WHERE d.id=c.id
 RETURNING d.id::text AS id,d.event_id::text AS event_id,d.subscriber,d.attempts,d.lease_token::text AS lease_token`,
  // Sırayı korumayan aboneler; liste boşsa yer tutucu.
  {type:QueryTypes.SELECT,replacements:{batchSize,leaseSeconds,unordered:unordered.length?unordered:[NONE]}});
// claimDeliveries sonu.
}
// İşlenmeden bırakılan kiralamaları geri verir (kapanış): deneme sayılmaz, hemen yeniden alınabilir.
export async function releaseDeliveries(db,claimed) {
 // Boş listede sorgu yok.
 if(!claimed.length) return 0;
 // Yalnız hâlâ bu kiralamaya sahip satırlar (lease_token eşleşmesi).
 const rows=await db.query(`UPDATE core.event_deliveries d SET status='pending',attempts=GREATEST(d.attempts-1,0),lease_until=NULL,lease_token=NULL,
  next_attempt_at=now(),updated_at=now(),updated_by=NULL,version=d.version+1
  FROM unnest(ARRAY[:ids]::bigint[],ARRAY[:tokens]::uuid[]) AS r(id,token)
  WHERE d.id=r.id AND d.lease_token=r.token AND d.status='processing' RETURNING d.id`,
  // Kimlik ve belirteç listeleri aynı sırada.
  {type:QueryTypes.SELECT,replacements:{ids:claimed.map(item=>item.id),tokens:claimed.map(item=>item.lease_token)}});
 // Geri verilen sayı.
 return rows.length;
// releaseDeliveries sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / outbox teslim alıcı (dispatcher). Redis/BullMQ yok; kuyruk PostgreSQL'dir.
 * claimDeliveries: zamanı gelmiş 'pending' veya kiralaması dolmuş 'processing' satırları FOR UPDATE SKIP LOCKED ile seçer,
 * deneme sayısını artırır ve yeni lease_token ile kiralar. Birden çok işleyici aynı anda çalışsa da bir satırı yalnız biri alır.
 * Deneme, alındığında sayılır: işleme sırasında çöken süreç de bir deneme harcar (zehirli olay sonsuz döngü yaratmaz).
 * Sıra koruması (B10): sıralı abone için aynı nesnenin (aggregate_type + aggregate_id) daha eski sürümlü — eşitse daha önce
 * yazılmış — olayının teslimi 'done' değilse yenisi alınmaz. Eski teslim 'dead' ise yenisi bekler; ekran bunu gösterir.
 * expireExhaustedLeases: deneme hakkı bitmiş ve kiralaması dolmuş teslim 'dead' (LEASE_EXPIRED) olur.
 * releaseDeliveries: kapanışta alınıp işlenmemiş teslimleri, denemeyi geri alarak bırakır.
 * Zamanlar DB saatinden (now()) gelir; uygulama sunucusunun saati kullanılmaz.
 */
