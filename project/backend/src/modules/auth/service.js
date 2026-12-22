// SHA-256 özet, HMAC ve kriptografik rastgele bayt üretimi.
import { createHash, createHmac, randomBytes } from 'node:crypto';
// Parola doğrulama (sabit süreli) ve özetleme.
import { verifyPassword, hashPassword } from './password.js';
// Giriş ve parola değiştirme gövdesi doğrulama.
import { loginInput, passwordChangeInput } from './schemas.js';
// HTTP kodlu hata sınıfı.
import { AuthError } from './errors.js';
// Giriş sınırı için IP grubu (IPv6 → /64).
import { ipBucket } from '../../core/proxy-signature.js';
// Parola değiştirme deneme sınırları (giriş sınırları repository'de varsayılandır).
import { PASSWORD_CHANGE_LIMITS } from './attempts.js';
// Oturum belirtecinin DB'de saklanan SHA-256 özeti (belirtecin kendisi saklanmaz).
export const tokenHash=token=>createHash('sha256').update(token).digest('hex');
// Auth iş kurallarını içeren servis.
export function createAuthService(repository,secret) {
 // E-posta ve IP'yi gizli anahtarlı HMAC ile özetler; deneme kayıtlarında kişisel veri düz tutulmaz.
 const subjectHash=value=>createHmac('sha256',secret).update(value).digest('hex');
 // Servis fonksiyonları.
 return {
  // Giriş: hız sınırı, parola doğrulama, oturum oluşturma ve denetim izi.
  async login(body,ip,oldToken,requestId) {
   // Gövde doğrulanır.
   const {email,password}=loginInput(body);
   // Hesap ve IP grubu için ayrı önekli özetler (IPv6 kullanıcı aynı /64 blokta adres değiştirerek sınırı aşamaz).
   const subject=subjectHash('email:'+email), address=subjectHash('ip:'+ipBucket(ip));
   // Deneme hakkı yoksa 429 Çok Fazla İstek.
   if(!await repository.reserveAttempt(subject,address)) throw new AuthError(429,'TOO_MANY_ATTEMPTS');
   // Parola transaction ve satır kilidi DIŞINDA doğrulanır: yavaş scrypt hesabı sırasında DB bağlantısı tutulmaz
   // (5 bağlantılık havuz birkaç eşzamanlı giriş denemesiyle dolup bütün API'yi bekletmesin). Kullanıcı yoksa sahte özetle aynı süre.
   const candidate=await repository.findCredentials(email);
   const valid=await verifyPassword(password,candidate?.password_hash);
   // Oturum oluşturma tek kısa transaction'da.
   const result=await repository.transaction(async transaction=>{
    // Kullanıcı satırı kilitlenerek yeniden okunur (yoksa undefined).
    const user=await repository.findUser(email,transaction);
    // Doğrulanan özet hâlâ geçerli olmalı: arada parola değiştiyse (veya hesap yeniden oluşturulduysa) eski doğrulama kullanılmaz.
    const current=valid && user && candidate && String(user.id)===String(candidate.id) && user.password_hash===candidate.password_hash;
    // Parola yanlış/eskimiş, hesap pasif veya kilitliyse:
    if(!current || !user.active || (user.locked_until && user.locked_until>new Date())) {
     // Başarısız sonuç kaydedilir.
     await repository.recordOutcome(subject,address,'failure',transaction);
     // Null dönülür; hangi nedenle başarısız olduğu istemciye söylenmez.
     return null; // Hata transaction dışından atılır: deneme kaydı korunur.
    // Başarısız giriş dalı sonu.
    }
    // 32 baytlık rastgele yeni belirteç (64 onaltılık karakter).
    const token=randomBytes(32).toString('hex');
    // Tarayıcıda eski oturum çerezi varsa o oturum iptal edilir (oturum sabitleme koruması).
    const replaced=oldToken?await repository.revoke(tokenHash(oldToken),transaction):null;
    // Gerçekten iptal edilen eski oturum denetim izine yazılır.
    if(replaced) await repository.audit({action:'auth.session.revoked',entityType:'system.sessions',entityId:replaced.id,actorId:user.id,
     // İstek kimliği, neden ve iptal zamanı.
     requestId,reason:'Yeni giriş eski oturumu kapattı',after:{user_id:replaced.user_id,revoked_at:replaced.revoked_at}},transaction);
    // Yeni oturum belirteç özetiyle kaydedilir.
    const session=await repository.createSession(user,tokenHash(token),transaction);
    // Başarılı giriş denetim izine yazılır; belirteç ve özeti yazılmaz.
    await repository.audit({action:'auth.session.created',entityType:'system.sessions',entityId:session.id,actorId:user.id,requestId,
     // Oturumun sahibi, bitiş zamanı ve izin sürümü.
     after:{user_id:String(user.id),expires_at:session.expires_at,permission_version:session.permission_version}},transaction);
    // Başarılı sonuç kaydedilir.
    await repository.recordOutcome(subject,address,'success',transaction);
    // Kullanıcının rolleri ve izinleri okunur.
    const access=await repository.access(user.id,transaction);
    // Belirteç (çereze yazılacak) ve kullanıcı bilgisi (zorunlu parola değişikliği bayrağı dahil) döner.
    return {token,user:{id:user.id,email:user.email,full_name:user.full_name,must_change_password:user.must_change_password,...access}};
   // Transaction sonu (COMMIT).
   });
   // Başarısız girişte tek tip hata: 401 INVALID_CREDENTIALS.
   if(!result) throw new AuthError(401,'INVALID_CREDENTIALS');
   // Başarılı sonuç döner.
   return result;
  // login sonu.
  },
  // Belirtece ait geçerli oturumun kullanıcısını, rollerini ve izinlerini döndürür.
  async authenticate(token) {
   // Belirteç yoksa veya biçimi yanlışsa DB'ye gitmeden 401.
   if(!token || !/^[a-f0-9]{64}$/.test(token)) throw new AuthError(401,'SESSION_REQUIRED');
   // Oturum kontrolü ve izin okuma tek transaction'da.
   return repository.transaction(async transaction=>{
    // Geçerli oturum bulunur ve son görülme yenilenir.
    const user=await repository.current(tokenHash(token),transaction);
    // Oturum yok/süresi dolmuş/iptal/izinler değişmişse 401.
    if(!user) throw new AuthError(401,'SESSION_EXPIRED');
    // Kullanıcı bilgisi + güncel roller ve izinler.
    return {...user,...await repository.access(user.id,transaction)};
   // Transaction sonu.
   });
  // authenticate sonu.
  },
  // Çıkış: belirteç geçerli biçimdeyse oturumu iptal eder; değilse sessizce bir şey yapmaz.
  async logout(token,requestId) {
   // Biçimi geçersiz belirteçte DB'ye gidilmez.
   if(!token || !/^[a-f0-9]{64}$/.test(token)) return;
   // İptal ve denetim izi aynı transaction'da.
   await repository.transaction(async transaction=>{
    // Oturum iptal edilir; zaten iptalse null döner.
    const revoked=await repository.revoke(tokenHash(token),transaction);
    // Yalnız yeni iptal edilen oturum yazılır (tekrar çıkış ikinci kayıt üretmez).
    if(revoked) await repository.audit({action:'auth.session.revoked',entityType:'system.sessions',entityId:revoked.id,actorId:revoked.user_id,
     // İstek kimliği, neden ve iptal zamanı.
     requestId,reason:'Çıkış',after:{user_id:revoked.user_id,revoked_at:revoked.revoked_at}},transaction);
   // Transaction sonu.
   });
  // logout sonu.
  },
  // Oturumdaki kullanıcının kendi parolasını değiştirmesi (geçici parolayı değiştirme zorunluluğu dahil).
  async confirmRecovery(auth,password,ip,requestId,jobId) {
   if(typeof password!=='string'||!password.length||Buffer.byteLength(password)>512)throw new AuthError(400,'INVALID_INPUT');
   const subject=subjectHash('recovery:'+auth.id),address=subjectHash('ip:'+ipBucket(ip));
   if(!await repository.reserveAttempt(subject,address,PASSWORD_CHANGE_LIMITS))throw new AuthError(429,'TOO_MANY_ATTEMPTS');
   const candidate=await repository.findCredentialsById(auth.id);
   const valid=await verifyPassword(password,candidate?.password_hash);
   const result=await repository.transaction(async transaction=>{
    const user=await repository.findUserById(auth.id,transaction);
    const access=user?.active?await repository.access(auth.id,transaction):null;
    const allowed=Boolean(valid&&candidate&&user?.active&&user.password_hash===candidate.password_hash&&user.must_change_password===false&&(!user.locked_until||new Date(user.locked_until)<=new Date())&&access?.roles.includes('system_admin')&&access?.permissions.includes('backups.recovery.execute')&&access?.permissions.includes('audit.audit-logs.read'));
    await repository.recordOutcome(subject,address,allowed?'success':'failure',transaction);
    await repository.audit({action:allowed?'backup.recovery.authorized':'backup.recovery.denied',entityType:'system.users',entityId:auth.id,actorId:auth.id,requestId,after:{jobId}},transaction);
    return allowed;
   });
   if(!result)throw new AuthError(422,'CURRENT_PASSWORD_INVALID');
  },
  async changePassword(auth,body,ip,requestId) {
   // Gövde doğrulanır (biçim 400, kural 422).
   const {currentPassword,newPassword}=passwordChangeInput(body);
   // Deneme sınırı girişle aynı tabloda, ayrı önekli hesap özetiyle tutulur (mevcut parola tahminine karşı; hesap başına 10).
   const subject=subjectHash('password:'+auth.id), address=subjectHash('ip:'+ipBucket(ip));
   // Hak yoksa 429.
   if(!await repository.reserveAttempt(subject,address,PASSWORD_CHANGE_LIMITS)) throw new AuthError(429,'TOO_MANY_ATTEMPTS');
   // Mevcut parola ve yeni özet transaction DIŞINDA hesaplanır (yavaş scrypt sırasında bağlantı ve satır kilidi tutulmaz).
   // Mevcut parola yanlışsa yeni özet hiç hesaplanmaz.
   const candidate=await repository.findCredentialsById(auth.id);
   const valid=await verifyPassword(currentPassword,candidate?.password_hash);
   const passwordHash=valid?await hashPassword(newPassword):null;
   // Güncelleme, oturum kapatma ve audit tek kısa transaction'da.
   const result=await repository.transaction(async transaction=>{
    // Kullanıcı satırı kilitlenerek yeniden okunur.
    const user=await repository.findUserById(auth.id,transaction);
    // Kullanıcı yok/pasifse oturum geçersiz sayılır.
    if(!user || !user.active) return {status:'session'};
    // Mevcut parola yanlışsa veya doğrulamadan sonra değiştiyse (eşzamanlı başka değişiklik) geçersiz sayılır.
    if(!valid || !candidate || user.password_hash!==candidate.password_hash) {
     // Başarısız deneme kaydedilir; hata transaction dışında atılır ki kayıt kalsın.
     await repository.recordOutcome(subject,address,'failure',transaction); return {status:'invalid'};
    // Yanlış parola dalı sonu.
    }
    // Özet yazılır, bayrak kalkar, diğer oturumlar kapanır.
    const changed=await repository.changePassword(auth.id,passwordHash,auth.session_id,transaction);
    // Arada pasife alınmışsa oturum geçersiz.
    if(!changed) return {status:'session'};
    // Denetim izi: özet veya parola yazılmaz; yalnız sonuç.
    await repository.audit({action:'auth.password.changed',entityType:'system.users',entityId:auth.id,actorId:auth.id,requestId,
     // Önceki ve sonraki bayrak (anahtar adı 'password' içermez; içerseydi audit maskeleyicisi değeri gizlerdi), kapatılan oturum sayısı.
     before:{change_on_next_login:Boolean(user.must_change_password)},after:{change_on_next_login:false,version:changed.version,other_sessions_revoked:changed.revokedSessions}},transaction);
    // Başarılı sonuç kaydedilir.
    await repository.recordOutcome(subject,address,'success',transaction);
    // Başarılı.
    return {status:'ok'};
   // Transaction sonu.
   });
   // Oturum geçersizse 401 (frontend giriş ekranına döner).
   if(result.status==='session') throw new AuthError(401,'SESSION_EXPIRED');
   // Mevcut parola yanlışsa 422 (401 değil: oturum hâlâ geçerli).
   if(result.status==='invalid') throw new AuthError(422,'CURRENT_PASSWORD_INVALID');
   // Güncel kullanıcı bilgisi: bayrak kalktı.
   return {...auth,must_change_password:false};
  // changePassword sonu.
  },
  // Tüm izin kataloğunu okur.
  permissionCatalog:()=>repository.transaction(t=>repository.permissionCatalog(t)),
 // Servis nesnesi sonu.
 };
// createAuthService sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / servis (iş kuralları).
 * Mimari kural: "iş kuralı service/workflow". Giriş, oturum doğrulama, çıkış ve izin kataloğu kuralları buradadır.
 * Giriş akışı: girdi doğrula → hız sınırı hakkı ayır → parolayı kilitsiz okunan özetle, transaction DIŞINDA sabit sürede doğrula
 * → kısa transaction'da kullanıcıyı kilitle, özetin değişmediğini ve hesabın etkin/kilitsiz olduğunu denetle → eski oturumu iptal et
 * (oturum sabitleme koruması) → yeni oturum oluştur → sonucu kaydet → izinleri oku. scrypt sırasında DB bağlantısı tutulmaz.
 * Başarılı giriş ve çıkış, oturum değişikliğiyle aynı transaction'da core.audit_logs'a yazılır (belirteç/özet yazılmaz).
 * Başarısız denemeler audit'e yazılmaz; e-posta düz metin kayda girmesin diye yalnız login_attempts'te özetlenir.
 * Başarısız girişin tüm nedenleri tek tip 401 INVALID_CREDENTIALS döner (hesap var mı bilgisi sızmaz). Başarısız sonuç
 * kaydı transaction içinde kalsın diye hata transaction dışında fırlatılır.
 * Belirteç kriptografik rastgele 32 bayttır; DB'ye yalnız SHA-256 özeti gider. E-posta/IP kayıtları HMAC ile anonimleşir.
 * Parola değiştirme: deneme sınırı (girişle aynı tablo, 'password:' önekli hesap özeti) → mevcut parola doğrulaması ve yeni özet
 * transaction dışında → kullanıcıyı kilitle, özetin değişmediğini denetle (yanlış veya eskimişse 422 CURRENT_PASSWORD_INVALID) →
 * özet + bayrak + diğer oturumları kapat → audit 'auth.password.changed'. İşlemi yapan oturum açık kalır.
 * Servis DB'yi bilmez; repository arayüzü üzerinden çalışır (test edilebilirlik).
 */
