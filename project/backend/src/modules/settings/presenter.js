// Tarihleri ISO metnine çevirir.
const iso=value=>value instanceof Date?value.toISOString():value??null;
// Teslimi API yanıtına uygun alanlarla döndürür; ayrıntıda olay payload'ı ve aktör de bulunur.
export function presentDelivery(row) {
 // Teslim alanları.
 const item={id:String(row.id),subscriber:row.subscriber,status:row.status,attempts:row.attempts,next_attempt_at:iso(row.next_attempt_at),
  // Kiralama bitişi (processing), son hata ve işlenme zamanı.
  lease_until:iso(row.lease_until),last_error_code:row.last_error_code??null,last_error_at:iso(row.last_error_at),processed_at:iso(row.processed_at),
  // Sıra koruması nedeniyle bekliyorsa önündeki teslim.
  blocked_by:row.blocked_by??null,version:row.version,created_at:iso(row.created_at),updated_at:iso(row.updated_at),
  // Olay özeti.
  event:{id:row.event_id,name:row.event_name,schema_version:row.schema_version,aggregate_type:row.aggregate_type,aggregate_id:row.aggregate_id,
   aggregate_version:row.aggregate_version,occurred_at:iso(row.occurred_at)}};
 // Ayrıntı okumasında payload, istek kimliği ve aktör eklenir.
 if(row.payload!==undefined) Object.assign(item.event,{payload:row.payload,correlation_id:row.correlation_id,
  actor:row.actor_id?{id:row.actor_id,name:row.actor_name??null}:null});
 // Yanıt nesnesi.
 return item;
// presentDelivery sonu.
}
// Sayfalı liste yanıtı: limit+1 okunan satırdan sonraki sayfa imleci.
export function presentDeliveryPage(rows,limit) {
 // Sayfa ve imleç.
 return {items:rows.slice(0,limit).map(presentDelivery),next_before_id:rows.length>limit?String(rows[limit-1].id):null};
// presentDeliveryPage sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / presenter (yanıt alan filtresi). Yanıta yalnız burada sayılan alanlar girer.
 * lease_token (kiralama sahibi belirteci) hiçbir yanıtta yoktur. Payload yalnız ayrıntı ucunda döner; appendEvent hassas
 * anahtarlı payload'ı zaten reddeder. BIGINT kimlikler string, zamanlar ISO metnidir.
 */
