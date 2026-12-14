// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Gerçek test DB bağlantısı.
import { Sequelize } from 'sequelize';
// Ortak bağlantı ayarları.
import settings from '../../config/values.cjs';
// Model kayıt fonksiyonu.
import { initModels } from '../../src/models/index.js';
// Test edilecek uygulama fabrikası.
import { createApp } from '../../src/app.js';
// Auth router'ı, ilk yönetici, oturum/CSRF/izin ara katmanları.
import { buildAuthRouter,bootstrapAdmin,buildAuthenticator,requestGuard,requirePermission } from '../../src/modules/auth/index.js';
// Audit router'ı ve yazıcıları.
import { buildAuditRouter,appendAudit,appendAccess } from '../../src/modules/audit/index.js';
// Ek test kullanıcısı için parola özetleme.
import { hashPassword } from '../../src/modules/auth/password.js';
// İlk yöneticiye verilen izin listesi (kurulum kaydı sayısı buna bağlı).
import { ADMIN_PERMISSIONS } from '../../src/modules/auth/bootstrap.js';
// Test DB adresi (güvenlik kilidi yardımcıda) ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// Ana test: denetim izinin gerçek PostgreSQL ve HTTP davranışı.
test('Audit trail: SQL immutability, atomicity and HTTP read API',async t=>{
 // Test DB'si sıfırlanır ve migration'lar uygulanır.
 await resetTestDatabase();
 // Eşzamanlılık testi için birden çok bağlantılı havuz.
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:5,min:0}});
 // Modeller kaydedilir; sunucu değişkeni sonra atanır.
 const models=initModels(db);let server;
 // Test sonunda sunucu ve bağlantı kapatılır (kayıtlar salt-ekleme; sıfırlama sonraki çalıştırmada).
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 // Yönetici bilgileri.
 const email='audit-admin@example.test',password='Audit-integration-password-2026!';
 // Satır okuma yardımcısı.
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 // Temiz DB'de migration yönetici rolü olmadığı için izin eklememeli (Q13 geçici izni yalnız mevcut role).
 // Tek istisna: 20261209000100-quote-email-deliveries migration'ı iki e-posta iznini yönetici rolü olmasa da ekler (geçmiş migration değişmez).
 const seeded=['sales.quotes.email','sales.quotes.email.resolve'];
 assert.deepEqual((await models.Permission.findAll()).map(x=>x.code).sort(),seeded);
 assert.deepEqual((await rows("SELECT request_id FROM core.audit_logs")).map(x=>x.request_id),seeded.map(()=>'migration:20261209000100-quote-email-deliveries'));
 // Yönetici.
 let admin;
 // Alt test: ilk kurulum her adımı sistem aktörüyle yazar; parola özeti kayda girmez.
 await t.test('Bootstrap writes every step as system actor without password hash',async()=>{
  // Yönetici kurulur.
  admin=await bootstrapAdmin(db,models,{email,fullName:'Denetim yönetici',password});
  // Kurulum kayıtları.
  const logs=await rows("SELECT action,actor_kind,actor_id,request_id,before,after FROM core.audit_logs WHERE request_id NOT LIKE 'migration:%' ORDER BY id");
  // Beklenen eylemler: kullanıcı, yönetici rolü, her izin için izin + bağ kaydı, atölye terminali rolü + tek izin bağı, rol ataması.
  const count=ADMIN_PERMISSIONS.length;
  assert.deepEqual(logs.map(x=>x.action).sort(),['auth.user.created',...Array(count-seeded.length).fill('system.permission.created'),
   // Bağlar (yönetici izinleri + terminal rolünün atölye izni), iki rol ve atama.
   ...Array(count+1).fill('system.role-permission.granted'),'system.role.created','system.role.created','system.user-role.assigned'].sort());
  // Terminal rolü kayıtları: rol oluşturuldu; atölye izni hem yönetici rolüne hem terminal rolüne verildi.
  assert.ok(logs.some(x=>x.action==='system.role.created'&&x.after.code==='shop_floor_terminal'));
  assert.equal(logs.filter(x=>x.action==='system.role-permission.granted'&&x.after.permission_code==='production.shop-floor.use').length,2);
  // Hepsi sistem aktörü, aynı 'cli:' istek kimliği.
  assert.ok(logs.every(x=>x.actor_kind==='system'&&x.actor_id===null&&x.request_id.startsWith('cli:')));assert.equal(new Set(logs.map(x=>x.request_id)).size,1);
  // Gerçek parola özeti hiçbir kayıtta geçmemeli.
  const [user]=await rows('SELECT password_hash FROM system.users WHERE id=:id',{id:admin.id});
  // JSON metninde özet veya parola aranır.
  const text=JSON.stringify(logs);assert.ok(!text.includes(user.password_hash));assert.ok(!text.includes(password));
 // Alt test sonu.
 });
 // Alt test: iş geri alınırsa audit de kalmaz; audit hatası işi de geri alır.
 await t.test('Rollback removes audit with business data; audit failure aborts the business change',async()=>{
  // Başlangıç sayısı.
  const before=(await rows('SELECT count(*)::int AS n FROM core.audit_logs'))[0].n;
  // Rol + audit yazılır, sonra iş hata verir.
  await assert.rejects(db.transaction(async transaction=>{
   // İş verisi.
   const role=await models.Role.create({code:'rollback_role',name:'Geri alınacak'},{transaction});
   // Aynı transaction'da audit.
   await appendAudit(transaction,{action:'system.role.created',entityType:'system.roles',entityId:role.id,after:{code:role.code},requestId:'test-rollback',actorId:admin.id});
   // İşin son adımı hata verir.
   throw new Error('business failure');
  // Transaction sonu.
  }),/business failure/);
  // Ne rol ne audit kalmalı.
  assert.equal(await models.Role.count({where:{code:'rollback_role'}}),0);assert.equal((await rows('SELECT count(*)::int AS n FROM core.audit_logs'))[0].n,before);
  // Audit geçersizse iş de yazılmamalı (fail-closed).
  await assert.rejects(db.transaction(async transaction=>{
   // İş verisi.
   await models.Role.create({code:'unaudited_role',name:'Denetimsiz'},{transaction});
   // Kullanıcı türünde aktörsüz audit reddedilir.
   await appendAudit(transaction,{action:'system.role.created',entityType:'system.roles',entityId:'1',after:{x:1},requestId:'r',actorKind:'user'});
  // Transaction sonu.
  }));
  // Rol yazılmamış olmalı.
  assert.equal(await models.Role.count({where:{code:'unaudited_role'}}),0);
 // Alt test sonu.
 });
 // Alt test: UPDATE, DELETE, TRUNCATE ham SQL'de de reddedilir; model kancaları da durdurur.
 await t.test('UPDATE, DELETE and TRUNCATE are rejected in raw SQL and by model hooks',async()=>{
  // Var olan ilk kayıt.
  const [first]=await rows('SELECT id::text AS id,action FROM core.audit_logs ORDER BY id LIMIT 1');
  // Satır bazlı trigger yalnız etkilenen satırda çalışır; okuma izi tablosuna hedef satır eklenir.
  const access=await db.transaction(transaction=>appendAccess(transaction,{resourceType:'core.files',resourceId:'immutability',userId:admin.id}));
  // Her ham SQL denemesi 42501 ile reddedilmeli.
  for(const [sql,id] of [['UPDATE core.audit_logs SET action=\'x.y\' WHERE id=:id',first.id],['DELETE FROM core.audit_logs WHERE id=:id',first.id],['TRUNCATE core.audit_logs'],
   // Okuma izi tablosu da aynı korumaya sahip.
   ['UPDATE core.access_logs SET purpose=NULL WHERE id=:id',access],['DELETE FROM core.access_logs WHERE id=:id',access],['TRUNCATE core.access_logs']])
   // Hata kodu kontrol edilir.
   await assert.rejects(db.query(sql,{replacements:{id:id??'0'}}),error=>error.original?.code==='42501');
  // Model üzerinden silme/güncelleme kancayla reddedilmeli.
  await assert.rejects(models.AuditLog.destroy({where:{id:first.id}}),/salt-ekleme/);await assert.rejects(models.AuditLog.update({reason:'x'},{where:{id:first.id}}),/salt-ekleme/);
  // Kayıt değişmemiş olmalı.
  assert.equal((await rows('SELECT action FROM core.audit_logs WHERE id=:id',{id:first.id}))[0].action,first.action);
 // Alt test sonu.
 });
 // Alt test: DB kısıtları uygulama doğrulamasını atlayan ham yazmayı da reddeder.
 await t.test('Database constraints reject invalid raw inserts',async()=>{
  // Kullanıcı türü aktörsüz, boş değişiklik, biçimsiz eylem, bilinmeyen aktör türü, olmayan kullanıcı.
  for(const [values,code] of [["'a.b','system.users','1','{}'::jsonb,'r','user',NULL",'23514'],["'a.b','system.users','1',NULL,'r','system',NULL",'23514'],
   // Biçimsiz eylem ve bilinmeyen tür.
   ["'Bad Action','system.users','1','{}'::jsonb,'r','system',NULL",'23514'],["'a.b','system.users','1','{}'::jsonb,'r','robot',NULL",'23514'],
   // Olmayan kullanıcıya FK.
   ["'a.b','system.users','1','{}'::jsonb,'r','user',9007199254740",'23503']])
   // Her biri belirtilen hata koduyla reddedilmeli.
   await assert.rejects(db.query(`INSERT INTO core.audit_logs(action,entity_type,entity_id,after,request_id,actor_kind,actor_id) VALUES(${values})`),error=>error.original?.code===code);
 // Alt test sonu.
 });
 // Alt test: eşzamanlı 20 transaction kayıp veya çift kayıt üretmez.
 await t.test('Concurrent appends neither lose nor duplicate entries',async()=>{
  // Başlangıç sayısı.
  const before=(await rows('SELECT count(*)::int AS n FROM core.audit_logs'))[0].n;
  // 20 paralel transaction, her biri bir audit kaydı.
  const ids=await Promise.all(Array.from({length:20},(_,i)=>db.transaction(transaction=>appendAudit(transaction,{action:'test.concurrent.appended',
   // Kayıt bilgileri.
   entityType:'system.users',entityId:admin.id,after:{index:i},requestId:'concurrent-'+i,actorId:admin.id}))));
  // 20 farklı ID ve tam 20 artış.
  assert.equal(new Set(ids).size,20);assert.equal((await rows('SELECT count(*)::int AS n FROM core.audit_logs'))[0].n,before+20);
 // Alt test sonu.
 });
 // İzinli frontend kökeni.
 const origin='http://localhost:5173';
 // Gerçek auth ve audit router'ları test DB'siyle kurulur.
 const authRouter=buildAuthRouter({db,models,secret:'audit-integration-secret-'.repeat(3),origins:[origin]});
 // Audit router'ı auth ara katmanlarıyla.
 const auditRouter=buildAuditRouter({db,guard:requestGuard([origin]),authenticate:buildAuthenticator({db,models,secret:'unused-'.repeat(6)}),requirePermission});
 // Uygulama boş portta başlatılır.
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter,auditRouter}).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 // Temel adres.
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 // İstek yardımcısı: geçerli Origin ve X-ERP-Request başlığıyla.
 async function request(path,{method='GET',body,cookie,headers={}}={}){
  // İstek gönderilir.
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...headers},body:body?JSON.stringify(body):undefined});
  // Yanıt, veri ve çerez.
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 // request sonu.
 }
 // Yöneticinin çerezi.
 let adminCookie;
 // Alt test: giriş, yanıttaki istek kimliğiyle audit'e yazılır; belirteç yazılmaz.
 await t.test('Login is audited with the response request id and without token',async()=>{
  // Giriş yapılır.
  const login=await request('/auth/login',{method:'POST',body:{email,password}});assert.equal(login.res.status,200);adminCookie=login.cookie;
  // Yanıttaki istek kimliği.
  const requestId=login.res.headers.get('x-request-id');
  // Audit API'sinden oturum kayıtları okunur.
  const list=await request('/audit/audit-logs?entity_type=system.sessions&action=auth.session.created',{cookie:adminCookie});
  // 200 ve tek kayıt; istek kimliği eşleşmeli, aktör yönetici olmalı.
  assert.equal(list.res.status,200);assert.equal(list.data.items.length,1);assert.equal(list.data.items[0].request_id,requestId);assert.equal(list.data.items[0].actor.id,admin.id);
  // Çerezdeki belirteç ve özeti kayıtta geçmemeli; e-posta aktör bilgisinde dönmemeli.
  const text=JSON.stringify(list.data);assert.ok(!text.includes(adminCookie.split('=')[1]));assert.ok(!text.includes('token_hash'));assert.ok(!JSON.stringify(list.data.items[0].actor).includes('@'));
  // Yanıt önbelleğe alınmamalı.
  assert.equal(list.res.headers.get('cache-control'),'no-store');
 // Alt test sonu.
 });
 // Alt test: tekrar giriş eski oturumu iptal eder ve yazar; tekrar çıkış ikinci kayıt üretmez.
 await t.test('Re-login and repeated logout write exactly one revoke entry each',async()=>{
  // Eski çerezle yeniden giriş.
  const second=await request('/auth/login',{method:'POST',body:{email,password},cookie:adminCookie});
  // İptal kayıtları okunur.
  let revoked=await request('/audit/audit-logs?action=auth.session.revoked',{cookie:second.cookie});
  // Tek kayıt, yeni giriş nedeniyle.
  assert.equal(revoked.data.items.length,1);assert.match(revoked.data.items[0].reason,/Yeni giriş/);
  // İki kez çıkış yapılır; ikisi de 204.
  for(let i=0;i<2;i++) assert.equal((await request('/auth/logout',{method:'POST',cookie:second.cookie})).res.status,204);
  // Yeni giriş ve iptal sayısı okunur.
  adminCookie=(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
  // Toplam iki iptal kaydı: yeni giriş + tek çıkış.
  revoked=await request('/audit/audit-logs?action=auth.session.revoked',{cookie:adminCookie});
  // Çıkış kaydı yalnız bir kez yazılmış olmalı.
  assert.equal(revoked.data.items.length,2);assert.equal(revoked.data.items.filter(x=>x.reason==='Çıkış').length,1);
 // Alt test sonu.
 });
 // Alt test: sayfalama, tek kayıt, süzgeç hatası ve değiştirme denemesi.
 await t.test('Pagination, single record, invalid filters and mutation attempts',async()=>{
  // 2'şer kayıtlık ilk sayfa.
  const first=await request('/audit/audit-logs?limit=2',{cookie:adminCookie});
  // İki kayıt ve sonraki sayfa imleci olmalı; en yeni önce.
  assert.equal(first.data.items.length,2);assert.ok(first.data.next_before_id);assert.ok(BigInt(first.data.items[0].id)>BigInt(first.data.items[1].id));
  // İkinci sayfa.
  const second=await request('/audit/audit-logs?limit=2&before_id='+first.data.next_before_id,{cookie:adminCookie});
  // İkinci sayfadaki kayıtlar ilk sayfadakilerden eski olmalı.
  assert.ok(second.data.items.every(x=>BigInt(x.id)<BigInt(first.data.next_before_id)));
  // Tek kayıt okunur.
  const one=await request('/audit/audit-logs/'+first.data.items[0].id,{cookie:adminCookie});assert.equal(one.res.status,200);assert.equal(one.data.item.id,first.data.items[0].id);
  // Olmayan ve biçimsiz kimlik 404.
  assert.equal((await request('/audit/audit-logs/999999999',{cookie:adminCookie})).res.status,404);assert.equal((await request('/audit/audit-logs/abc',{cookie:adminCookie})).res.status,404);
  // Bilinmeyen parametre ve SQL denemesi 400.
  for(const query of ['?sort=id','?entity_type=system.users%27%20OR%201%3D1','?limit=500']){
   // Her biri INVALID_FILTER.
   const bad=await request('/audit/audit-logs'+query,{cookie:adminCookie});assert.equal(bad.res.status,400);assert.equal(bad.data.error,'INVALID_FILTER');
  // Döngü sonu.
  }
  // Silme ve değiştirme denemesi 404; kayıt yerinde kalmalı.
  for(const method of ['DELETE','PATCH','PUT','POST']) assert.equal((await request('/audit/audit-logs/'+first.data.items[0].id,{method,cookie:adminCookie,body:{}})).res.status,404);
  // Kayıt hâlâ okunabilmeli.
  assert.equal((await request('/audit/audit-logs/'+first.data.items[0].id,{cookie:adminCookie})).res.status,200);
 // Alt test sonu.
 });
 // Alt test: oturumsuz 401, izinsiz 403, başlıksız 403.
 await t.test('Anonymous, unauthorized and header-less requests are refused',async()=>{
  // Oturumsuz.
  assert.equal((await request('/audit/audit-logs')).res.status,401);
  // Rolü olmayan operatör.
  const operator=await models.User.create({email:'audit-operator@example.test',full_name:'Operatör',password_hash:await hashPassword(password)});
  // Operatör girişi.
  const login=await request('/auth/login',{method:'POST',body:{email:operator.email,password}});
  // İzni olmadığı için iki uç da 403.
  assert.equal((await request('/audit/audit-logs',{cookie:login.cookie})).res.status,403);assert.equal((await request('/audit/access-logs',{cookie:login.cookie})).res.status,403);
  // X-ERP-Request başlığı yoksa 403 CSRF.
  const csrf=await request('/audit/audit-logs',{cookie:adminCookie,headers:{'X-ERP-Request':''}});assert.equal(csrf.res.status,403);assert.equal(csrf.data.error,'CSRF_REJECTED');
 // Alt test sonu.
 });
 // Alt test: hassas okuma izi yazılır ve ayrı izinle okunur.
 await t.test('Access log entries are written in a transaction and readable with their own permission',async()=>{
  // Yönetici adına bir okuma kaydı.
  const id=await db.transaction(transaction=>appendAccess(transaction,{resourceType:'core.files',resourceId:'42',purpose:'Teknik resim incelemesi',userId:admin.id}));
  // Liste bu kaynak kimliğiyle okunur (değişmezlik testinin kaydı ayrı kimliktedir).
  const list=await request('/audit/access-logs?resource_type=core.files&resource_id=42',{cookie:adminCookie});
  // Tek kayıt, okuyan yönetici.
  assert.equal(list.res.status,200);assert.equal(list.data.items.length,1);assert.equal(list.data.items[0].user.id,admin.id);
  // Tek kayıt ucu.
  assert.equal((await request('/audit/access-logs/'+id,{cookie:adminCookie})).data.item.purpose,'Teknik resim incelemesi');
 // Alt test sonu.
 });
// Ana test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon testi — audit modülü (npm run test:integration; gerçek PostgreSQL gerekir).
 * Doğrulananlar: ilk kurulumun her adımının sistem aktörüyle ve parola özeti olmadan yazılması (modüller arası etki);
 * iş geri alınınca audit'in de kalmaması ve geçersiz audit'in işi durdurması (atomiklik, AT02 mantığı); UPDATE/DELETE/
 * TRUNCATE'in ham SQL'de trigger, uygulamada model kancasıyla reddi (K-012); DB CHECK/FK kısıtları; 20 eşzamanlı yazmada
 * kayıp/çift kayıt olmaması; girişin yanıttaki X-Request-ID ile izlenebilmesi; tekrar çıkışın ikinci kayıt üretmemesi;
 * sayfalama, süzgeç allowlist'i, 401/403/CSRF ve değiştiren uç olmaması; okuma izinin ayrı izinle görülmesi.
 * Başlangıçta yalnız *_test DB'si sıfırlanır (test-db.js). Asla üretim DB'sine karşı çalıştırılmaz.
 */
