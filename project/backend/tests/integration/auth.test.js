// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Migration CLI'yi ayrı süreç olarak çalıştırmak için.
import { spawn } from 'node:child_process';
// file:// URL'sini dosya yoluna çevirmek için.
import { fileURLToPath } from 'node:url';
// Test verisine benzersiz ek üretmek için.
import { randomUUID } from 'node:crypto';
// Gerçek test DB bağlantısı ve sorgu operatörleri.
import { Sequelize,Op } from 'sequelize';
// .env dosyasını yüklemek için.
import dotenv from 'dotenv';
// Ortak bağlantı ayarları.
import settings from '../../config/values.cjs';
// Model kayıt fonksiyonu.
import { initModels } from '../../src/models/index.js';
// Test edilecek uygulama fabrikası.
import { createApp } from '../../src/app.js';
// Auth router kurucusu ve ilk yönetici kurulumu.
import { buildAuthRouter,bootstrapAdmin } from '../../src/modules/auth/index.js';
// Ek test kullanıcısı için parola özetleme.
import { hashPassword } from '../../src/modules/auth/password.js';
// backend klasörünün yolu bulunur ve oradaki .env yüklenir.
const backend=fileURLToPath(new URL('../../',import.meta.url));dotenv.config({path:backend+'.env'});
// Test DB adresi.
const url=process.env.TEST_DATABASE_URL;
// Güvenlik kilidi: DB adı '_test' ile bitmeli, yazma izni açıkça verilmeli, üretim ortamı olmamalı.
if(!url||!decodeURIComponent(new URL(url).pathname).endsWith('_test')||process.env.ALLOW_TEST_DB_WRITES!=='1'||process.env.NODE_ENV==='production')
 // Koşullar sağlanmazsa test hiç başlamaz.
 throw new Error('Ayrı *_test DB ve ALLOW_TEST_DB_WRITES=1 gerekli.');
