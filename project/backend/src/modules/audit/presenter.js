// Tarih nesnesini ISO metnine çevirir; diğer değerler aynen kalır.
const iso=value=>value instanceof Date?value.toISOString():value;
// API yanıtında denetim kaydı için yalnız izin verilen alanlar.
export function presentAuditLog(row) {
 // Kimlik, zaman, eylem, varlık, maskelenmiş önce/sonra, istek, neden.
 return {id:String(row.id),occurred_at:iso(row.occurred_at),action:row.action,entity_type:row.entity_type,entity_id:row.entity_id,
  // Değişiklik içeriği yazılırken maskelenmiştir.
  before:row.before??null,after:row.after??null,request_id:row.request_id,reason:row.reason??null,
  // Aktör: tür, kimlik ve ad (e-posta dönmez).
  actor:{kind:row.actor_kind,id:row.actor_id??null,name:row.actor_name??null}};
// presentAuditLog sonu.
}
// API yanıtında okuma kaydı için yalnız izin verilen alanlar.
export function presentAccessLog(row) {
 // Kimlik, zaman, kaynak, amaç ve okuyan kullanıcı (kimlik ve ad).
 return {id:String(row.id),occurred_at:iso(row.occurred_at),resource_type:row.resource_type,resource_id:row.resource_id,
  // Amaç ve okuyan.
  purpose:row.purpose??null,user:{id:row.user_id,name:row.user_name}};
// presentAccessLog sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: audit modülü / presenter (yanıt alan filtresi).
 * Mimari kural: "yanıt alan filtresi presenter". API'ye dönen denetim ve okuma kayıtlarının alanları yalnız burada
 * belirlenir (izin listesi). Yeni bir DB sütunu eklense bile burada eklenmedikçe istemciye sızmaz. Kişi bilgisi olarak
 * yalnız kimlik ve ad döner; ID'ler BIGINT hassasiyeti için string'tir, zamanlar ISO metnidir.
 */
