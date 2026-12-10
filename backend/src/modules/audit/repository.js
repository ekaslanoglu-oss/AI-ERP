// Ham SQL sorgusunun SELECT olarak satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Audit modülünün tüm DB okuması; SQL yalnız bu katmanda bulunur.
export function createAuditRepository(db) {
 // Parametreli sorgu yardımcısı: değerler :ad yer tutucularına güvenli şekilde konur, satırlar döner.
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 // Ortak süzgeç koşulları; koşul metinleri sabittir, değerler parametre olarak gider.
 function conditions(alias,filter,fields) {
  // Koşul listesi ve parametreler (bir fazla satır: sonraki sayfa var mı?).
  const where=[],replacements={limit:filter.limit+1};
  // Alan eşitlik süzgeçleri: [süzgeç adı, sütun, tip dönüşümü].
  for(const [name,column,cast] of fields) if(filter[name]!==null) {
   // Sabit koşul metni; değer :ad ile gider.
   where.push(cast?`${alias}.${column}=CAST(:${name} AS ${cast})`:`${alias}.${column}=:${name}`); replacements[name]=filter[name];
  // Döngü sonu.
  }
  // Zaman aralığı başlangıcı.
  if(filter.from){where.push(`${alias}.occurred_at>=CAST(:from AS timestamptz)`);replacements.from=filter.from;}
  // Zaman aralığı bitişi.
  if(filter.to){where.push(`${alias}.occurred_at<=CAST(:to AS timestamptz)`);replacements.to=filter.to;}
  // Önceki sayfanın son kaydından eskiler (anahtar tabanlı sayfalama).
  if(filter.beforeId){where.push(`${alias}.id<CAST(:beforeId AS bigint)`);replacements.beforeId=filter.beforeId;}
  // WHERE metni ve parametreler.
  return {sql:where.length?'WHERE '+where.join(' AND '):'',replacements};
 // conditions sonu.
 }
 // Denetim kaydı sütunları; aktörün yalnız adı birleştirilir (e-posta dönmez).
 const auditColumns=`a.id::text AS id,a.occurred_at,a.action,a.entity_type,a.entity_id,a.before,a.after,a.request_id,a.reason,
  a.actor_kind,a.actor_id::text AS actor_id,u.full_name AS actor_name`;
 // Okuma kaydı sütunları; okuyanın yalnız adı birleştirilir.
 const accessColumns=`l.id::text AS id,l.occurred_at,l.resource_type,l.resource_id,l.purpose,l.user_id::text AS user_id,u.full_name AS user_name`;
 // Servisin kullandığı fonksiyonlar.
 return {
  // Verilen işi yeni bir transaction içinde çalıştırır.
  transaction:work=>db.transaction(work),
  // Süzgeçlere uyan denetim kayıtları, en yeni önce; limit+1 satır döner.
  async listAuditLogs(filter,transaction) {
   // Eşitlik süzgeçleri: varlık tipi/kimliği, aktör, eylem.
   const {sql,replacements}=conditions('a',filter,[['entityType','entity_type'],['entityId','entity_id'],['actorId','actor_id','bigint'],['action','action']]);
   // Sorgu: (1) sütunlar, (2) aktör adı için kullanıcı tablosu, (3) koşullar, (4) en yeni önce ve sınır.
   return query(`SELECT ${auditColumns} FROM core.audit_logs a LEFT JOIN system.users u ON u.id=a.actor_id
    ${sql} ORDER BY a.id DESC LIMIT :limit`,replacements,transaction);
  // listAuditLogs sonu.
  },
  // Tek denetim kaydı veya null.
  async getAuditLog(id,transaction) {
   // Kimliğe göre okunur.
   const rows=await query(`SELECT ${auditColumns} FROM core.audit_logs a LEFT JOIN system.users u ON u.id=a.actor_id
    WHERE a.id=CAST(:id AS bigint)`,{id},transaction);
   // Bulunamazsa null.
   return rows[0]??null;
  // getAuditLog sonu.
  },
  // Süzgeçlere uyan okuma kayıtları, en yeni önce; limit+1 satır döner.
  async listAccessLogs(filter,transaction) {
   // Eşitlik süzgeçleri: kaynak tipi/kimliği ve okuyan kullanıcı.
   const {sql,replacements}=conditions('l',filter,[['resourceType','resource_type'],['resourceId','resource_id'],['userId','user_id','bigint']]);
   // Sorgu: (1) sütunlar, (2) okuyan adı için kullanıcı tablosu, (3) koşullar, (4) en yeni önce ve sınır.
   return query(`SELECT ${accessColumns} FROM core.access_logs l JOIN system.users u ON u.id=l.user_id
    ${sql} ORDER BY l.id DESC LIMIT :limit`,replacements,transaction);
  // listAccessLogs sonu.
  },
  // Tek okuma kaydı veya null.
  async getAccessLog(id,transaction) {
   // Kimliğe göre okunur.
   const rows=await query(`SELECT ${accessColumns} FROM core.access_logs l JOIN system.users u ON u.id=l.user_id
    WHERE l.id=CAST(:id AS bigint)`,{id},transaction);
   // Bulunamazsa null.
   return rows[0]??null;
  // getAccessLog sonu.
  },
 // Repository nesnesi sonu.
 };
// createAuditRepository sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: audit modülü / repository (veri erişimi; yalnız okuma).
 * Mimari kural: "SQL repository". Denetim kayıtlarını okuyan bütün SQL buradadır. Koşul metinleri koddaki sabit
 * listeden üretilir; kullanıcıdan gelen değerler yalnız :ad parametresi olarak gider (SQL enjeksiyonu yok).
 * Sıralama sabittir (id azalan); sayfalama anahtar tabanlıdır (before_id), büyük tabloda OFFSET taraması yapılmaz.
 * Yazma fonksiyonu yoktur: kayıtlar yalnız src/core/audit/append.js ile iş transaction'larında eklenir; güncelleme ve
 * silme hiçbir katmanda sunulmaz. Aktör/okuyan için yalnız ad birleştirilir; e-posta gibi kişisel alanlar dönmez.
 */
