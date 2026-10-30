// Parolayı scrypt ile özetleyen fonksiyon.
import { hashPassword } from './password.js';
// E-postayı doğrulayıp normalleştiren fonksiyon.
import { emailValue } from './schemas.js';
// Boş sisteme ilk yöneticiyi kurar; sistemde kullanıcı varsa çalışmaz.
export async function bootstrapAdmin(db,models,{email,fullName,password}) {
 // E-posta doğrulanır, kırpılır, küçük harfe çevrilir.
 email=emailValue(email);
 // Ad soyad metin olmalı, boş olmamalı, en çok 120 karakter.
 if(typeof fullName!=='string'||!fullName.trim()||fullName.length>120) throw new Error('Ad soyad 1–120 karakter olmalı.');
 // Parola özeti transaction dışında hesaplanır (yavaş işlem kilidi uzun tutmasın).
 const passwordHash=await hashPassword(password);
 // Tüm kayıtlar tek transaction'da: biri başarısızsa hiçbiri yazılmaz.
 return db.transaction(async transaction=>{
  // Sabit anahtarlı DB kilidi: iki kurulum aynı anda çalışırsa ikincisi bekler.
  await db.query("SELECT pg_advisory_xact_lock(741930021)",{transaction});
  // Kilit alındıktan sonra kontrol: herhangi bir kullanıcı varsa kurulum reddedilir.
  if(await models.User.count({transaction})) throw new Error('İlk kullanıcı zaten var; ilk yönetici kurulumu tekrar çalıştırılamaz.');
  // Yönetici kullanıcı kaydı oluşturulur.
  const user=await models.User.create({email,full_name:fullName.trim(),password_hash:passwordHash},{transaction});
  // system_admin rolü yoksa oluşturulur, varsa mevcut olan alınır.
  const [role]=await models.Role.findOrCreate({where:{code:'system_admin'},defaults:{name:'Sistem yöneticisi',active:true},transaction});
  // Rol pasifse yönetici işe yaramaz; kurulum iptal edilir (transaction geri alınır).
  if(!role.active) throw new Error('Mevcut yönetici rolü pasif; kurulum iptal edildi.');
  // Yetki kataloğunu görme izni yoksa oluşturulur.
  const [permission]=await models.Permission.findOrCreate({where:{code:'system.permissions.read'},defaults:{description:'Yetki kataloğunu görüntüleme'},transaction});
  // İzin role bağlanır (zaten bağlıysa tekrar eklenmez).
  await models.RolePermission.findOrCreate({where:{role_id:role.id,permission_id:permission.id},transaction});
  // Rol kullanıcıya atanır.
  await models.UserRole.create({user_id:user.id,role_id:role.id},{transaction});
  // Yalnız ID ve e-posta döner (parola özeti dönmez).
  return {id:user.id,email:user.email};
 // Transaction sonu.
 });
// bootstrapAdmin sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / servis — ilk kurulum iş kuralı.
 * Boş sisteme ilk yöneticiyi kurar: kullanıcı + system_admin rolü + system.permissions.read izni + bağlar, hepsi tek
 * transaction'da (biri başarısızsa hiçbiri yazılmaz).
 * Eşzamanlılık: sabit anahtarlı pg_advisory_xact_lock ile iki kurulum aynı anda çalışamaz; kilitten sonra kullanıcı sayısı
 * kontrol edilir, böylece "iki ilk yönetici" yarış durumu oluşmaz.
 * Yalnız scripts/create-admin.js tarafından çağrılır; HTTP üzerinden erişilemez (uzaktan yönetici oluşturma yolu yok).
 */
