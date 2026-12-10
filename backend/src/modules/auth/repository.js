// Ham SQL sorgusunun SELECT olarak satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Denetim izi yazıcısı (çağıranın transaction'ında).
import { appendAudit } from '../../core/audit/append.js';
// Deneme sınırı (system.login_attempts) ve giriş sınırları.
import { createAttemptGuard,LOGIN_LIMITS } from './attempts.js';
// Auth modülünün tüm DB erişimi; SQL yalnız bu katmanda bulunur.
export function createAuthRepository(db, models) {
 // Parametreli sorgu yardımcısı: değerler :ad yer tutucularına güvenli şekilde konur, satırlar döner.
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 // Giriş ve parola değiştirme denemelerinin sayacı.
 const attempts=createAttemptGuard(db);
 // Servisin kullandığı fonksiyonlar.
 return {
  // Verilen işi yeni bir transaction içinde çalıştırır.
  transaction:work=>db.transaction(work),
  // Deneme hakkı ayırır (auth/attempts.js): sınır dolmuşsa false, değilse denemeyi kendi transaction'ında kaydedip true.
  // limits verilmezse giriş sınırları (aynı hesap+IP 10, hesap 100, IP 50) uygulanır.
  reserveAttempt:(subject,ip,limits=LOGIN_LIMITS)=>attempts.reserve(subject,ip,limits),
  // Denemenin sonucunu (success/failure) çağıranın transaction'ında kaydeder.
  recordOutcome:(subject,ip,outcome,transaction)=>attempts.record(subject,ip,outcome,transaction),
  // Parola doğrulaması için kullanıcıyı özetiyle kilitsiz ve transaction'sız okur (yavaş scrypt sırasında bağlantı/kilit tutulmaz).
  findCredentials:email=>models.User.scope('withCredentials').findOne({where:{email}}),
  // Oturumdaki kullanıcının özetini kilitsiz okur (parola değiştirmede mevcut parola doğrulaması için).
  findCredentialsById:id=>models.User.scope('withCredentials').findOne({where:{id}}),
  // Kullanıcıyı parola özetiyle birlikte bulur ve satırı kilitler (eşzamanlı girişler sıraya girer).
  findUser:(email,transaction)=>models.User.scope('withCredentials').findOne({where:{email},transaction,lock:transaction.LOCK.UPDATE}),
  // Oturumdaki kullanıcıyı parola özetiyle bulur ve satırı kilitler (eşzamanlı parola değişiklikleri sıraya girer).
  findUserById:(id,transaction)=>models.User.scope('withCredentials').findOne({where:{id},transaction,lock:transaction.LOCK.UPDATE}),
  // Kullanıcının kendi parolasını değiştirir; bu oturum dışındaki açık oturumları kapatır.
  async changePassword(userId,passwordHash,keepSessionId,transaction) {
   // Yeni özet yazılır, zorunlu değişiklik bayrağı kalkar, sürüm artar. Satırlar: (1) alanlar, (2) koşul, (3) dönüş.
   const [user]=await query(`UPDATE system.users SET password_hash=:passwordHash,must_change_password=false,version=version+1,
    updated_at=now(),updated_by=:userId WHERE id=CAST(:userId AS bigint) AND active=true RETURNING id::text AS id,version`,{userId,passwordHash},transaction);
   // Kullanıcı arada pasife alındıysa hiçbir şey değişmez.
   if(!user) return null;
   // Diğer açık oturumlar kapatılır (parola başka cihazda biliniyorsa o oturum düşer). Bu oturum açık kalır.
   const revoked=await query(`UPDATE system.sessions SET revoked_at=now(),updated_at=now()
    WHERE user_id=CAST(:userId AS bigint) AND revoked_at IS NULL AND id<>CAST(:keepSessionId AS bigint) RETURNING id::text AS id`,{userId,keepSessionId},transaction);
   // Yeni sürüm ve kapatılan oturum sayısı.
   return {version:user.version,revokedSessions:revoked.length};
  // changePassword sonu.
  },
  // Yeni oturum kaydı oluşturur.
  async createSession(user,hash,transaction) {
   // Belirteç özeti, kullanıcının o anki izin sürümü, 8 saat sonra bitiş ve şimdiki son görülme zamanı yazılır.
   return models.Session.create({user_id:user.id,token_hash:hash,permission_version:user.permission_version,
    // Bitiş: şimdi + 8 saat; son görülme: şimdi.
    expires_at:new Date(Date.now()+8*60*60*1000),last_seen_at:new Date()}, {transaction});
  // createSession sonu.
  },
  // Belirteç özetine ait geçerli oturumu bulur, son görülme zamanını yeniler ve kullanıcıyı döndürür.
  async current(hash,transaction) {
   // UPDATE koşulu iptal/süre/izin sürümü ve pasif kullanıcıyı tek SQL'de denetler.
   // Sorgu satırları: (1) son görülme ve güncelleme zamanını şimdi yap,
   // (2) kullanıcı tablosuyla birleştir, belirteç özeti eşleşsin,
   // (3) oturum iptal edilmemiş ve süresi dolmamış olsun,
   // (4) son 30 dakika içinde etkinlik olmuş olsun (boşta kalma sınırı),
   // (5) izin sürümü değişmemiş ve kullanıcı etkin olsun,
   // (6) kullanıcı kilitli olmasın,
   // (7) oturum ID'si ile kullanıcı bilgilerini (zorunlu parola değişikliği bayrağı dahil) döndür.
   const rows=await query(`UPDATE system.sessions s SET last_seen_at=now(),updated_at=now()
    FROM system.users u WHERE s.token_hash=:hash AND u.id=s.user_id
    AND s.revoked_at IS NULL AND s.expires_at>now()
    AND s.last_seen_at>now()-interval '30 minutes'
    AND s.permission_version=u.permission_version AND u.active=true
    AND (u.locked_until IS NULL OR u.locked_until<=now())
    RETURNING s.id::text AS session_id,u.id::text AS id,u.email,u.full_name,u.permission_version,u.must_change_password`,{hash},transaction);
   // Satır yoksa oturum geçersiz: null.
   return rows[0]??null;
  // current sonu.
  },
  // Kullanıcının etkin rollerini ve bu rollerden gelen izinleri döndürür.
  async access(userId,transaction) {
   // Roller: kullanıcıya atanmış ve etkin olan rollerin kodları, alfabetik.
   const roles=await query(`SELECT r.code FROM system.roles r JOIN system.user_roles ur ON ur.role_id=r.id
    WHERE ur.user_id=:userId AND r.active=true ORDER BY r.code`,{userId},transaction);
   // İzinler: etkin rollerin izin kodları, tekrarsız ve alfabetik
   // (izin → rol-izin → rol → kullanıcı-rol zinciriyle birleştirilir).
   const permissions=await query(`SELECT DISTINCT p.code FROM system.permissions p
    JOIN system.role_permissions rp ON rp.permission_id=p.id JOIN system.roles r ON r.id=rp.role_id
    JOIN system.user_roles ur ON ur.role_id=r.id WHERE ur.user_id=:userId AND r.active=true ORDER BY p.code`,{userId},transaction);
   // Yalnız kod listeleri döner.
   return {roles:roles.map(x=>x.code),permissions:permissions.map(x=>x.code)};
  // access sonu.
  },
  // Oturumu iptal eder; zaten iptalse dokunmaz ve null döner (tekrar çağırmak güvenli, ikinci audit üretmez).
  async revoke(hash,transaction) {
   // Yalnız henüz iptal edilmemiş oturum güncellenir; ilk iptal zamanı korunur.
   const rows=await query(`UPDATE system.sessions SET revoked_at=now(),updated_at=now() WHERE token_hash=:hash AND revoked_at IS NULL
    RETURNING id::text AS id,user_id::text AS user_id,revoked_at`,{hash},transaction);
   // Yeni iptal edilen oturum veya null.
   return rows[0]??null;
  // revoke sonu.
  },
  // Denetim izine kayıt ekler (iş transaction'ında).
  audit:(entry,transaction)=>appendAudit(transaction,entry),
  // Tüm izinlerin kod ve açıklamalarını alfabetik döndürür.
  async permissionCatalog(transaction) {
   // İzin tablosu okunur.
   return query('SELECT code,description FROM system.permissions ORDER BY code',{},transaction);
  // permissionCatalog sonu.
  },
 // Repository nesnesi sonu.
 };
// createAuthRepository sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / repository (veri erişimi).
 * Mimari kural: "SQL repository". Auth'un tüm SQL'i ve model çağrıları yalnız buradadır; servis SQL bilmez.
 * Tüm sorgular parametrelidir (:ad yer tutucuları); SQL enjeksiyonu mümkün değildir.
 * reserveAttempt/recordOutcome: deneme sınırı auth/attempts.js'tedir (hesap+IP çifti, hesap ve IP ayrı sınırlar; danışma kilidi;
 * attempt − success sayımı). Deneme kendi transaction'ında kaydedilir (giriş başarısız olsa da sayaç korunur).
 * findCredentials/findCredentialsById: parola doğrulaması için kilitsiz okuma; scrypt hesabı transaction dışında yapılır.
 * current: oturum doğrulamasını tek bir atomik UPDATE ... RETURNING ile yapar; iptal, süre, boşta kalma, izin sürümü,
 * kullanıcı etkinliği ve kilit durumunu aynı anda denetler ve son görülme zamanını yeniler (yarış durumu yok).
 * access: etkin rollerden gelen izinleri her istekte DB'den okur. findUser/findUserById satırı FOR UPDATE ile kilitler.
 * changePassword: yeni özeti yazar, must_change_password'ü kaldırır ve işlemi yapan oturum dışındaki oturumları kapatır.
 */
