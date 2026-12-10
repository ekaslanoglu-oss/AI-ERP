// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Bir olayın gerçekleşmesini Promise ile beklemek için.
import { once } from 'node:events';
// Test için küçük HTTP uygulaması.
import express from 'express';
// Denetim izi yazıcısı ve maskeleme.
import { appendAudit,appendAccess,maskSensitive,isSensitiveKey,MASK } from '../../src/core/audit/append.js';
// Süzgeç doğrulayıcıları.
import { auditLogFilter,accessLogFilter,recordId } from '../../src/modules/audit/schemas.js';
// Yanıt alan filtresi.
import { presentAuditLog } from '../../src/modules/audit/presenter.js';
// Route kurucusu.
import { createAuditRouter } from '../../src/modules/audit/routes.js';
// Gerçek izin ve CSRF ara katmanları.
import { requirePermission,requestGuard,AuthError } from '../../src/modules/auth/index.js';
// Ortak hata sınıfı.
import { HttpError } from '../../src/core/http-error.js';
// SQL çağrısını yakalayan sahte transaction.
function fakeTransaction() {
 // Son sorgunun SQL'i ve parametreleri.
 const calls=[];
 // requireTransaction 'finished' alanına bakar; sorgu ID döndürür.
 return {calls,finished:undefined,sequelize:{query:async(sql,options)=>{calls.push({sql,options});return [{id:'1'}];}}};
// fakeTransaction sonu.
}
// Test: hassas alanlar her derinlikte maskelenir; benzer ama hassas olmayan adlar korunur.
test('Sensitive keys are masked at every depth without masking look-alike names',()=>{
 // İç içe ve dizili örnek veri.
 const masked=maskSensitive({password_hash:'x',passwordHash:'x',nested:{token:'t',items:[{apiKey:'k',pin_code:'1'}]},shipping:'kargo',spinner:'a',email:'a@b.test'});
 // Hassas alanlar maskelenmeli.
 assert.equal(masked.password_hash,MASK);assert.equal(masked.passwordHash,MASK);assert.equal(masked.nested.token,MASK);
 // Dizi içindeki hassas alanlar da maskelenmeli.
 assert.equal(masked.nested.items[0].apiKey,MASK);assert.equal(masked.nested.items[0].pin_code,MASK);
 // 'shipping' ve 'spinner' içinde 'pin' geçse de korunmalı.
 assert.equal(masked.shipping,'kargo');assert.equal(masked.spinner,'a');assert.equal(isSensitiveKey('shipping_date'),false);
 // Tarih ve BIGINT JSON'a uygun metne çevrilmeli.
 assert.deepEqual(maskSensitive({at:new Date('2026-10-30T00:00:00Z'),big:9007199254740993n}),{at:'2026-10-30T00:00:00.000Z',big:'9007199254740993'});
// Test sonu.
});
// Test: düz nesne olmayan, sonsuz veya aşırı derin veri reddedilir.
test('Non-plain, non-finite and too deep values are rejected',()=>{
 // Model benzeri sınıf örneği reddedilmeli (gizli alan taşıyabilir).
 class Model { constructor(){this.password_hash='x';} }
 // Her biri hata fırlatmalı.
 for(const value of [new Model(),new Map(),{n:Infinity},{f:()=>1}]) assert.throws(()=>maskSensitive(value));
 // 10 seviye iç içe nesne reddedilmeli.
 let deep={};for(let i=0;i<10;i++)deep={child:deep};assert.throws(()=>maskSensitive(deep));
// Test sonu.
});
// Test: appendAudit transaction'sız, eksik veya biçimsiz girdide SQL çalıştırmadan reddeder.
test('appendAudit refuses missing transaction and invalid entries before running SQL',async()=>{
 // Geçerli temel girdi.
 const base={action:'test.item.created',entityType:'system.users',entityId:'1',after:{name:'A'},requestId:'req-1',actorId:'5'};
 // Transaction yok veya bitmiş.
 await assert.rejects(appendAudit(null,base),/transaction/);await assert.rejects(appendAudit({finished:'commit'},base),/transaction/);
 // Her biri SQL'e gitmeden reddedilmeli.
 const transaction=fakeTransaction();
 // Biçimsiz eylem, varlık tipi, boş istek kimliği, aktörsüz kullanıcı işlemi, boş değişiklik, uzun neden.
 for(const entry of [{...base,action:'Created'},{...base,entityType:'users'},{...base,requestId:''},{...base,actorId:null,actorKind:'user'},
  {...base,after:null},{...base,reason:'x'.repeat(1001)},{...base,actorKind:'robot'}]) await assert.rejects(appendAudit(transaction,entry));
 // 64 KB üstü veri reddedilmeli.
 await assert.rejects(appendAudit(transaction,{...base,after:{text:'x'.repeat(70000)}}),RangeError);
 // Hiç sorgu çalışmamış olmalı.
 assert.equal(transaction.calls.length,0);
// Test sonu.
});
// Test: appendAudit maskelenmiş JSON'u parametreyle yazar; aktör türü ID'ye göre seçilir.
test('appendAudit writes masked JSON through parameters and derives actor kind',async()=>{
 // Sahte transaction.
 const transaction=fakeTransaction();
 // Kullanıcı işlemi: aktör ID'si var.
 assert.equal(await appendAudit(transaction,{action:'auth.session.created',entityType:'system.sessions',entityId:12,requestId:'r',actorId:'7',
  // Belirteç alanı maskelenmeli.
  after:{token_hash:'a'.repeat(64),user_id:'7'}}),'1');
 // Parametreler okunur.
 const {sql,options}=transaction.calls[0];
 // Değerler SQL metnine gömülmemeli; parametre olarak gitmeli.
 assert.ok(!sql.includes('a'.repeat(64)));assert.equal(options.transaction,transaction);
 // JSON maskelenmiş olmalı; aktör türü 'user', kimlik metne çevrilmiş olmalı.
 assert.deepEqual(JSON.parse(options.replacements.after),{token_hash:MASK,user_id:'7'});assert.equal(options.replacements.kind,'user');assert.equal(options.replacements.entityId,'12');
 // Sistem işlemi: aktör yok.
 await appendAudit(transaction,{action:'system.role.created',entityType:'system.roles',entityId:'1',requestId:'cli:1',before:{a:1}});
 // Aktör türü 'system', aktör null olmalı.
 assert.equal(transaction.calls[1].options.replacements.kind,'system');assert.equal(transaction.calls[1].options.replacements.actor,null);
 // Okuma izi: kullanıcı zorunlu.
 await assert.rejects(appendAccess(transaction,{resourceType:'core.files',resourceId:'1'}));
 // Geçerli okuma izi yazılır.
 assert.equal(await appendAccess(transaction,{resourceType:'core.files',resourceId:'1',userId:'7',purpose:'İnceleme'}),'1');
// Test sonu.
});
// Test: süzgeçler yalnız izinli parametreleri ve geçerli değerleri kabul eder.
test('Filters accept only allowlisted parameters and bounded values',()=>{
 // Varsayılanlar: sayfa 50, süzgeç yok.
 assert.deepEqual(auditLogFilter({}),{from:null,to:null,limit:50,beforeId:null,entityType:null,entityId:null,actorId:null,action:null});
 // Geçerli süzgeçler normalleşir.
 const filter=auditLogFilter({entity_type:'system.sessions',actor_id:'7',from:'2026-10-01',limit:'100',before_id:'99'});
 // Değerler doğru okunmalı.
 assert.equal(filter.entityType,'system.sessions');assert.equal(filter.limit,100);assert.equal(filter.from,'2026-10-01T00:00:00.000Z');
 // Bilinmeyen parametre, sıralama denemesi, dizi, sınır dışı sayfa, bozuk tarih, ters aralık, SQL denemesi, BIGINT üstü kimlik.
 for(const query of [{sort:'id'},{order:'asc'},{entity_type:['a.b','c.d']},{limit:'0'},{limit:'101'},{from:'dün'},
  {from:'2026-10-02',to:'2026-10-01'},{entity_type:"system.users' OR 1=1"},{actor_id:'99999999999999999999'},{action:{}}])
  // Her biri 400 INVALID_FILTER fırlatmalı.
  assert.throws(()=>auditLogFilter(query),error=>error instanceof HttpError&&error.status===400&&error.code==='INVALID_FILTER');
 // Okuma izi süzgeci kendi parametrelerini kabul eder, denetim izininkileri reddeder.
 assert.equal(accessLogFilter({user_id:'3'}).userId,'3');assert.throws(()=>accessLogFilter({actor_id:'3'}));
 // Biçimsiz kimlik 404 (var olmayan kayıtla aynı).
 assert.throws(()=>recordId('abc'),error=>error.status===404);assert.equal(recordId('42'),'42');
// Test sonu.
});
// Test: presenter yalnız izinli alanları döndürür; aktör e-postası sızmaz.
test('Presenter returns only allowlisted fields and no actor e-mail',()=>{
 // DB satırı fazladan alanlarla.
 const row={id:'5',occurred_at:new Date('2026-10-30T10:00:00Z'),action:'a.b',entity_type:'system.users',entity_id:'1',before:null,after:{x:1},
  // İstek, aktör ve sızmaması gereken alanlar.
  request_id:'r',reason:null,actor_kind:'user',actor_id:'7',actor_name:'Ad',actor_email:'gizli@example.test',created_by:'7'};
 // Biçimlenmiş kayıt.
 const item=presentAuditLog(row);
 // Alan listesi sabit olmalı.
 assert.deepEqual(Object.keys(item),['id','occurred_at','action','entity_type','entity_id','before','after','request_id','reason','actor']);
 // E-posta geçmemeli; zaman ISO metni olmalı.
 assert.ok(!JSON.stringify(item).includes('gizli'));assert.equal(item.occurred_at,'2026-10-30T10:00:00.000Z');
// Test sonu.
});
// Test: HTTP yüzeyi sırayla CSRF, oturum, izin uygular; değiştiren veya silen uç yoktur.
test('Audit routes enforce CSRF, session and permission; no mutating endpoint exists',async t=>{
 // Servis çağrılarını sayan sahte controller.
 let calls=0;const ok=(_req,res)=>{calls++;res.json({items:[],next_before_id:null});};
 // Çerezdeki değere göre kullanıcı belirleyen sahte oturum doğrulaması.
 const authenticate=(req,_res,next)=>{const cookie=req.get('Cookie');if(!cookie)return next(new AuthError(401,'SESSION_REQUIRED'));
  // 'reader' çerezi okuma iznine sahip; diğerleri izinsiz (yönetici rolü olsa da).
  req.auth={roles:['system_admin'],must_change_password:false,permissions:cookie==='reader'?['audit.audit-logs.read']:[]};next();};
 // Gerçek CSRF ve izin ara katmanlarıyla router.
 const router=createAuditRouter({listAuditLogs:ok,getAuditLog:ok,listAccessLogs:ok,getAccessLog:ok},{guard:requestGuard(['http://app.test']),authenticate,requirePermission});
 // Test uygulaması: router ve basit hata işleyici.
 const app=express();app.use('/audit',router);app.use((err,_req,res,_next)=>res.status(err.status||500).json({error:err.code}));
 // Boş portta başlatılır; test sonunda kapatılır.
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();}));
 // İstek yardımcısı: varsayılan olarak geçerli başlıklar.
 const call=(path,{method='GET',headers={}}={})=>fetch(`http://127.0.0.1:${server.address().port}/audit${path}`,{method,headers:{'X-ERP-Request':'1',Origin:'http://app.test',...headers}});
 // Başlıksız istek 403 (CSRF), oturumsuz istek 401.
 assert.equal((await call('/audit-logs',{headers:{'X-ERP-Request':''}})).status,403);assert.equal((await call('/audit-logs')).status,401);
 // İzinsiz kullanıcı (rol adı yönetici olsa da) 403; izinli kullanıcı 200.
 assert.equal((await call('/audit-logs',{headers:{Cookie:'nobody'}})).status,403);assert.equal((await call('/audit-logs',{headers:{Cookie:'reader'}})).status,200);
 // Denetim izni okuma kaydı iznini kapsamaz.
 assert.equal((await call('/access-logs',{headers:{Cookie:'reader'}})).status,403);
 // Değiştirme/silme denemeleri 404; servis çağrılmamalı.
 for(const method of ['POST','PUT','PATCH','DELETE']) assert.equal((await call('/audit-logs/1',{method,headers:{Cookie:'reader'}})).status,404);
 // Yalnız izinli tek GET servise ulaşmış olmalı.
 assert.equal(calls,1);
// Test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testleri — audit modülü ve denetim izi yazıcısı (npm test; DB gerektirmez).
 * Doğrulananlar: hassas alanların her derinlikte maskelenmesi ve benzer adların yanlışlıkla maskelenmemesi; transaction'sız
 * veya biçimsiz kaydın SQL'e gitmeden reddi; değerlerin SQL metnine gömülmeden parametreyle gitmesi; süzgeç allowlist'i
 * (sıralama/SQL/dizi/sınır dışı değer reddi); presenter'ın kişisel alan sızdırmaması; HTTP sırası CSRF → oturum → izin
 * ve değiştiren/silen ucun bulunmaması. Gerçek PostgreSQL davranışı tests/integration/audit.test.js'tedir.
 */
