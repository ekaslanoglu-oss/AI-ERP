// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Benzersiz Idempotency-Key üretimi.
import { randomUUID } from 'node:crypto';
// Gerçek test DB bağlantısı.
import { Sequelize } from 'sequelize';
// Ortak bağlantı ayarları.
import settings from '../../config/values.cjs';
// Model kayıt fonksiyonu.
import { initModels } from '../../src/models/index.js';
// Test edilecek uygulama fabrikası.
import { createApp } from '../../src/app.js';
// Auth router'ı, ilk yönetici ve diğer modüllere açılan ara katmanlar.
import { buildAuthRouter,bootstrapAdmin,buildAuthenticator,requestGuard,requirePermission } from '../../src/modules/auth/index.js';
// Audit router'ı (createApp'in env'den gerçek router kurmaması için verilir).
import { buildAuditRouter } from '../../src/modules/audit/index.js';
// Users router'ı ve izin kodları.
import { buildUsersRouter,USERS_PERMISSIONS } from '../../src/modules/users/index.js';
// Test DB adresi (güvenlik kilidi yardımcıda) ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// Ana test: kullanıcı/rol yönetimi gerçek PostgreSQL ve HTTP ile.
test('Users module: SQL and HTTP integration',async t=>{
 // Test DB'si sıfırlanır ve migration'lar (20261102000100 dahil) baştan uygulanır.
 await resetTestDatabase();
 // Eşzamanlı istek testleri için birden çok bağlantılı havuz.
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 // Modeller; sunucu sonra atanır.
 const models=initModels(db);let server;
 // Test sonunda sunucu ve bağlantı kapatılır.
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 // Satır okuma yardımcısı.
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 // Ortak parolalar (en az 12 karakter).
 const adminPassword='Users-admin-password-2026!',temporary='Gecici-parola-2026!',personal='Kisisel-parola-2026!';
 // Yönetici kurulur (boş DB'de migration izin eklemez; bootstrap ekler).
 // Tek istisna: 20261209000100-quote-email-deliveries migration'ı iki e-posta iznini yönetici rolü olmasa da ekler (geçmiş migration değişmez).
 assert.deepEqual((await models.Permission.findAll()).map(x=>x.code).sort(),['sales.quotes.email','sales.quotes.email.resolve']);
 const admin=await bootstrapAdmin(db,models,{email:'users-admin@example.test',fullName:'Kullanıcı yöneticisi',password:adminPassword});
 // İzinli köken ve gizli anahtar.
 const origin='http://localhost:5173',secret='users-integration-secret-'.repeat(3);
 // Ortak oturum doğrulaması.
 const authenticate=buildAuthenticator({db,models,secret});
 // Gerçek router'lar test DB'siyle.
 const authRouter=buildAuthRouter({db,models,secret,origins:[origin]});
 const auditRouter=buildAuditRouter({db,guard:requestGuard([origin]),authenticate,requirePermission});
 const usersRouter=buildUsersRouter({db,secret,guard:requestGuard([origin]),authenticate,requirePermission});
 // Uygulama boş portta.
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter,auditRouter,usersRouter}).listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 // Temel adres.
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 // İstek yardımcısı: geçerli Origin ve X-ERP-Request; key verilirse Idempotency-Key.
 async function request(path,{method='GET',body,cookie,key,headers={}}={}){
  // İstek.
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),
   // Çerez ve anahtar.
   ...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{}),...headers},body:body?JSON.stringify(body):undefined});
  // Yanıt, veri ve yeni çerez.
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 // request sonu.
 }
 // Komut yardımcısı: her çağrıda yeni anahtar (aksi istenmedikçe).
 const command=(path,body,cookie,key=randomUUID())=>request(path,{method:'POST',body,cookie,key});
 // Giriş yardımcısı.
 const login=(email,password)=>request('/auth/login',{method:'POST',body:{email,password}});
 // Giriş sınırı (hesap başına 15 dk'da 10) bu dosyadaki çok sayıda girişte tetiklenmesin diye yalnız test DB'sinde temizlenir.
 const resetThrottle=()=>db.query('DELETE FROM system.login_attempts');
 // Yönetici oturumu.
 let adminCookie=(await login('users-admin@example.test',adminPassword)).cookie;
 // Paylaşılan kayıtlar.
 let viewer,user;
 // Alt test: migration ve kurulum.
 await t.test('Migration adds password flag and idempotency table; bootstrap grants user management',async()=>{
  // Yeni sütun var ve yöneticide false.
  const [flag]=await rows("SELECT must_change_password FROM system.users WHERE id=:id",{id:admin.id});assert.equal(flag.must_change_password,false);
  // Tablo ve tekillik kısıtı var.
  const [constraint]=await rows("SELECT conname FROM pg_constraint WHERE conname='idempotency_records_scope_key_unique'");assert.ok(constraint);
  // Yönetici bütün users.* izinlerine sahip.
  const me=await request('/auth/me',{cookie:adminCookie});for(const code of Object.values(USERS_PERMISSIONS)) assert.ok(me.data.user.permissions.includes(code),code);
 // Alt test sonu.
 });
 // Alt test: rol oluşturma ve izin atama.
 await t.test('Roles are created and receive permissions; protected admin role cannot be weakened',async()=>{
  // Rol oluşturulur (201).
  const created=await command('/users/roles',{code:'viewer',name:'Görüntüleyici'},adminCookie);assert.equal(created.res.status,201);viewer=created.data.item;
  // Yeni rolde izin yok.
  assert.deepEqual([viewer.permission_count,viewer.user_count,viewer.active],[0,0,true]);
  // Aynı kod ikinci kez 409.
  assert.equal((await command('/users/roles',{code:'viewer',name:'Başka'},adminCookie)).data.error,'ROLE_CODE_TAKEN');
  // İzin atanır.
  const assigned=await command(`/users/roles/${viewer.id}/actions/assign-permissions`,{version:viewer.version,permission_codes:['users.users.read']},adminCookie);
  assert.equal(assigned.res.status,200);assert.deepEqual(assigned.data.item.permission_codes,['users.users.read']);viewer=assigned.data.item;
  // Bilinmeyen izin 422.
  assert.equal((await command(`/users/roles/${viewer.id}/actions/assign-permissions`,{version:viewer.version,permission_codes:['yok.izin']},adminCookie)).data.error,'UNKNOWN_PERMISSION');
  // Yönetici rolü: kimliği okunur.
  const [adminRole]=await rows("SELECT id::text AS id,version FROM system.roles WHERE code='system_admin'");
  // Yönetici rolünden yönetim izni kaldırılamaz; rol pasife alınamaz.
  assert.equal((await command(`/users/roles/${adminRole.id}/actions/assign-permissions`,{version:adminRole.version,permission_codes:['users.users.read']},adminCookie)).data.error,'PROTECTED_PERMISSIONS');
  assert.equal((await command(`/users/roles/${adminRole.id}/actions/update`,{version:adminRole.version,active:false},adminCookie)).data.error,'PROTECTED_ROLE');
  // İzin kataloğu ve izni içeren roller.
  const catalog=await request('/users/permissions?q=users.users',{cookie:adminCookie});assert.equal(catalog.res.status,200);
  const read=catalog.data.items.find(item=>item.code==='users.users.read');assert.equal(read.role_count,2);
  const detail=await request('/users/permissions/'+read.id,{cookie:adminCookie});assert.deepEqual(detail.data.item.roles.map(role=>role.code).sort(),['system_admin','viewer']);
 // Alt test sonu.
 });
 // Alt test: kullanıcı oluşturma.
 await t.test('Create user requires Idempotency-Key, stores temporary password hash and audits without secrets',async()=>{
  // Gövde.
  const body={email:'Operator.Bir@Example.TEST',full_name:'Operatör Bir',employee_no:'S-100',temporary_password:temporary,role_codes:['viewer']};
  // Anahtarsız istek 400 ve kayıt yok.
  const missing=await request('/users/users',{method:'POST',body,cookie:adminCookie});assert.equal(missing.res.status,400);assert.equal(missing.data.error,'IDEMPOTENCY_KEY_REQUIRED');
  // Yetki alanı enjekte edilemez.
  assert.equal((await command('/users/users',{...body,active:false},adminCookie)).data.error,'UNKNOWN_FIELD');
  // Bilinmeyen rol 422.
  assert.equal((await command('/users/users',{...body,role_codes:['yok']},adminCookie)).data.error,'UNKNOWN_ROLE');
  // Geçerli istek 201.
  const created=await command('/users/users',body,adminCookie);assert.equal(created.res.status,201);user=created.data.item;
  // Normalleştirilmiş e-posta, rol, bayrak.
  assert.equal(user.email,'operator.bir@example.test');assert.deepEqual(user.roles.map(role=>role.code),['viewer']);assert.equal(user.must_change_password,true);
  // Yanıtta parola/özet yok.
  const text=JSON.stringify(created.data);assert.ok(!text.includes(temporary));assert.ok(!text.includes('hash'));
  // DB'de scrypt özeti; düz parola değil.
  const [stored]=await rows('SELECT password_hash,created_by::text AS created_by FROM system.users WHERE id=:id',{id:user.id});
  assert.match(stored.password_hash,/^scrypt\$/);assert.equal(stored.created_by,admin.id);
  // Aynı e-posta 409 (büyük/küçük harf farkı önemsiz).
  assert.equal((await command('/users/users',{...body,email:'OPERATOR.BIR@example.test',employee_no:null},adminCookie)).data.error,'EMAIL_TAKEN');
  // Aynı sicil no 409.
  assert.equal((await command('/users/users',{...body,email:'baska@example.test'},adminCookie)).data.error,'EMPLOYEE_NO_TAKEN');
  // Audit: oluşturma ve rol ataması; istek kimliği yanıt başlığıyla aynı; parola/özet yok.
  const logs=await rows("SELECT action,request_id,actor_id::text AS actor_id,after FROM core.audit_logs WHERE action IN ('users.user.created','users.user-role.assigned') ORDER BY id");
  assert.deepEqual(logs.map(log=>log.action),['users.user.created','users.user-role.assigned']);
  assert.ok(logs.every(log=>log.request_id===created.res.headers.get('x-request-id')&&log.actor_id===admin.id));
  const auditText=JSON.stringify(logs);assert.ok(!auditText.includes(temporary));assert.ok(!auditText.includes(stored.password_hash));
  // Zorunlu değişiklik bayrağı audit'te maskelenmeden görünür.
  assert.equal(logs[0].after.change_on_next_login,true);assert.deepEqual(logs[0].after.role_codes,['viewer']);
  // İdempotency kaydında düz parola yok.
  const records=await rows('SELECT request_hash,response_body::text AS body FROM core.idempotency_records');assert.ok(records.every(record=>!record.body.includes(temporary)));
 // Alt test sonu.
 });
 // Alt test: tekrar istek koruması.
 await t.test('Same key replays once, different body is rejected, concurrent duplicates create exactly one user',async()=>{
  // İlk istek.
  const key=randomUUID(),body={email:'tekrar@example.test',full_name:'Tekrar',temporary_password:temporary};
  const first=await command('/users/users',body,adminCookie,key);assert.equal(first.res.status,201);
  // Aynı anahtar ve gövde: aynı yanıt, tekrar başlığı, ikinci kullanıcı yok.
  const second=await command('/users/users',body,adminCookie,key);assert.equal(second.res.status,201);assert.equal(second.res.headers.get('idempotency-replayed'),'true');
  assert.equal(second.data.item.id,first.data.item.id);assert.equal(await models.User.count({where:{email:'tekrar@example.test'}}),1);
  // Aynı anahtar, farklı gövde: 409.
  const reused=await command('/users/users',{...body,full_name:'Başka'},adminCookie,key);assert.equal(reused.res.status,409);assert.equal(reused.data.error,'IDEMPOTENCY_KEY_REUSED');
  // Aynı anahtar, farklı geçici parola da farklı istek sayılır (parmak izi özette).
  assert.equal((await command('/users/users',{...body,temporary_password:'Baska-gecici-2026!'},adminCookie,key)).res.status,409);
  // 5 eşzamanlı aynı istek: hepsi 201, tek kullanıcı, tek audit.
  const concurrentKey=randomUUID(),concurrentBody={email:'eszamanli@example.test',full_name:'Eşzamanlı',temporary_password:temporary};
  const results=await Promise.all(Array.from({length:5},()=>command('/users/users',concurrentBody,adminCookie,concurrentKey)));
  assert.ok(results.every(result=>result.res.status===201));assert.equal(new Set(results.map(result=>result.data.item.id)).size,1);
  assert.equal(results.filter(result=>result.res.headers.get('idempotency-replayed')==='true').length,4);
  assert.equal(await models.User.count({where:{email:'eszamanli@example.test'}}),1);
  assert.equal((await rows("SELECT count(*)::int AS n FROM core.audit_logs WHERE action='users.user.created' AND entity_id=:id",{id:results[0].data.item.id}))[0].n,1);
  // Başarısız komut kaydedilmez: aynı anahtarla düzeltilmiş istek işlenir.
  const retryKey=randomUUID();
  assert.equal((await command('/users/users',{email:'duzelt@example.test',full_name:'Düzelt',temporary_password:temporary,role_codes:['yok']},adminCookie,retryKey)).res.status,422);
  assert.equal((await command('/users/users',{email:'duzelt@example.test',full_name:'Düzelt',temporary_password:temporary},adminCookie,retryKey)).res.status,201);
  // Süresi dolmuş anahtar yeni istek sayılır.
  await db.query("UPDATE core.idempotency_records SET expires_at=now()-interval '1 second' WHERE key=:key",{replacements:{key}});
  const expired=await command('/users/users',{email:'yeni-sure@example.test',full_name:'Yeni süre',temporary_password:temporary},adminCookie,key);
  assert.equal(expired.res.status,201);assert.equal(expired.res.headers.get('idempotency-replayed'),null);
  // Kapsam kullanıcı + komut biçiminde saklanır.
  assert.ok((await rows('SELECT DISTINCT scope FROM core.idempotency_records')).every(row=>row.scope.startsWith(`user:${admin.id}:users.`)));
 // Alt test sonu.
 });
 // Yeni kullanıcının çerezleri.
 let userCookie;
 // Alt test: zorunlu parola değişikliği.
 await t.test('Temporary password forces a change before any permissioned endpoint; other sessions are closed',async()=>{
  // Giriş sayaçları sıfırlanır.
  await resetThrottle();
  // Geçici parolayla giriş: başarılı ama bayrak açık.
  const first=await login(user.email,temporary);assert.equal(first.res.status,200);assert.equal(first.data.user.must_change_password,true);
  // İkinci cihaz.
  const other=await login(user.email,temporary);
  // İzinli uç bile kapalı: 403 PASSWORD_CHANGE_REQUIRED; /me açık.
  const blocked=await request('/users/users',{cookie:first.cookie});assert.equal(blocked.res.status,403);assert.equal(blocked.data.error,'PASSWORD_CHANGE_REQUIRED');
  assert.equal((await request('/auth/me',{cookie:first.cookie})).data.user.must_change_password,true);
  // Yanlış mevcut parola 422; aynı parola 422; kısa parola 422.
  assert.equal((await request('/auth/password/change',{method:'POST',cookie:first.cookie,body:{current_password:'Yanlis-parola-2026!',new_password:personal}})).data.error,'CURRENT_PASSWORD_INVALID');
  assert.equal((await request('/auth/password/change',{method:'POST',cookie:first.cookie,body:{current_password:temporary,new_password:temporary}})).data.error,'PASSWORD_REUSED');
  assert.equal((await request('/auth/password/change',{method:'POST',cookie:first.cookie,body:{current_password:temporary,new_password:'kisa'}})).data.error,'PASSWORD_POLICY');
  // Başarılı değişiklik: bayrak kalkar; bu oturum açık kalır.
  const changed=await request('/auth/password/change',{method:'POST',cookie:first.cookie,body:{current_password:temporary,new_password:personal}});
  assert.equal(changed.res.status,200);assert.equal(changed.data.user.must_change_password,false);userCookie=first.cookie;
  // Artık izinli uç açık; diğer cihazın oturumu kapandı.
  assert.equal((await request('/users/users',{cookie:userCookie})).res.status,200);assert.equal((await request('/auth/me',{cookie:other.cookie})).res.status,401);
  // Geçici parola artık çalışmaz; yeni parola çalışır.
  assert.equal((await login(user.email,temporary)).res.status,401);assert.equal((await login(user.email,personal)).res.status,200);
  // Audit: parola/özet yok, kapatılan oturum sayısı var.
  const [log]=await rows("SELECT actor_id::text AS actor_id,before,after FROM core.audit_logs WHERE action='auth.password.changed' AND entity_id=:id",{id:user.id});
  assert.equal(log.actor_id,user.id);assert.equal(log.before.change_on_next_login,true);assert.equal(log.after.change_on_next_login,false);
  assert.equal(log.after.other_sessions_revoked,1);assert.ok(!JSON.stringify(log).includes(personal));
  // İzinsiz kullanıcı yazma komutu yapamaz (viewer yalnız okuma).
  assert.equal((await command('/users/users',{email:'x@example.test',full_name:'X',temporary_password:temporary},userCookie)).res.status,403);
  // Login'in en son oturumu (ikinci başarılı giriş) yeni çerezdir; test bundan sonra userCookie'yi yeniler.
  userCookie=(await login(user.email,personal)).cookie;
 // Alt test sonu.
 });
 // Alt test: B17 — rol izinleri değişince üyelerin oturumu anında düşer; işlemi yapan yöneticinin oturumu kalır.
 await t.test('Role permission change invalidates member sessions immediately; actor session is kept',async()=>{
  // Giriş sayaçları sıfırlanır.
  await resetThrottle();
  // Üye okuyabiliyor.
  assert.equal((await request('/users/users',{cookie:userCookie})).res.status,200);
  // Rol izinleri değişir.
  const assigned=await command(`/users/roles/${viewer.id}/actions/assign-permissions`,{version:viewer.version,permission_codes:['users.roles.read','users.users.read']},adminCookie);
  assert.equal(assigned.res.status,200);viewer=assigned.data.item;assert.equal(viewer.version,2);
  // Üyenin eski oturumu düşer (401); yeniden girişte yeni izin gelir.
  assert.equal((await request('/users/users',{cookie:userCookie})).res.status,401);
  userCookie=(await login(user.email,personal)).cookie;assert.equal((await request('/users/roles',{cookie:userCookie})).res.status,200);
  // Aynı liste tekrar: değişiklik yok, sürüm artmaz, üye oturumu düşmez.
  const same=await command(`/users/roles/${viewer.id}/actions/assign-permissions`,{version:viewer.version,permission_codes:['users.users.read','users.roles.read']},adminCookie);
  assert.equal(same.data.item.version,viewer.version);assert.equal((await request('/users/roles',{cookie:userCookie})).res.status,200);
  // K-072: kişi kendi rollerini değiştiremez.
  const adminSecond=(await login('users-admin@example.test',adminPassword)).cookie;
  const self=(await request('/users/users/'+admin.id,{cookie:adminCookie})).data.item;
  assert.equal((await command(`/users/users/${admin.id}/actions/update`,{version:self.version,role_codes:['system_admin','viewer']},adminCookie)).data.error,'SELF_ROLE_CHANGE');
  // Yönetici kendi rolünün izinlerini değiştirir (korumasız bir izin çıkarılır): kendi oturumu açık kalır, ikinci oturumu düşer.
  const [{id:adminRoleId}]=await rows("SELECT id::text AS id FROM system.roles WHERE code='system_admin'");
  let own=(await request('/users/roles/'+adminRoleId,{cookie:adminCookie})).data.item;
  const reduced=await command(`/users/roles/${own.id}/actions/assign-permissions`,{version:own.version,permission_codes:own.permission_codes.filter(code=>code!=='audit.access-logs.read')},adminCookie);
  assert.equal(reduced.res.status,200);own=reduced.data.item;
  assert.equal((await request('/auth/me',{cookie:adminCookie})).res.status,200);assert.equal((await request('/auth/me',{cookie:adminSecond})).res.status,401);
  // Çıkarılan izin geri eklenir.
  assert.equal((await command(`/users/roles/${own.id}/actions/assign-permissions`,{version:own.version,permission_codes:[...own.permission_codes,'audit.access-logs.read']},adminCookie)).res.status,200);
  // Rol pasife alınınca üyeler izni kaybeder ve oturumları düşer.
  const disabled=await command(`/users/roles/${viewer.id}/actions/update`,{version:viewer.version,active:false},adminCookie);
  assert.equal(disabled.res.status,200);assert.equal(disabled.data.item.active,false);viewer=disabled.data.item;
  assert.equal((await request('/users/roles',{cookie:userCookie})).res.status,401);
  userCookie=(await login(user.email,personal)).cookie;assert.equal((await request('/users/roles',{cookie:userCookie})).res.status,403);
  // Pasif rol yeni kullanıcıya verilemez; geri etkinleştirilir.
  assert.equal((await command('/users/users',{email:'pasif-rol@example.test',full_name:'P',temporary_password:temporary,role_codes:['viewer']},adminCookie)).data.error,'ROLE_INACTIVE');
  viewer=(await command(`/users/roles/${viewer.id}/actions/update`,{version:viewer.version,active:true},adminCookie)).data.item;assert.equal(viewer.active,true);
  // Audit: görüntüleyici rolünün son izin ataması önce/sonra listesiyle (yönetici rolündeki atamalar ayrı kayıttır).
  const [log]=await rows("SELECT before,after FROM core.audit_logs WHERE action='users.role.permissions-assigned' AND entity_id=:id ORDER BY id DESC LIMIT 1",{id:viewer.id});
  assert.deepEqual(log.before.permission_codes,['users.users.read']);assert.deepEqual(log.after.permission_codes,['users.roles.read','users.users.read']);
 // Alt test sonu.
 });
 // Alt test: iyimser kilit.
 await t.test('Stale version is rejected and concurrent updates with different keys let exactly one win',async()=>{
  // Güncel kayıt.
  const current=(await request('/users/users/'+user.id,{cookie:adminCookie})).data.item;
  // Eski sürüm 409.
  const stale=await command(`/users/users/${user.id}/actions/update`,{version:current.version-1,full_name:'Eski sürüm'},adminCookie);
  assert.equal(stale.res.status,409);assert.equal(stale.data.error,'VERSION_CONFLICT');
  // Aynı sürümle iki farklı eşzamanlı düzenleme: biri 200, diğeri 409.
  const results=await Promise.all(['Ad A','Ad B'].map(name=>command(`/users/users/${user.id}/actions/update`,{version:current.version,full_name:name},adminCookie)));
  assert.deepEqual(results.map(result=>result.res.status).sort(),[200,409]);
  // Kazanan değer kaydedilmiş ve sürüm bir artmış.
  const after=(await request('/users/users/'+user.id,{cookie:adminCookie})).data.item;
  assert.equal(after.version,current.version+1);assert.equal(after.full_name,results.find(result=>result.res.status===200).data.item.full_name);
 // Alt test sonu.
 });
 // Alt test: son yönetici koruması.
 await t.test('Self deactivation, last admin removal and concurrent mutual deactivation keep at least one admin',async()=>{
  // Giriş sayaçları sıfırlanır.
  await resetThrottle();
  // Kendini pasife alma 422.
  const self=(await request('/users/users/'+admin.id,{cookie:adminCookie})).data.item;
  assert.equal((await command(`/users/users/${admin.id}/actions/deactivate`,{version:self.version},adminCookie)).data.error,'SELF_DEACTIVATION');
  // Tek yönetici kendi yönetici rolünü kaldıramaz: kişi kendi rollerini değiştiremez (K-072; son yönetici kuralı LAST_ADMIN de korur).
  assert.equal((await command(`/users/users/${admin.id}/actions/update`,{version:self.version,role_codes:['viewer']},adminCookie)).data.error,'SELF_ROLE_CHANGE');
  // İkinci yönetici oluşturulur ve parolasını değiştirir.
  const second=(await command('/users/users',{email:'ikinci-yonetici@example.test',full_name:'İkinci yönetici',temporary_password:temporary,role_codes:['system_admin']},adminCookie)).data.item;
  const secondLogin=await login(second.email,temporary);
  await request('/auth/password/change',{method:'POST',cookie:secondLogin.cookie,body:{current_password:temporary,new_password:personal}});
  // Güncel sürümler.
  const a=(await request('/users/users/'+admin.id,{cookie:adminCookie})).data.item,b=(await request('/users/users/'+second.id,{cookie:adminCookie})).data.item;
  // İki yönetici aynı anda birbirini pasife almaya çalışır.
  const results=await Promise.all([command(`/users/users/${second.id}/actions/deactivate`,{version:b.version},adminCookie),
   // Karşı istek.
   command(`/users/users/${admin.id}/actions/deactivate`,{version:a.version},secondLogin.cookie)]);
  // Tam olarak biri başarılı; diğeri son yönetici kuralına (422) veya düşen oturuma (401) takılır.
  const statuses=results.map(result=>result.res.status);assert.equal(statuses.filter(status=>status===200).length,1,JSON.stringify(results.map(r=>r.data)));
  assert.ok(statuses.every(status=>[200,401,422].includes(status)));
  // En az bir etkin yönetici kalır.
  const [{n}]=await rows(`SELECT count(*)::int AS n FROM system.users u JOIN system.user_roles ur ON ur.user_id=u.id JOIN system.roles r ON r.id=ur.role_id
   WHERE u.active AND r.active AND r.code='system_admin'`);assert.equal(n,1);
  // İkinci yönetici kazandıysa ilk yönetici pasiftir; sonraki adımlar etkin kalan yöneticinin oturumuyla devam eder.
  if(results[1].res.status===200) adminCookie=secondLogin.cookie;
 // Alt test sonu.
 });
 // Alt test: pasife alma ve yeniden etkinleştirme.
 await t.test('Deactivation closes sessions and blocks login; reactivation restores access; both audited with reason',async()=>{
  // Giriş sayaçları sıfırlanır; kullanıcının açık oturumu var.
  await resetThrottle();userCookie=(await login(user.email,personal)).cookie;
  const current=(await request('/users/users/'+user.id,{cookie:adminCookie})).data.item;
  // Pasife alınır.
  const done=await command(`/users/users/${user.id}/actions/deactivate`,{version:current.version,reason:'İşten ayrıldı'},adminCookie);
  assert.equal(done.res.status,200);assert.equal(done.data.item.active,false);
  // Oturum düşer, giriş yapılamaz; tekrar pasife alma 409.
  assert.equal((await request('/auth/me',{cookie:userCookie})).res.status,401);assert.equal((await login(user.email,personal)).res.status,401);
  assert.equal((await command(`/users/users/${user.id}/actions/deactivate`,{version:done.data.item.version},adminCookie)).data.error,'USER_ALREADY_INACTIVE');
  // Oturum DB'de kapatılmış.
  assert.equal((await rows('SELECT count(*)::int AS n FROM system.sessions WHERE user_id=:id AND revoked_at IS NULL',{id:user.id}))[0].n,0);
  // Yeniden etkinleştirilir; giriş çalışır.
  const back=await command(`/users/users/${user.id}/actions/reactivate`,{version:done.data.item.version,reason:'Geri döndü'},adminCookie);
  assert.equal(back.res.status,200);assert.equal(back.data.item.active,true);assert.equal((await login(user.email,personal)).res.status,200);
  // Audit nedenleri.
  const logs=await rows("SELECT action,reason,after FROM core.audit_logs WHERE entity_id=:id AND action IN ('users.user.deactivated','users.user.reactivated') ORDER BY id",{id:user.id});
  assert.deepEqual(logs.map(log=>[log.action,log.reason]),[['users.user.deactivated','İşten ayrıldı'],['users.user.reactivated','Geri döndü']]);
  assert.ok(logs[0].after.sessions_revoked>=1);
 // Alt test sonu.
 });
 // Alt test: geçici parola verme.
 await t.test('Password reset closes sessions and forces a new change; self reset is refused',async()=>{
  // Giriş sayaçları sıfırlanır; kullanıcı oturumu.
  await resetThrottle();userCookie=(await login(user.email,personal)).cookie;
  const current=(await request('/users/users/'+user.id,{cookie:adminCookie})).data.item;
  // Yeni geçici parola.
  const reset=await command(`/users/users/${user.id}/actions/reset-password`,{version:current.version,temporary_password:'Yeni-gecici-2026!'},adminCookie);
  assert.equal(reset.res.status,200);assert.equal(reset.data.item.must_change_password,true);
  // Eski oturum ve eski parola geçersiz; yeni geçici parolayla giriş + zorunlu değişiklik.
  assert.equal((await request('/auth/me',{cookie:userCookie})).res.status,401);assert.equal((await login(user.email,personal)).res.status,401);
  const again=await login(user.email,'Yeni-gecici-2026!');assert.equal(again.data.user.must_change_password,true);
  assert.equal((await request('/users/users',{cookie:again.cookie})).data.error,'PASSWORD_CHANGE_REQUIRED');
  // Kendine geçici parola verilemez.
  const me=(await request('/auth/me',{cookie:adminCookie})).data.user;const self=(await request('/users/users/'+me.id,{cookie:adminCookie})).data.item;
  assert.equal((await command(`/users/users/${me.id}/actions/reset-password`,{version:self.version,temporary_password:'Yeni-gecici-2026!'},adminCookie)).data.error,'SELF_PASSWORD_RESET');
  // Audit'te parola yok.
  const [log]=await rows("SELECT before,after FROM core.audit_logs WHERE action='users.user.password-reset' AND entity_id=:id",{id:user.id});
  // Kullanıcı geçici parolasını daha önce değiştirmişti: önce false, sonra true.
  assert.equal(log.before.change_on_next_login,false);assert.equal(log.after.change_on_next_login,true);assert.ok(!JSON.stringify(log).includes('Yeni-gecici'));
 // Alt test sonu.
 });
 // Alt test: okuma uçları.
 await t.test('List filters, sorting, paging and 404s; responses never contain credentials',async()=>{
  // Arama + sıralama + sayfa.
  const page=await request('/users/users?q=example.test&sort=email&order=desc&limit=2&offset=0',{cookie:adminCookie});
  assert.equal(page.res.status,200);assert.equal(page.data.items.length,2);assert.ok(page.data.total>=5);
  // Azalan sıra artan sıranın tersidir (karşılaştırma DB collation'ına bırakılır).
  const asc=(await request('/users/users?sort=email&order=asc&limit=100',{cookie:adminCookie})).data.items.map(item=>item.id);
  const desc=(await request('/users/users?sort=email&order=desc&limit=100',{cookie:adminCookie})).data.items.map(item=>item.id);
  assert.deepEqual(desc,[...asc].reverse());
  // İkinci sayfa farklı kayıtlar.
  const next=await request('/users/users?q=example.test&sort=email&order=desc&limit=2&offset=2',{cookie:adminCookie});
  assert.ok(next.data.items.every(item=>!page.data.items.some(other=>other.id===item.id)));
  // LIKE özel karakteri desen olarak yorumlanmaz.
  assert.equal((await request('/users/users?q=%25',{cookie:adminCookie})).data.total,0);
  // Rol ve etkinlik süzgeci.
  const viewers=await request('/users/users?role=viewer&active=true',{cookie:adminCookie});assert.ok(viewers.data.items.every(item=>item.roles.some(role=>role.code==='viewer')&&item.active));
  // Geçersiz süzgeç 400; olmayan kayıt 404; biçimsiz kimlik 404.
  assert.equal((await request('/users/users?sort=password_hash',{cookie:adminCookie})).data.error,'INVALID_FILTER');
  assert.equal((await request('/users/users/999999999',{cookie:adminCookie})).res.status,404);assert.equal((await request('/users/roles/abc',{cookie:adminCookie})).res.status,404);
  // Rol listesi sayıları.
  const roles=await request('/users/roles',{cookie:adminCookie});assert.ok(roles.data.items.find(role=>role.code==='viewer').user_count>=1);
  // Hiçbir yanıtta özet veya izin sürümü yok.
  const text=JSON.stringify([page.data,next.data,viewers.data,roles.data]);for(const secret of ['scrypt','password_hash','permission_version','pin_hash']) assert.ok(!text.includes(secret),secret);
  // Rol silme (K-057): atanmış rol ve sistem yöneticisi rolü silinmez; atanmamış rol izin bağlarıyla silinir ve audit'e yazılır.
  const inUse=roles.data.items.find(role=>role.code==='viewer');
  const refused=await command(`/users/roles/${inUse.id}/actions/delete`,{version:inUse.version},adminCookie);
  assert.deepEqual([refused.res.status,refused.data.error],[409,'ROLE_IN_USE']);
  const adminRow=roles.data.items.find(role=>role.code==='system_admin');
  assert.equal((await command(`/users/roles/${adminRow.id}/actions/delete`,{version:adminRow.version},adminCookie)).data.error,'PROTECTED_ROLE');
  let spare=(await command('/users/roles',{code:'gecici_rol',name:'Geçici rol'},adminCookie)).data.item;
  spare=(await command(`/users/roles/${spare.id}/actions/assign-permissions`,{version:spare.version,permission_codes:['users.users.read']},adminCookie)).data.item;
  assert.equal((await command(`/users/roles/${spare.id}/actions/delete`,{version:spare.version+1},adminCookie)).data.error,'VERSION_CONFLICT');
  assert.ok([401,403].includes((await command(`/users/roles/${spare.id}/actions/delete`,{version:spare.version},userCookie)).res.status));
  const gone=await command(`/users/roles/${spare.id}/actions/delete`,{version:spare.version},adminCookie);
  assert.deepEqual([gone.res.status,gone.data.deleted,gone.data.id],[200,true,spare.id]);
  assert.equal((await request('/users/roles/'+spare.id,{cookie:adminCookie})).res.status,404);
  assert.equal((await rows('SELECT count(*)::int AS n FROM system.role_permissions WHERE role_id=CAST(:id AS bigint)',{id:spare.id}))[0].n,0);
  const [deletion]=await rows(`SELECT before FROM core.audit_logs WHERE action='users.role.deleted' AND entity_id=:id`,{id:spare.id});
  assert.deepEqual([deletion.before.code,deletion.before.name,deletion.before.permission_codes],['gecici_rol','Geçici rol',['users.users.read']]);
  // Silinen rolün kodu yeniden kullanılabilir.
  assert.equal((await command('/users/roles',{code:'gecici_rol',name:'Geçici rol'},adminCookie)).res.status,201);
  // Kullanıcı silme ucu yok; yetkinlikler 501.
  assert.equal((await request('/users/users/'+user.id,{method:'DELETE',cookie:adminCookie})).res.status,404);assert.equal((await request('/users/skills',{cookie:adminCookie})).res.status,501);
 // Alt test sonu.
 });
