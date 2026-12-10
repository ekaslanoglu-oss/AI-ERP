// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Sunucunun dinlemeye başlamasını beklemek için.
import { once } from 'node:events';
// Sahte router testleri için.
import express from 'express';
// Tekrar istek koruması.
import { idempotencyKey,canonicalJson,requestHash,executeIdempotent } from '../../src/core/idempotency/execute.js';
// Girdi şemaları.
import { userListQuery,createUserInput,updateUserInput,activationInput,resetPasswordInput,createRoleInput,updateRoleInput,assignPermissionsInput,recordId } from '../../src/modules/users/schemas.js';
// Kayıt kuralları.
import { forbidSelf,ensureAdminRemains,ensureProtectedPermissions,ensureRoleMayChangeActive,ensureGrantable,ensureMayManage,PROTECTED_ADMIN_PERMISSIONS,USERS_PERMISSIONS } from '../../src/modules/users/policies.js';
// Yanıt alan filtreleri.
import { presentUser,presentRole } from '../../src/modules/users/presenter.js';
// Servis (sahte repository ile).
import { createUsersService } from '../../src/modules/users/service.js';
// Route'lar ve controller.
import { createUsersRouter } from '../../src/modules/users/routes.js';
import { createUsersController } from '../../src/modules/users/controller.js';
// Gerçek CSRF ve izin ara katmanları.
import { requirePermission,requestGuard,AuthError } from '../../src/modules/auth/index.js';
// Ortak hata sınıfı.
import { HttpError } from '../../src/core/http-error.js';
// Geçerli bir test anahtarı (UUID biçimi).
const KEY='0f8fad5b-d9cb-469f-a165-70867728950e';
// Sahte transaction: idempotency SQL'ine yanıt verir, çağrıları kaydeder.
function fakeTransaction({existing=null}={}) {
 // Çağrı kaydı.
 const calls=[];
 // Transaction nesnesi.
 return {calls,finished:undefined,sequelize:{query:async(sql,options)=>{
  // Çağrı saklanır.
  calls.push({sql,options});
  // Süresi dolmuş kayıt silme: yok.
  if(sql.startsWith('DELETE')) return [];
  // Ekleme: önceki kayıt varsa çakışma (boş), yoksa yeni kimlik.
  if(sql.startsWith('INSERT')) return existing?[]:[{id:'1'}];
  // Önceki kaydın okunması.
  if(sql.startsWith('SELECT')) return existing?[existing]:[];
  // Tamamlandı güncellemesi.
  return [{id:'1'}];
 }}};
// fakeTransaction sonu.
}
// Test: anahtar biçimi ve kararlı özet.
test('Idempotency key format and canonical request hash',()=>{
 // Eksik anahtar 400 REQUIRED; biçimsiz anahtar 400 INVALID.
 for(const value of [undefined,null,'']) assert.throws(()=>idempotencyKey(value),error=>error.status===400&&error.code==='IDEMPOTENCY_KEY_REQUIRED');
 // Kısa, boşluklu, uzun ve dizi değerler.
 for(const value of ['short','a b c d e f g h i j k l m n','x'.repeat(129),['a'.repeat(20)]]) assert.throws(()=>idempotencyKey(value),error=>error.code==='IDEMPOTENCY_KEY_INVALID');
 // UUID kabul edilir.
 assert.equal(idempotencyKey(KEY),KEY);
 // Anahtar sırası özeti değiştirmez; değer değişince özet değişir.
 assert.equal(canonicalJson({b:1,a:{d:[1,{y:2,x:1}],c:null}}),'{"a":{"c":null,"d":[1,{"x":1,"y":2}]},"b":1}');
 assert.equal(requestHash({a:1,b:2}),requestHash({b:2,a:1}));assert.notEqual(requestHash({a:1}),requestHash({a:2}));
 // undefined alan yok sayılır.
 assert.equal(requestHash({a:1,b:undefined}),requestHash({a:1}));
// Test sonu.
});
// Test: ilk çalıştırma işi yapar ve yanıtı saklar; tekrar aynı yanıtı döndürür; farklı içerik 409.
test('executeIdempotent runs once, replays stored response and rejects key reuse',async()=>{
 // Ortak seçenekler.
 const options={scope:'user:7:users.users.create',key:KEY,requestHash:requestHash({a:1}),actorId:'7'};
 // Transaction'sız çağrı reddedilir.
 await assert.rejects(executeIdempotent(null,options,async()=>({status:200,body:{}})),/transaction/);
 // İlk çalıştırma.
 let runs=0;const first=fakeTransaction();
 // İş bir kez çalışmalı.
 const result=await executeIdempotent(first,options,async()=>{runs++;return {status:201,body:{item:{id:'5'}}};});
 // Sonuç ve saklama sorgusu.
 assert.deepEqual(result,{replayed:false,status:201,body:{item:{id:'5'}}});assert.equal(runs,1);
 // Son sorgu tamamlandı güncellemesi; gövde parametreyle gider (SQL metnine gömülmez).
 const store=first.calls.at(-1);assert.match(store.sql,/status='completed'/);assert.equal(store.options.replacements.body,'{"item":{"id":"5"}}');assert.ok(!store.sql.includes('"item"'));
 // Kayıt varken tekrar: iş çalışmaz, saklanan yanıt döner.
 const replay=fakeTransaction({existing:{request_hash:options.requestHash,status:'completed',response_status:201,response_body:{item:{id:'5'}}}});
 // Tekrar sonucu.
 assert.deepEqual(await executeIdempotent(replay,options,async()=>{runs++;return {status:201,body:{}};}),{replayed:true,status:201,body:{item:{id:'5'}}});assert.equal(runs,1);
 // Aynı anahtar başka içerikle 409 KEY_REUSED.
 const reused=fakeTransaction({existing:{request_hash:requestHash({a:2}),status:'completed',response_status:201,response_body:{}}});
 await assert.rejects(executeIdempotent(reused,options,async()=>({status:201,body:{}})),error=>error.status===409&&error.code==='IDEMPOTENCY_KEY_REUSED');
 // Yalnız 2xx ve nesne gövde saklanabilir (programlama hatası işi geri alır).
 for(const bad of [{status:400,body:{}},{status:200,body:[1]},{status:200},null]) await assert.rejects(executeIdempotent(fakeTransaction(),options,async()=>bad),TypeError);
 // 64 KB üstü yanıt reddedilir.
 await assert.rejects(executeIdempotent(fakeTransaction(),options,async()=>({status:200,body:{x:'x'.repeat(70000)}})),RangeError);
// Test sonu.
});
// Test: kullanıcı komut gövdeleri yalnız izinli alanları kabul eder (kitlesel atama koruması).
test('User payloads reject privilege fields, bad formats and weak temporary passwords',()=>{
 // Geçerli oluşturma gövdesi.
 const valid={email:' Yeni.Kisi@Example.TEST ',full_name:'  Yeni Kişi ',employee_no:' S-001 ',temporary_password:'Gecici-parola-2026',role_codes:['operator','planner']};
 // Normalleştirilmiş değerler.
 assert.deepEqual(createUserInput(valid),{email:'yeni.kisi@example.test',fullName:'Yeni Kişi',employeeNo:'S-001',temporaryPassword:'Gecici-parola-2026',roleCodes:['operator','planner']});
 // Yetki yükseltme alanları reddedilir.
 for(const extra of [{password_hash:'x'},{active:false},{permission_version:9},{must_change_password:false},{id:'1'}])
  assert.throws(()=>createUserInput({...valid,...extra}),error=>error.status===400&&error.code==='UNKNOWN_FIELD');
 // Alan bazlı biçim hataları.
 assert.throws(()=>createUserInput({...valid,email:'gecersiz'}),error=>error.code==='INVALID_EMAIL');
 assert.throws(()=>createUserInput({...valid,full_name:' '}),error=>error.code==='INVALID_FULL_NAME');
 assert.throws(()=>createUserInput({...valid,full_name:'Ad\nSoyad'}),error=>error.code==='INVALID_FULL_NAME');
 assert.throws(()=>createUserInput({...valid,employee_no:'<script>'}),error=>error.code==='INVALID_EMPLOYEE_NO');
 // Rol listesi: tekrar, büyük harf, dizi olmayan değer.
 for(const role_codes of [['a1','a1'],['Admin'],'operator',[1]]) assert.throws(()=>createUserInput({...valid,role_codes}),error=>error.code==='INVALID_ROLE_CODES');
 // Zayıf geçici parola 422.
 assert.throws(()=>createUserInput({...valid,temporary_password:'kisa'}),error=>error.status===422&&error.code==='PASSWORD_POLICY');
 // Güncelleme: sürüm zorunlu, değişiklik alanı zorunlu, e-posta/etkinlik bu uçtan değişmez.
 assert.throws(()=>updateUserInput({version:1}),error=>error.code==='NO_CHANGES');
 for(const version of [undefined,'1',-1,1.5]) assert.throws(()=>updateUserInput({version,full_name:'A'}),error=>error.code==='INVALID_VERSION');
 for(const extra of [{email:'a@b.test'},{active:true},{temporary_password:'Gecici-parola-2026'}]) assert.throws(()=>updateUserInput({version:1,...extra}),error=>error.code==='UNKNOWN_FIELD');
 // Sicil no null ile kaldırılabilir; roller boş listeyle kaldırılabilir.
 assert.deepEqual(updateUserInput({version:3,employee_no:null,role_codes:[]}),{version:3,employeeNo:null,roleCodes:[]});
 // Pasife alma nedeni kırpılır; boş neden null.
 assert.deepEqual(activationInput({version:2,reason:'  Ayrıldı '}),{version:2,reason:'Ayrıldı'});assert.equal(activationInput({version:2,reason:''}).reason,null);
 assert.throws(()=>activationInput({version:2,reason:'x'.repeat(501)}),error=>error.code==='INVALID_REASON');
 // Geçici parola sıfırlama.
 assert.throws(()=>resetPasswordInput({version:1,temporary_password:'kisa'}),error=>error.code==='PASSWORD_POLICY');
 // Yol kimliği: biçimsiz değer 404.
 for(const id of ['abc','0','1 OR 1=1','9'.repeat(19)]) assert.throws(()=>recordId(id),error=>error.status===404);
// Test sonu.
});
// Test: rol gövdeleri ve liste süzgeçleri allowlist ile sınırlıdır.
test('Role payloads and list filters are allowlisted',()=>{
 // Rol kodu biçimi.
 assert.deepEqual(createRoleInput({code:'quality.inspector',name:' Kalite '}),{code:'quality.inspector',name:'Kalite'});
 for(const code of ['A','x','1abc','rol kodu','a'.repeat(65)]) assert.throws(()=>createRoleInput({code,name:'Ad'}),error=>error.code==='INVALID_ROLE_CODE');
 // Rol güncelleme: etkinlik yalnız mantıksal; kod değişmez.
 assert.throws(()=>updateRoleInput({version:0,active:'false'}),error=>error.code==='INVALID_ACTIVE');
 assert.throws(()=>updateRoleInput({version:0,code:'yeni'}),error=>error.code==='UNKNOWN_FIELD');
 assert.throws(()=>updateRoleInput({version:0}),error=>error.code==='NO_CHANGES');
 // İzin listesi tekrarsız ve sıralı.
 assert.deepEqual(assignPermissionsInput({version:0,permission_codes:['users.users.read','audit.audit-logs.read']}).permissionCodes,['audit.audit-logs.read','users.users.read']);
 assert.throws(()=>assignPermissionsInput({version:0,permission_codes:['a.b','a.b']}),error=>error.code==='INVALID_PERMISSION_CODES');
 // Kullanıcı listesi varsayılanları.
 assert.deepEqual(userListQuery({}),{q:null,active:null,role:null,sort:'full_name',order:'asc',limit:50,offset:0});
 // Sıralama SQL'i, bilinmeyen parametre, sınır dışı değerler reddedilir.
 for(const query of [{sort:'password_hash'},{sort:'id; DROP TABLE x'},{order:'up'},{limit:'0'},{limit:'101'},{offset:'-1'},{active:'yes'},{role:"x' OR 1=1"},{page:'2'},{q:['a','b']}])
  assert.throws(()=>userListQuery(query),error=>error instanceof HttpError&&error.status===400&&error.code==='INVALID_FILTER');
// Test sonu.
});
// Test: kayıt kuralları.
test('Record rules: self actions, last admin and protected admin role',()=>{
 // Kendine işlem 422.
 assert.throws(()=>forbidSelf('7','7','SELF_DEACTIVATION'),error=>error.status===422&&error.code==='SELF_DEACTIVATION');assert.doesNotThrow(()=>forbidSelf('7','8','X'));
 // Kalan yönetici yoksa 422 LAST_ADMIN.
 assert.throws(()=>ensureAdminRemains([]),error=>error.code==='LAST_ADMIN');assert.doesNotThrow(()=>ensureAdminRemains(['2']));
 // Yönetici rolünden yönetim izni kaldırılamaz; diğer rollerde serbest.
 assert.throws(()=>ensureProtectedPermissions('system_admin',PROTECTED_ADMIN_PERMISSIONS.filter(code=>code!==USERS_PERMISSIONS.usersUpdate)),error=>error.code==='PROTECTED_PERMISSIONS');
 assert.doesNotThrow(()=>ensureProtectedPermissions('system_admin',[...PROTECTED_ADMIN_PERMISSIONS,'audit.audit-logs.read']));assert.doesNotThrow(()=>ensureProtectedPermissions('planner',[]));
 // Yönetici rolü pasife alınamaz.
 assert.throws(()=>ensureRoleMayChangeActive('system_admin',false),error=>error.code==='PROTECTED_ROLE');assert.doesNotThrow(()=>ensureRoleMayChangeActive('planner',false));
// Test sonu.
});
// Test: yanıtlarda gizli alan yoktur.
test('Presenters expose only allowlisted fields',()=>{
 // Fazladan gizli alanlı satır.
 const row={id:'5',email:'a@b.test',full_name:'Ad',employee_no:null,active:true,must_change_password:true,version:2,created_at:new Date('2026-11-02T08:00:00Z'),updated_at:new Date('2026-11-02T08:00:00Z'),
  roles:[{id:'1',code:'system_admin',name:'Sistem yöneticisi',active:true,secret:'x'}],password_hash:'scrypt$x',pin_hash:'y',permission_version:4,locked_until:null};
 // Kullanıcı yanıtı.
 const user=presentUser(row);
 assert.deepEqual(Object.keys(user),['id','email','full_name','employee_no','active','must_change_password','roles','version','created_at','updated_at']);
 // Gizli değerler hiçbir yerde geçmez.
 const text=JSON.stringify(user);for(const secret of ['scrypt','pin_hash','permission_version','"secret"']) assert.ok(!text.includes(secret));
 // Rol yanıtı: ayrıntıda izin kodları.
 assert.deepEqual(presentRole({id:'1',code:'a',name:'A',active:true,version:0,permission_count:1,user_count:2,permission_codes:['x.y']}).permission_codes,['x.y']);
 assert.equal(presentRole({id:'1',code:'a',name:'A',active:true,version:0}).permission_codes,undefined);
// Test sonu.
});
// Sahte repository: çağrıları kaydeder; servis kurallarını DB'siz denemek için.
function fakeRepository(state) {
 // Çağrı kaydı.
 const calls=[];
 // Kayıt yardımcısı.
 const log=(name,...args)=>{calls.push([name,...args]);};
 // Repository arayüzü.
 return {calls,
  // Transaction: sahte idempotency transaction'ıyla.
  transaction:work=>work(fakeTransaction()),
  // Kilit.
  lockAdministration:async()=>log('lock'),
  // Kullanıcı okuma.
  getUser:async id=>state.users[id]??null,
  // Yöneticiler.
  activeAdminIds:async()=>state.admins,
  // Roller.
  rolesByCodes:async codes=>state.roles.filter(role=>codes.includes(role.code)),
  // Rol ve kullanıcı izinleri (K-072 yetki devri denetimi).
  permissionsOfRoles:async ids=>[...new Set(ids.flatMap(id=>state.rolePermissions?.[id]??[]))],
  userPermissionCodes:async id=>state.userPermissions?.[id]??[],
  // Rol okuma ve izin kodları.
  getRole:async id=>state.roleDetails?.[id]??null,
  permissionsByCodes:async codes=>codes.map((code,index)=>({id:String(index+1),code})),
  // Tekillik.
  emailTaken:async()=>false,employeeNoTaken:async()=>false,
  // Yazmalar.
  updateUser:async(...args)=>{log('updateUser',...args);return {id:args[0],version:args[1]+1};},
  setUserRoles:async(...args)=>{log('setUserRoles',...args);return {added:[],removed:[]};},
  revokeUserSessions:async(...args)=>{log('revoke',...args);return 2;},
  keepSession:async(...args)=>log('keepSession',...args),
  audit:async(entry)=>log('audit',entry.action),
 // Arayüz sonu.
 };
// fakeRepository sonu.
}
// Test: servis kuralları — anahtar zorunluluğu, sürüm çakışması, son yönetici, kendi hesabı, değişmeyen güncelleme.
test('Service enforces key, version, last admin, self rules and skips no-op updates',async()=>{
 // Yönetici rolü.
 const adminRole={id:'1',code:'system_admin',name:'Sistem yöneticisi',active:true};
 // İki kullanıcı: 7 (işlemi yapan yönetici) ve 8 (tek diğer kullanıcı, yönetici).
 const state={admins:['8'],roles:[adminRole,{id:'2',code:'planner',name:'Planlama',active:true},{id:'3',code:'old',name:'Eski',active:false}],
  // Kullanıcılar.
  users:{'8':{id:'8',full_name:'Diğer',employee_no:null,active:true,must_change_password:false,version:4,roles:[adminRole]}}};
 // Servis ve bağlam.
 const repository=fakeRepository(state);const service=createUsersService(repository,{secret:'unit-test-secret-1234567890',hash:async()=>'scrypt$fake'});
 // İşlemi yapan oturum (yönetici: hedefin bütün izinlerine sahip).
 const context={actor:{id:'7',session_id:'70',permissions:Object.values(USERS_PERMISSIONS)},requestId:'req-1',idempotencyKey:KEY};
 // Anahtarsız komut DB'ye gitmeden 400.
 await assert.rejects(service.deactivateUser({...context,idempotencyKey:undefined},'8',{version:4}),error=>error.code==='IDEMPOTENCY_KEY_REQUIRED');
 // Anahtarsız oluşturma: parola özetlenmeden 400.
 await assert.rejects(service.createUser({...context,idempotencyKey:undefined},{email:'a@b.test',full_name:'A',temporary_password:'Gecici-parola-2026'}),error=>error.code==='IDEMPOTENCY_KEY_REQUIRED');
 assert.equal(repository.calls.length,0);
 // Kendini pasife alma 422.
 await assert.rejects(service.deactivateUser({...context,actor:{id:'8',session_id:'80'}},'8',{version:4}),error=>error.code==='SELF_DEACTIVATION');
 // Eski sürüm 409.
 await assert.rejects(service.deactivateUser(context,'8',{version:3}),error=>error.status===409&&error.code==='VERSION_CONFLICT');
 // Tek yönetici pasife alınamaz.
 await assert.rejects(service.deactivateUser(context,'8',{version:4}),error=>error.status===422&&error.code==='LAST_ADMIN');
 // Tek yöneticiden yönetici rolü kaldırılamaz.
 await assert.rejects(service.updateUser(context,'8',{version:4,role_codes:['planner']}),error=>error.code==='LAST_ADMIN');
 // Bilinmeyen rol ve yeni pasif rol 422.
 await assert.rejects(service.updateUser(context,'8',{version:4,role_codes:['system_admin','yok']}),error=>error.code==='UNKNOWN_ROLE');
 await assert.rejects(service.updateUser(context,'8',{version:4,role_codes:['old','system_admin']}),error=>error.code==='ROLE_INACTIVE');
 // Hiçbir yazma yapılmamış olmalı.
 assert.ok(!repository.calls.some(([name])=>['updateUser','setUserRoles','revoke','audit'].includes(name)));
 // Aynı değerlerle güncelleme: yazma ve audit yok, kayıt aynen döner.
 const same=await service.updateUser(context,'8',{version:4,full_name:'Diğer',role_codes:['system_admin']});
 assert.equal(same.status,200);assert.equal(same.body.item.version,4);assert.ok(!repository.calls.some(([name])=>name==='updateUser'||name==='audit'));
 // Başka yönetici varken pasife alma: güncelleme, oturum kapatma ve audit yapılır.
 state.admins=['7','8'];
 const done=await service.deactivateUser(context,'8',{version:4,reason:'Ayrıldı'});assert.equal(done.status,200);
 // Sıra: kilit → güncelleme (izin sürümü artar) → oturum kapatma → audit.
 const names=repository.calls.map(([name])=>name);assert.deepEqual(names.slice(names.lastIndexOf('lock')),['lock','updateUser','revoke','audit']);
 assert.deepEqual(repository.calls.find(([name])=>name==='updateUser')[3],{active:false,bumpPermissionVersion:true});
 // Kendine geçici parola verme 422.
 await assert.rejects(service.resetPassword({...context,actor:{id:'8',session_id:'80'}},'8',{version:4,temporary_password:'Gecici-parola-2026'}),error=>error.code==='SELF_PASSWORD_RESET');
// Test sonu.
});
// Test (K-072): yetki yükseltme yok — sahip olunmayan izin/rol verilemez, daha yetkili hesap veya rol yönetilemez, kişi kendi rollerini değiştiremez.
test('No privilege escalation: grant only held permissions, never manage a more privileged account or role, never change own roles',async()=>{
 // Roller: yönetici (denetim izni dahil) ve planlama.
 const adminRole={id:'1',code:'system_admin',name:'Sistem yöneticisi',active:true}, planner={id:'2',code:'planner',name:'Planlama',active:true};
 const managerPermissions=['users.users.create','users.users.update','users.users.deactivate','users.users.reset-password','users.roles.update',
  'users.roles.assign-permissions','sales.quotes.read'];
 const user=(id,roles,version=1)=>({id,full_name:'Kişi '+id,employee_no:null,active:true,must_change_password:false,version,roles});
 const state={admins:['8'],roles:[adminRole,planner],
  // 7: kullanıcı yöneticisi (yönetici değil), 8: sistem yöneticisi, 9: planlamacı.
  users:{'7':user('7',[planner],2),'8':user('8',[adminRole],4),'9':user('9',[planner])},
  rolePermissions:{'1':[...managerPermissions,'audit.audit-logs.read'],'2':['sales.quotes.read']},
  userPermissions:{'7':['sales.quotes.read'],'8':[...managerPermissions,'audit.audit-logs.read'],'9':['sales.quotes.read']},
  roleDetails:{'1':{...adminRole,version:3,user_count:1,permission_codes:[...managerPermissions,'audit.audit-logs.read']},
   '2':{...planner,version:1,user_count:2,permission_codes:['sales.quotes.read']}}};
 const repository=fakeRepository(state);const service=createUsersService(repository,{secret:'unit-test-secret-1234567890',hash:async()=>'scrypt$fake'});
 const context={actor:{id:'7',session_id:'70',permissions:managerPermissions},requestId:'req-2',idempotencyKey:KEY};
 const denied=code=>error=>error.code===code&&error.status===(code==='SELF_ROLE_CHANGE'?422:403);
 // Yeni hesaba veya mevcut hesaba yönetici rolü verilemez (işlemi yapanda denetim izni yok).
 await assert.rejects(service.createUser(context,{email:'yeni@example.test',full_name:'Yeni',temporary_password:'Gecici-parola-2026',role_codes:['system_admin']}),denied('PERMISSION_NOT_HELD'));
 await assert.rejects(service.updateUser(context,'9',{version:1,role_codes:['planner','system_admin']}),denied('PERMISSION_NOT_HELD'));
 // Yönetici hesabı düzenlenemez, parolası sıfırlanamaz, pasife alınamaz.
 await assert.rejects(service.updateUser(context,'8',{version:4,full_name:'Ele geçirildi'}),denied('TARGET_MORE_PRIVILEGED'));
 await assert.rejects(service.resetPassword(context,'8',{version:4,temporary_password:'Gecici-parola-2026'}),denied('TARGET_MORE_PRIVILEGED'));
 await assert.rejects(service.deactivateUser(context,'8',{version:4}),denied('TARGET_MORE_PRIVILEGED'));
 // Kişi kendi rollerini değiştiremez.
 await assert.rejects(service.updateUser(context,'7',{version:2,role_codes:[]}),denied('SELF_ROLE_CHANGE'));
 // Role sahip olunmayan izin eklenemez; daha yetkili rol düzenlenemez.
 await assert.rejects(service.assignPermissions(context,'2',{version:1,permission_codes:['audit.audit-logs.read','sales.quotes.read']}),denied('PERMISSION_NOT_HELD'));
 await assert.rejects(service.updateRole(context,'1',{version:3,name:'Yönetici'}),denied('TARGET_MORE_PRIVILEGED'));
 // Hiçbir yazma yapılmamış olmalı.
 assert.ok(!repository.calls.some(([name])=>['updateUser','setUserRoles','revoke','audit'].includes(name)));
 // Kendi adını değiştirmek ve kendi yetkisi içindeki hesabı düzenlemek serbest.
 assert.equal((await service.updateUser(context,'7',{version:2,full_name:'Yeni ad'})).status,200);
 assert.equal((await service.updateUser(context,'9',{version:1,full_name:'Planlamacı'})).status,200);
 // Etkin sistem yöneticisi kök yetkidir: kendi rolünden çıkardığı (artık kimsede olmayan) izni geri verebilir, her hesabı yönetebilir.
 const root={roles:['system_admin'],permissions:[]};
 assert.doesNotThrow(()=>ensureGrantable(root,['audit.audit-logs.read']));assert.doesNotThrow(()=>ensureMayManage(root,['audit.audit-logs.read']));
 assert.throws(()=>ensureGrantable({roles:['planner'],permissions:[]},['audit.audit-logs.read']),error=>error.code==='PERMISSION_NOT_HELD');
 assert.throws(()=>ensureMayManage({roles:['planner'],permissions:['sales.quotes.read']},['audit.audit-logs.read']),error=>error.code==='TARGET_MORE_PRIVILEGED');
// Test sonu.
});
// Test: HTTP sırası CSRF → oturum → izin/parola değişikliği; DELETE yok; skills 501; tekrar başlığı.
test('Users routes enforce CSRF, session, permission and pending password change',async t=>{
 // Servis çağrı sayacı.
 let calls=0;
 // Sahte servis: liste ve oluşturma.
 const service={listUsers:async()=>{calls++;return {items:[],total:0,limit:50,offset:0};},
  // Oluşturma: tekrar anahtarı 'replay' ile başlıyorsa tekrar sonucu.
  createUser:async context=>{calls++;return {replayed:context.idempotencyKey.startsWith('replay'),status:201,body:{item:{id:'9'}}};}};
 // Çerez → oturum eşlemesi.
 const sessions={reader:{must_change_password:false,permissions:['users.users.read','users.users.create']},pending:{must_change_password:true,permissions:['users.users.read']},nobody:{must_change_password:false,permissions:[]}};
 // Sahte oturum doğrulaması.
 const authenticate=(req,_res,next)=>{const auth=sessions[req.get('Cookie')];if(!auth)return next(new AuthError(401,'SESSION_REQUIRED'));req.auth={id:'1',session_id:'2',roles:[],...auth};next();};
 // Gerçek CSRF ve izin ara katmanlarıyla router (eksik controller fonksiyonları kullanılmaz).
 const router=createUsersRouter(createUsersController(service),{guard:requestGuard(['http://app.test']),authenticate,requirePermission});
 // Hata işleyicili test uygulaması.
 const app=express();app.use(express.json());app.use('/users',router);app.use((err,_req,res,_next)=>res.status(err.status||500).json({error:err.code}));
 // Sunucu.
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();}));
 // İstek yardımcısı.
 const call=(path,{method='GET',headers={},body}={})=>fetch(`http://127.0.0.1:${server.address().port}/users${path}`,{method,
  // Geçerli CSRF başlıkları + ek başlıklar.
  headers:{'X-ERP-Request':'1',Origin:'http://app.test','Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
 // CSRF başlığı yoksa 403; oturum yoksa 401; izin yoksa 403.
 assert.equal((await call('/users',{headers:{'X-ERP-Request':''}})).status,403);assert.equal((await call('/users')).status,401);
 assert.equal((await call('/users',{headers:{Cookie:'nobody'}})).status,403);
 // Parola değişikliği bekleyen kullanıcı izni olsa da 403 PASSWORD_CHANGE_REQUIRED.
 const pending=await call('/users',{headers:{Cookie:'pending'}});assert.equal(pending.status,403);assert.equal((await pending.json()).error,'PASSWORD_CHANGE_REQUIRED');
 // İzinli okuma 200 ve no-store.
 const ok=await call('/users',{headers:{Cookie:'reader'}});assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'no-store');
 // Başka kökenden komut CSRF ile reddedilir.
 assert.equal((await call('/users',{method:'POST',headers:{Cookie:'reader',Origin:'https://evil.test','Idempotency-Key':KEY},body:{}})).status,403);
 // İlk komut 201, tekrar başlığı yok; tekrar edilen komutta başlık var.
 const created=await call('/users',{method:'POST',headers:{Cookie:'reader','Idempotency-Key':KEY},body:{}});assert.equal(created.status,201);assert.equal(created.headers.get('idempotency-replayed'),null);
 const replayed=await call('/users',{method:'POST',headers:{Cookie:'reader','Idempotency-Key':'replay-'+KEY},body:{}});assert.equal(replayed.status,201);assert.equal(replayed.headers.get('idempotency-replayed'),'true');
 // Silme ucu yok (404); yetkinlikler 501.
 assert.equal((await call('/users/9',{method:'DELETE',headers:{Cookie:'reader'}})).status,404);assert.equal((await call('/skills',{headers:{Cookie:'reader'}})).status,501);
 // Servis yalnız izinli üç istekte çağrıldı.
 assert.equal(calls,3);
// Test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testleri — users modülü ve ortak idempotency katmanı (npm test; DB gerektirmez).
 * Doğrulananlar: Idempotency-Key biçimi ve kararlı istek özeti; işin bir kez çalışıp yanıtın saklanması, tekrarın aynı yanıtı
 * döndürmesi, anahtarın başka içerikle kullanımında 409; komut gövdelerinde yetki alanlarının (password_hash, active,
 * permission_version) reddi; alan bazlı biçim hataları ve parola kuralı; sıralama/süzgeç allowlist'i; kendi hesabında işlem,
 * son yönetici ve korunan yönetici rolü kuralları; presenter'ın gizli alan sızdırmaması; servisin anahtarsız komutta DB'ye
 * gitmemesi, sürüm çakışmasında 409 ve değişmeyen güncellemede yazma/audit üretmemesi; HTTP sırası CSRF → oturum → izin →
 * zorunlu parola değişikliği, DELETE ucunun olmaması, skills'in 501 dönmesi ve Idempotency-Replayed başlığı.
 * Gerçek PostgreSQL davranışı (eşzamanlılık, oturum düşmesi, audit) tests/integration/users.test.js'tedir.
 */
