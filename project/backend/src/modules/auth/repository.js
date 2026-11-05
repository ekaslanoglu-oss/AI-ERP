// Ham SQL sorgusunun SELECT olarak satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Denetim izi yazıcısı (çağıranın transaction'ında).
import { appendAudit } from '../../core/audit/append.js';
// Auth modülünün tüm DB erişimi; SQL yalnız bu katmanda bulunur.
export function createAuthRepository(db, models) {
 // Parametreli sorgu yardımcısı: değerler :ad yer tutucularına güvenli şekilde konur, satırlar döner.
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 // Servisin kullandığı fonksiyonlar.
 return {
  // Verilen işi yeni bir transaction içinde çalıştırır.
  transaction:work=>db.transaction(work),
  // Giriş denemesi hakkı ayırır: son 15 dk'da sınır aşılmışsa false, değilse denemeyi kaydedip true.
  async reserveAttempt(subject,ip) {
   // Deneme kaydı giriş transaction'ından bağımsız kendi transaction'ında yapılır (başarısız giriş de sayılır).
   return db.transaction(async transaction=>{
    // Aynı hesap/IP için farklı API instance'ları da aynı DB kilidini alır.
    // Kilitler hep aynı sırada alınır (sort), böylece kilitlenme (deadlock) olmaz.
    for(const key of [subject,ip].sort())
     // Anahtarın özetine göre transaction sonuna kadar süren danışma kilidi.
     await query('SELECT pg_advisory_xact_lock(hashtextextended(:key,0))',{key},transaction);
    // Sayılan deneme = 'attempt' − 'success' (son 15 dk): başarısız ve henüz sonuçlanmamış denemeler sayılır,
    // başarılı giriş kendi denemesini düşürür (vardiya başında ortak IP'den giren tabletler sınırı doldurmaz).
    // Sonuçlanmamış deneme sayıldığı için eşzamanlı istek seli de sınıra takılır. Pencere sınırında bir başarılı
    // girişin denemesi pencereden önce düşebilir; sayaç en çok bir eksik sayar, GREATEST eksiye inmesini önler.
    const [row]=await query(`SELECT
     GREATEST(count(*) FILTER(WHERE subject_hash=:subject AND outcome='attempt')
      -count(*) FILTER(WHERE subject_hash=:subject AND outcome='success'),0)::int AS account_count,
     GREATEST(count(*) FILTER(WHERE ip_hash=:ip AND outcome='attempt')
      -count(*) FILTER(WHERE ip_hash=:ip AND outcome='success'),0)::int AS ip_count
     FROM system.login_attempts
     WHERE outcome IN ('attempt','success') AND occurred_at>now()-interval '15 minutes'
      AND (subject_hash=:subject OR ip_hash=:ip)`,{subject,ip},transaction);
    // Hesap başına 10, IP başına 50 başarısız/süren deneme sınırı aşıldıysa hak verilmez.
    if(row.account_count>=10 || row.ip_count>=50) return false;
    // Deneme kaydedilir (sayaçlar bunu sayar).
    await query(`INSERT INTO system.login_attempts(subject_hash,ip_hash,outcome) VALUES(:subject,:ip,'attempt') RETURNING id`,{subject,ip},transaction);
    // Deneme hakkı verildi.
    return true;
   // Transaction sonu.
   });
  // reserveAttempt sonu.
  },
  // Girişin sonucunu (success/failure) çağıranın transaction'ında kaydeder.
  async recordOutcome(subject,ip,outcome,transaction) {
   // Sonuç satırı eklenir.
   await query('INSERT INTO system.login_attempts(subject_hash,ip_hash,outcome) VALUES(:subject,:ip,:outcome) RETURNING id',{subject,ip,outcome},transaction);
  // recordOutcome sonu.
  },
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
 * reserveAttempt: hesap ve IP için danışma kilidi (sıralı alınır, deadlock olmaz) alıp son 15 dakikadaki başarısız ve
 * süren denemeleri sayar (attempt − success; başarılı giriş sınırı doldurmaz); sınır aşılmamışsa denemeyi kendi
 * transaction'ında kaydeder (giriş başarısız olsa da sayaç korunur).
 * current: oturum doğrulamasını tek bir atomik UPDATE ... RETURNING ile yapar; iptal, süre, boşta kalma, izin sürümü,
 * kullanıcı etkinliği ve kilit durumunu aynı anda denetler ve son görülme zamanını yeniler (yarış durumu yok).
 * access: etkin rollerden gelen izinleri her istekte DB'den okur. findUser/findUserById satırı FOR UPDATE ile kilitler.
 * changePassword: yeni özeti yazar, must_change_password'ü kaldırır ve işlemi yapan oturum dışındaki oturumları kapatır.
 */