// Ana test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon testi — users modülü, auth parola değişikliği ve idempotency (npm run test:integration).
 * Gerçek PostgreSQL'de doğrulananlar: migration 20261102000100 (sütun, tablo, kısıt) ve ilk yöneticinin users.* izinleri;
 * rol oluşturma/izin atama ve korunan yönetici rolü; kullanıcı oluşturmada anahtar zorunluluğu, kitlesel atama reddi,
 * scrypt özeti, tekillik, audit'te ve tekrar kaydında parola olmaması; aynı anahtarın tek kez işlenmesi, farklı içerikte 409,
 * 5 eşzamanlı aynı istekte tek kullanıcı, başarısız komutun saklanmaması, süresi dolan anahtar; geçici parolada izinli uçların
 * kapalı olması, parola değişikliği kuralları ve diğer oturumların kapanması; B17 (rol izni/etkinliği değişince üye
 * oturumlarının anında düşmesi, işlemi yapan yöneticinin oturumunun kalması); iyimser kilit ve eşzamanlı düzenlemede tek
 * kazanan; kendini pasife alma ve son yönetici kuralları, iki yöneticinin eşzamanlı karşılıklı pasife alma yarışı;
 * pasife alma/yeniden etkinleştirme ve geçici parola verme; liste süzgeç/sıralama/sayfalama ve yanıtlarda gizli alan olmaması.
 * Başlangıçta yalnız *_test DB'si sıfırlanır (test-db.js). Asla üretim DB'sine karşı çalıştırılmaz.
 */
