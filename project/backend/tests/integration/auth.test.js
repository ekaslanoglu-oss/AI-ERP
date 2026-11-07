// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Test verisine benzersiz ek üretmek için.
import { randomUUID } from 'node:crypto';
// Gerçek test DB bağlantısı.
import { Sequelize } from 'sequelize';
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
// İlk yöneticiye verilen izin listesi.
import { ADMIN_PERMISSIONS } from '../../src/modules/auth/bootstrap.js';
// Test DB adresi (güvenlik kilidi yardımcıda), sıfırlama ve migration yardımcısı.
import { url,resetTestDatabase } from './test-db.js';
// Ana test: altı kimlik doğrulama özelliği, gerçek SQL ve HTTP ile.
test('Six authentication features: SQL and HTTP integration',async t=>{
 // Test DB'si sıfırlanır ve migration'lar baştan uygulanır (denetim izi satır silmeye izin vermez).
 await resetTestDatabase();
 // Tek bağlantılı havuzla test DB'sine bağlanılır.
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:1,min:0}});
 // Modeller kaydedilir; sunucu değişkeni sonra atanır.
 const models=initModels(db);let server;
 // Benzersiz ek, yönetici e-postası ve test parolası.
 const suffix=randomUUID().slice(0,8),email='admin-'+suffix+'@example.test',password='Integration-test-password-2026!';
 // Test sonunda sunucu ve bağlantı kapatılır. Kayıtlar silinmez: kullanıcılar audit'e FK ile bağlıdır,
 // temiz durum bir sonraki çalıştırmanın başında resetTestDatabase ile sağlanır.
 t.after(async()=>{
  // Sunucu açıksa kapatılır.
  if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});
  // DB bağlantısı kapatılır.
  await db.close();
 // Kapanış sonu.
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
  // Yönetici oluşturulur.
  admin=await bootstrapAdmin(db,models,{email,fullName:'Test yönetici',password});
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
 const app=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter});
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
  // Yöneticinin izinleri ilk kurulumda verilen izinler olmalı (sıra DB collation'ına bağlı; küme karşılaştırılır).
  assert.deepEqual([...me.data.user.permissions].sort(),ADMIN_PERMISSIONS.map(([code])=>code).sort());
  // İlk yönetici geçici parolayla kurulmaz; parola değişikliği beklenmez.
  assert.equal(me.data.user.must_change_password,false);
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
  // İzin kataloğu izninin rol bağı bulunur ve ID'leri saklanır.
  const catalog=await models.Permission.findOne({where:{code:'system.permissions.read'}});
  // Bağ okunur.
  const link=await models.RolePermission.findOne({where:{permission_id:catalog.id}});const roleId=link.role_id,permissionId=link.permission_id;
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
 // Sınır sayaçlarını sıfırlar (yalnız test DB'si); testler aynı IP'den (127.0.0.1) gelir.
 const resetThrottle=()=>db.query('DELETE FROM system.login_attempts');
 // Giriş yardımcısı.
 const login=(target,secret)=>request('/login',{method:'POST',body:{email:target,password:secret}});
 // Alt test: başarılı girişler sınırı doldurmaz (vardiya başında ortak fabrika IP'si).
 await t.test('Successful logins do not consume account or IP throttle',async()=>{
  // Temiz sayaç.
  await resetThrottle();
  // Aynı hesap ve IP'den 51 başarılı giriş: hesap (10) ve IP (50) sınırının üstünde, hepsi 200.
  for(let i=0;i<51;i++)assert.equal((await login(email,password)).res.status,200,'giriş '+(i+1));
 // Alt test sonu.
 });
 // Alt test: başarılı giriş önceki başarısız denemeleri sıfırlamaz.
 await t.test('Successful login does not reset earlier failures',async()=>{
  // Temiz sayaç.
  await resetThrottle();
  // 5 hatalı deneme, 1 başarılı giriş, 5 hatalı deneme daha: toplam 10 başarısız, hepsi 401.
  for(let i=0;i<5;i++)assert.equal((await login(email,'bad')).res.status,401);
  assert.equal((await login(email,password)).res.status,200);
  for(let i=0;i<5;i++)assert.equal((await login(email,'bad')).res.status,401);
  // 11. başarısız denemede hesap kilitlenir; doğru parola da 15 dk boyunca reddedilir.
  assert.equal((await login(email,'bad')).res.status,429);
  assert.equal((await login(email,password)).res.status,429);
 // Alt test sonu.
 });
 // Alt test: IP sınırı farklı hesaplardaki başarısız denemeleri birlikte sayar.
 await t.test('IP throttle counts failures across accounts',async()=>{
  // Temiz sayaç.
  await resetThrottle();
  // 10 farklı hesapta 5'er hatalı deneme (hesap sınırına takılmadan) = IP'den 50 başarısız deneme.
  for(let a=0;a<10;a++)for(let i=0;i<5;i++)assert.equal((await login('ip-'+a+'-'+suffix+'@example.test','bad')).res.status,401);
  // 51. deneme yeni bir hesapla da olsa 429; aynı IP'den doğru parola da reddedilir.
  assert.equal((await login('ip-new-'+suffix+'@example.test','bad')).res.status,429);
  assert.equal((await login(email,password)).res.status,429);
 // Alt test sonu.
 });
 // Alt test: eşzamanlı hatalı denemeler hesap sınırını aşamaz (deneme parola kontrolünden önce sayılır).
 await t.test('Concurrent failures cannot exceed account limit',async()=>{
  // Temiz sayaç.
  await resetThrottle();
  // Gerçek eşzamanlılık için çok bağlantılı ayrı havuz ve sunucu.
  const wide=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
  const parallel=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db:wide,models:initModels(wide),secret:'integration-secret-'.repeat(4),origins:[origin]})}).listen(0,'127.0.0.1');
  // Kapanış garanti.
  try {
   // Dinlemenin başlaması beklenir.
   await new Promise(resolve=>parallel.once('listening',resolve));
   // Aynı hesaba aynı anda 20 hatalı deneme.
   const target='parallel-'+suffix+'@example.test';
   const statuses=await Promise.all(Array.from({length:20},()=>fetch('http://127.0.0.1:'+parallel.address().port+'/api/v1/auth/login',{method:'POST',
    headers:{Origin:origin,'X-ERP-Request':'1','Content-Type':'application/json'},body:JSON.stringify({email:target,password:'bad'})}).then(res=>res.status)));
   // Tam 10'u parola kontrolüne ulaşır (401), kalan 10'u 429.
   assert.deepEqual([statuses.filter(s=>s===401).length,statuses.filter(s=>s===429).length],[10,10]);
  // Sunucu ve havuz kapatılır.
  } finally { await new Promise(resolve=>{parallel.close(resolve);parallel.closeIdleConnections();}); await wide.close(); }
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
 * başlangıçta test DB'si sıfırlanır (tests/integration/test-db.js) ve boş tablo şartı denetlenir. Kayıtlar sonda silinmez:
 * denetim izi salt-eklemedir ve kullanıcılara bağlıdır. Asla üretim DB'sine karşı çalıştırılmaz.
 */