// Test DB'si uygulama veya migration DB'siyle aynıysa test yasak.
if(url===process.env.DATABASE_URL||url===process.env.MIGRATION_DATABASE_URL)throw new Error('Uygulama DB üzerinde test yasak.');
// Test DB'sine migration'ları uygular.
function migrate(){
 // CLI bitince çözülen Promise.
 return new Promise((resolve,reject)=>{
  // sequelize-cli db:migrate ayrı süreçte, backend klasöründe çalıştırılır.
  const child=spawn(process.execPath,['node_modules/sequelize-cli/lib/sequelize','db:migrate'],{cwd:backend,
   // Test modu; uygulama/migration adresleri boşaltılır ki yanlışlıkla gerçek DB'ye gidilmesin. Çıktı gizlenir.
   env:{...process.env,NODE_ENV:'test',DATABASE_URL:'',MIGRATION_DATABASE_URL:''},stdio:'ignore'});
  // Süreç başlatılamazsa veya hata koduyla biterse test başarısız.
  child.on('error',reject);child.on('close',code=>code===0?resolve():reject(new Error('Test migration başarısız.')));
 // Promise sonu.
 });
// migrate sonu.
}
// Ana test: altı kimlik doğrulama özelliği, gerçek SQL ve HTTP ile.
test('Six authentication features: SQL and HTTP integration',async t=>{
 // Önce şema güncellenir.
 await migrate();
 // Tek bağlantılı havuzla test DB'sine bağlanılır.
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:1,min:0}});
 // Modeller kaydedilir; sunucu değişkeni sonra atanır.
 const models=initModels(db);let server;
 // Benzersiz ek, yönetici e-postası ve test parolası.
 const suffix=randomUUID().slice(0,8),email='admin-'+suffix+'@example.test',password='Integration-test-password-2026!';
 // Temizlik için oluşturulan kayıtların ID'leri tutulur.
 const createdUsers=[];const createdRoles=[];const createdPermissions=[];
 // Test sonunda: sunucu kapatılır ve oluşturulan kayıtlar FK sırasına göre silinir.
 t.after(async()=>{
  // Sunucu açıksa kapatılır.
  if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});
  // Silme hatası olsa da bağlantı kapatılır.
  try {
  // Kullanıcılar varsa önce onların oturumları ve rol atamaları silinir.
  if(createdUsers.length){
   // Oturumlar.
   await models.Session.destroy({where:{user_id:{[Op.in]:createdUsers}}});
   // Rol atamaları.
   await models.UserRole.destroy({where:{user_id:{[Op.in]:createdUsers}}});
  // Kullanıcı bağımlılıkları sonu.
  }
  // Roller varsa önce rol-izin bağları, sonra roller silinir.
  if(createdRoles.length){
   // Rol-izin bağları.
   await models.RolePermission.destroy({where:{role_id:{[Op.in]:createdRoles}}});
   // Roller.
   await models.Role.destroy({where:{id:{[Op.in]:createdRoles}}});
  // Rol temizliği sonu.
  }
  // İzinler silinir.
  if(createdPermissions.length)await models.Permission.destroy({where:{id:{[Op.in]:createdPermissions}}});
  // En son kullanıcılar silinir.
  if(createdUsers.length)await models.User.destroy({where:{id:{[Op.in]:createdUsers}}});
  // DB bağlantısı kapatılır.
  } finally {await db.close();}
 // Temizlik sonu.
 });
 // Test yalnız boş kullanıcı tablosunda çalışır (gerçek veriye dokunmamak için).
 assert.equal(await models.User.count(),0,'Yalnız boş test kullanıcı tabloları kullanılabilir.');
 // Rol tablosu boş olmalı.
 assert.equal(await models.Role.count(),0,'Boş test rol tablosu gerekli.');
 // İzin tablosu boş olmalı.
 assert.equal(await models.Permission.count(),0,'Boş test izin tablosu gerekli.');
 // Oluşturulacak yönetici.
 let admin;
 // Alt test: ilk yönetici hesap/rol/izni tek seferde oluşturur; ikinci çağrı reddedilir.
 await t.test('First admin creates account, role and permission atomically; second call refused',async()=>{
  // Yönetici oluşturulur ve temizlik listesine eklenir.
  admin=await bootstrapAdmin(db,models,{email,fullName:'Test yönetici',password});
  // Kullanıcı ID'si kaydedilir.
  createdUsers.push(admin.id);
  // Oluşan roller kaydedilir.
  createdRoles.push(...(await models.Role.findAll()).map(x=>x.id));
  // Oluşan izinler kaydedilir.
  createdPermissions.push(...(await models.Permission.findAll()).map(x=>x.id));
  // İkinci kurulum 'zaten var' hatasıyla reddedilmeli.
  await assert.rejects(bootstrapAdmin(db,models,{email:'another@example.test',fullName:'Another',password}),/zaten var/);
  // Yalnız bir kullanıcı olmalı.
  assert.equal(await models.User.count(),1);
  // Yalnız bir rol ataması olmalı.
  assert.equal(await models.UserRole.count(),1);
 // Alt test sonu.
 });
 // İzinli frontend kökeni.
 const origin='http://localhost:5173';
 // Gerçek auth router test DB'siyle kurulur.
 const authRouter=buildAuthRouter({db,models,secret:'integration-secret-'.repeat(4),origins:[origin]});
 // Uygulama bu router ile kurulur.
 const app=createApp({authRouter});
 // Boş portta dinlemeye başlar.
 server=app.listen(0,'127.0.0.1');
 // Dinlemenin başlaması beklenir.
 await new Promise(resolve=>server.once('listening',resolve));

 // Auth adreslerinin temel URL'si.
 const base='http://127.0.0.1:'+server.address().port+'/api/v1/auth';
 // Varsayılan olarak geçerli Origin ve X-ERP-Request başlığıyla istek atan yardımcı.
 async function request(path,{method='GET',body,cookie,headers={}}={}){
  // Gövde varsa JSON, çerez varsa Cookie başlığı eklenir; özel başlıklar varsayılanları ezer.
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...headers},body:body?JSON.stringify(body):undefined});
  // 204 değilse gövde okunur; yanıt, veri ve dönen çerezin 'ad=değer' kısmı döner.
  const data=res.status===204?null:await res.json();return {res,data,cookie:res.headers.get('set-cookie')?.split(';')[0]};
 // request sonu.
 }
 // Yöneticinin oturum çerezi.
 let adminCookie;
 // Alt test: giriş JSON'da belirteç/özet döndürmez; sayfa yenilense de /me oturumu geri getirir.
 await t.test('Login returns no secret/token in JSON and reload restores authenticated account',async()=>{
  // Giriş yapılır.
  const result=await request('/login',{method:'POST',body:{email,password}});
  // 200 dönmeli ve çerez verilmeli.
  assert.equal(result.res.status,200);assert.ok(result.cookie);
  // Çerez HttpOnly olmalı.
  assert.match(result.res.headers.get('set-cookie'),/HttpOnly/);
  // Çerez SameSite=Lax olmalı.
  assert.match(result.res.headers.get('set-cookie'),/SameSite=Lax/);
  // Gövdede 'token' geçmemeli.
  assert.ok(!JSON.stringify(result.data).includes('token'));
  // Gövdede 'hash' geçmemeli.
  assert.ok(!JSON.stringify(result.data).includes('hash'));
  // Çerez sonraki testler için saklanır.
  adminCookie=result.cookie;
  // Çerezle /me çağrılır.
  const me=await request('/me',{cookie:adminCookie});
  // 200 ve doğru e-posta dönmeli.
  assert.equal(me.res.status,200);assert.equal(me.data.user.email,email);
  // Yöneticinin izinleri beklenen tek izin olmalı.
  assert.deepEqual(me.data.user.permissions,['system.permissions.read']);
  // DB'deki oturum satırı (özet dahil) okunur.
  const row=await models.Session.unscoped().findOne({where:{user_id:admin.id}});
  // DB'de 64 karakterlik özet olmalı ve çerezdeki ham belirteçle aynı olmamalı.
  assert.match(row.token_hash,/^[a-f0-9]{64}$/);assert.notEqual(row.token_hash,adminCookie.split('=')[1]);
 // Alt test sonu.
 });
 // Alt test: yanlış parola, olmayan hesap ve pasif hesap aynı genel yanıtı alır.
 await t.test('Wrong password, unknown account and inactive account use same generic response',async()=>{
  // Yanlış parola.
  const wrong=await request('/login',{method:'POST',body:{email,password:'wrong'}});
  // Olmayan hesap.
  const missing=await request('/login',{method:'POST',body:{email:'unknown-'+suffix+'@example.test',password}});
  // Yönetici pasifleştirilir.
  await models.User.update({active:false},{where:{id:admin.id}});
  // Pasif hesapla giriş.
  const inactive=await request('/login',{method:'POST',body:{email,password}});
  // Pasif hesabın mevcut oturumu da çalışmamalı.
  const existing=await request('/me',{cookie:adminCookie});
  // Yönetici tekrar etkinleştirilir.
  await models.User.update({active:true},{where:{id:admin.id}});
  // Üç durumun hepsi 401 INVALID_CREDENTIALS olmalı (hangisi olduğu anlaşılmamalı).
  for(const result of [wrong,missing,inactive]){assert.equal(result.res.status,401);assert.equal(result.data.error,'INVALID_CREDENTIALS');}
  // Mevcut oturum 401 olmalı.
  assert.equal(existing.res.status,401);
 // Alt test sonu.
 });
 // Alt test: Origin/başlık eksik veya güvenilmez kökenli istekler reddedilir; oturum verilmez.
 await t.test('Mutations reject missing origin/header and untrusted origin; no session is issued',async()=>{
  // Kötü kök, boş Origin ve boş X-ERP-Request denenir.
  for(const headers of [{Origin:'https://evil.test'},{Origin:''},{'X-ERP-Request':''}]){
   // Doğru bilgilerle giriş denenir.
   const result=await request('/login',{method:'POST',body:{email,password},headers});
   // 403 CSRF_REJECTED dönmeli ve çerez verilmemeli.
   assert.equal(result.res.status,403);assert.equal(result.data.error,'CSRF_REJECTED');assert.equal(result.cookie,undefined);
  // Döngü sonu.
  }
 // Alt test sonu.
 });
 // Alt test: izin denetimi güncel atamaları kullanır; 'yönetici' adı tek başına yetki vermez.
 await t.test('Permission enforcement uses current assignments; administrator name has no bypass',async()=>{
  // Oturumsuz istek 401.
  assert.equal((await request('/permissions')).res.status,401);
  // Yönetici çereziyle 200.
  assert.equal((await request('/permissions',{cookie:adminCookie})).res.status,200);
  // Rol-izin bağı bulunur ve ID'leri saklanır.
  const link=await models.RolePermission.findOne();const roleId=link.role_id,permissionId=link.permission_id;
  // Bağ silinir.
  await link.destroy();
  // Artık 403 olmalı (aynı oturumda bile).
  assert.equal((await request('/permissions',{cookie:adminCookie})).res.status,403);
  // Bağ geri eklenir.
  await models.RolePermission.create({role_id:roleId,permission_id:permissionId});
  // Tekrar 200 olmalı.
  assert.equal((await request('/permissions',{cookie:adminCookie})).res.status,200);
  // Rolü olmayan operatör kullanıcı oluşturulur.
  const user=await models.User.create({email:'operator-'+suffix+'@example.test',full_name:'Operatör',password_hash:await hashPassword(password)});
  // Temizlik listesine eklenir.
  createdUsers.push(user.id);
  // Operatör giriş yapar.
  const login=await request('/login',{method:'POST',body:{email:user.email,password}});
  // İzni olmadığı için 403.
  assert.equal((await request('/permissions',{cookie:login.cookie})).res.status,403);
 // Alt test sonu.
 });
 // Alt test: izin sürümü değişimi, kesin bitiş ve boşta kalma süresi oturumu geçersiz kılar.
 await t.test('Permission version, absolute expiry and idle expiry invalidate sessions',async()=>{
  // Yöneticinin izin sürümü artırılır.
  await models.User.increment('permission_version',{where:{id:admin.id}});
  // Eski oturum 401 olmalı.
  assert.equal((await request('/me',{cookie:adminCookie})).res.status,401);
  // Yeni giriş yapılır.
  let login=await request('/login',{method:'POST',body:{email,password}});
  // Oturumun bitişi geçmişe çekilir.
  await db.query("UPDATE system.sessions SET created_at=now()-interval '10 hours',expires_at=now()-interval '1 hour' WHERE user_id=:id",{replacements:{id:admin.id}});
  // Süresi dolmuş oturum 401 olmalı.
  assert.equal((await request('/me',{cookie:login.cookie})).res.status,401);
  // Yeniden giriş yapılır.
  login=await request('/login',{method:'POST',body:{email,password}});
  // Son görülme 31 dakika önceye çekilir.
  await db.query("UPDATE system.sessions SET last_seen_at=now()-interval '31 minutes' WHERE user_id=:id",{replacements:{id:admin.id}});
  // Boşta kalmış oturum 401 olmalı.
  assert.equal((await request('/me',{cookie:login.cookie})).res.status,401);
 // Alt test sonu.
 });
 // Alt test: tekrar giriş oturumu yeniler; çıkış DB erişimini iptal eder; tekrar çıkış güvenli.
 await t.test('Re-login rotates session and logout revokes DB access; repeat logout is safe',async()=>{
  // İlk giriş.
  const first=await request('/login',{method:'POST',body:{email,password}});
  // İlk çerezle ikinci giriş.
  const second=await request('/login',{method:'POST',body:{email,password},cookie:first.cookie});
  // Yeni çerez farklı olmalı.
  assert.notEqual(first.cookie,second.cookie);
  // Eski oturum iptal edilmiş olmalı.
  assert.equal((await request('/me',{cookie:first.cookie})).res.status,401);
  // Yeni oturum çalışmalı.
  assert.equal((await request('/me',{cookie:second.cookie})).res.status,200);
  // Çıkış yapılır.
  const logout=await request('/logout',{method:'POST',cookie:second.cookie});
  // 204 dönmeli.
  assert.equal(logout.res.status,204);
  // Çıkıştan sonra oturum çalışmamalı.
  assert.equal((await request('/me',{cookie:second.cookie})).res.status,401);
  // İkinci çıkış da 204 dönmeli (hata vermez).
  assert.equal((await request('/logout',{method:'POST',cookie:second.cookie})).res.status,204);
 // Alt test sonu.
 });
 // Alt test: DB tabanlı hesap sınırlaması 11. denemeyi engeller.
 await t.test('DB backed account throttle denies eleventh attempt',async()=>{
  // Sınır testi için ayrı hesap adresi.
  const target='throttle-'+suffix+'@example.test';
  // 10 hatalı deneme 401 dönmeli.
  for(let i=0;i<10;i++)assert.equal((await request('/login',{method:'POST',body:{email:target,password:'bad'}})).res.status,401);
  // 11. deneme.
  const blocked=await request('/login',{method:'POST',body:{email:target,password:'bad'}});
  // 429 ve Retry-After: 900 dönmeli.
  assert.equal(blocked.res.status,429);assert.equal(blocked.res.headers.get('retry-after'),'900');
 // Alt test sonu.
 });
// Ana test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon testi (npm run test:integration; gerçek PostgreSQL gerekir).
 * Altı kimlik doğrulama özelliğini gerçek SQL ve HTTP ile uçtan uca doğrular: ilk yönetici kurulumu ve tekrar reddi,
 * çerezli giriş ve /me ile oturum geri yükleme, başarısız girişlerde tek tip yanıt, CSRF reddi, güncel atamalara dayalı izin
 * denetimi, izin sürümü/kesin bitiş/boşta kalma ile oturum sonlanması, oturum yenileme ve çıkış, DB tabanlı hız sınırı.
 * Güvenlik kilidi: yalnız adı _test ile biten, uygulama DB'sinden farklı, ALLOW_TEST_DB_WRITES=1 verilmiş DB'de çalışır;
 * boş tablo şartı vardır ve oluşturduğu kayıtları sonunda FK sırasına göre siler. Asla üretim DB'sine karşı çalıştırılmaz.
 */
