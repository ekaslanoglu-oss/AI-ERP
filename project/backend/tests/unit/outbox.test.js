// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Sunucunun dinlemeye başlamasını beklemek için.
import { once } from 'node:events';
// Sahte router testleri için.
import express from 'express';
// Olay yazıcısı ve payload doğrulaması.
import { appendEvent,eventPayloadJson } from '../../src/core/outbox/append.js';
// Abone kaydı.
import { createSubscriberRegistry } from '../../src/core/outbox/registry.js';
// Tüketici yardımcıları.
import { retryDelaySeconds,deliveryErrorCode,OutboxHandlerError } from '../../src/core/outbox/consumer.js';
// Çalıştırıcı.
import { createOutboxRunner } from '../../src/core/outbox/runner.js';
// settings girdi şemaları, presenter, servis, route ve controller.
import { deliveryListQuery,retryInput,recordId } from '../../src/modules/settings/schemas.js';
import { presentDelivery,presentDeliveryPage } from '../../src/modules/settings/presenter.js';
import { createSettingsService } from '../../src/modules/settings/service.js';
import { createSettingsRouter } from '../../src/modules/settings/routes.js';
import { createSettingsController } from '../../src/modules/settings/controller.js';
// Gerçek CSRF ve izin ara katmanları.
import { requirePermission,requestGuard,AuthError } from '../../src/modules/auth/index.js';
// Geçerli bir test anahtarı (UUID biçimi).
const KEY='0f8fad5b-d9cb-469f-a165-70867728950e';
// Sahte transaction: SQL çağrılarını kaydeder.
function fakeTransaction() {
 // Çağrı kaydı.
 const calls=[];
 // Transaction nesnesi.
 return {calls,finished:undefined,sequelize:{query:async(sql,options)=>{calls.push({sql,options});return [{id:'1'}];}}};
// fakeTransaction sonu.
}
// Geçerli olay girdisi.
const EVENT={eventName:'test.outbox.happened',aggregateType:'test.items',aggregateId:'42',aggregateVersion:3,payload:{quantity:'10.500',lines:[{no:1}]},correlationId:'req-1',actorId:'7'};
// Test: payload doğrulaması hassas anahtarı maskelemez, reddeder.
test('Event payload rejects sensitive keys, non-JSON values and oversize data',()=>{
 // Düz nesne kabul edilir; NUMERIC metin olarak korunur, BIGINT ve tarih metne çevrilir.
 assert.equal(eventPayloadJson({quantity:'10.500',id:12n,at:new Date('2026-11-03T00:00:00Z')}),'{"quantity":"10.500","id":"12","at":"2026-11-03T00:00:00.000Z"}');
 // Hassas anahtar kökte, iç içe veya camelCase olarak reddedilir.
 for(const payload of [{password:'x'},{user:{accessToken:'x'}},{items:[{pin:'1'}]},{apiKey:'x'},{password_hash:'x'}])
  assert.throws(()=>eventPayloadJson(payload),/hassas alan/);
 // Benzer ama hassas olmayan ad kabul edilir ('shipping' içinde 'pin' yakalanmaz).
 assert.doesNotThrow(()=>eventPayloadJson({shipping_date:'2026-11-03'}));
 // Kök dizi/ilkel, sınıf örneği, fonksiyon ve NaN reddedilir.
 for(const payload of [[],'x',null]) assert.throws(()=>eventPayloadJson(payload),/nesne olmalı/);
 assert.throws(()=>eventPayloadJson({map:new Map()}),/düz nesne/);assert.throws(()=>eventPayloadJson({f:()=>1}),/JSON/);assert.throws(()=>eventPayloadJson({n:NaN}),/sonlu/);
 // 64 KB üstü reddedilir.
 assert.throws(()=>eventPayloadJson({text:'x'.repeat(70000)}),RangeError);
// Test sonu.
});
// Test: abone kaydı.
test('Subscriber registry validates names, rejects duplicates and lists subscribers per event',()=>{
 // Kayıt.
 const registry=createSubscriberRegistry(), handle=async()=>{};
 // Geçersiz ad, olay listesi ve işleyici.
 assert.throws(()=>registry.register({name:'Bad Name',events:['a.b.c'],handle}),/Abone adı/);
 assert.throws(()=>registry.register({name:'test.one',events:['a.b'],handle}),/olay listesi/);
 assert.throws(()=>registry.register({name:'test.one',events:['a.b.c']}),/işleyicisi/);
 // İki abone; biri sırasız.
 registry.register({name:'test.zeta',events:['a.b.c','x.y.z'],handle});registry.register({name:'test.alpha',events:['a.b.c'],handle,ordered:false});
 // Aynı ad ikinci kez reddedilir.
 assert.throws(()=>registry.register({name:'test.zeta',events:['a.b.c'],handle}),/zaten kayıtlı/);
 // Olay başına sıralı abone listesi.
 assert.deepEqual(registry.subscribersFor('a.b.c'),['test.alpha','test.zeta']);assert.deepEqual(registry.subscribersFor('x.y.z'),['test.zeta']);
 assert.deepEqual(registry.subscribersFor('q.q.q'),[]);assert.deepEqual(registry.unorderedNames(),['test.alpha']);
 // Tanım değiştirilemez.
 assert.equal(Object.isFrozen(registry.get('test.zeta')),true);
// Test sonu.
});
// Test: olay yazıcısı transaction'da çalışır, aboneler için teslim satırı açar.
test('appendEvent requires a transaction, validates fields and opens one delivery per subscriber',async()=>{
 // Kayıt: bir abone.
 const registry=createSubscriberRegistry();registry.register({name:'test.effect',events:['test.outbox.happened'],handle:async()=>{}});
 // Transaction yoksa veya bitmişse reddedilir.
 await assert.rejects(appendEvent(null,EVENT,{registry}),/transaction/);await assert.rejects(appendEvent({finished:'commit'},EVENT,{registry}),/transaction/);
 // Geçersiz alanlar SQL'e gitmeden reddedilir.
 for(const change of [{eventName:'bad'},{aggregateType:'items'},{aggregateVersion:-1},{aggregateVersion:1.5},{correlationId:''},{schemaVersion:0},{actorId:'abc'}]) {
  // Her durumda yeni sahte transaction.
  const transaction=fakeTransaction();await assert.rejects(appendEvent(transaction,{...EVENT,...change},{registry}),TypeError);assert.equal(transaction.calls.length,0);
 // Döngü sonu.
 }
 // Hassas payload hiç SQL çalıştırmadan reddedilir.
 const rejected=fakeTransaction();await assert.rejects(appendEvent(rejected,{...EVENT,payload:{token:'x'}},{registry}),/hassas/);assert.equal(rejected.calls.length,0);
 // Geçerli olay: olay + teslim INSERT'i, aynı transaction ve olay kimliği.
 const transaction=fakeTransaction(), result=await appendEvent(transaction,EVENT,{registry});
 assert.match(result.eventId,/^[0-9a-f-]{36}$/);assert.deepEqual(result.subscribers,['test.effect']);assert.equal(transaction.calls.length,2);
 assert.match(transaction.calls[0].sql,/INSERT INTO core\.outbox_events/);assert.match(transaction.calls[1].sql,/INSERT INTO core\.event_deliveries/);
 for(const call of transaction.calls) {assert.equal(call.options.transaction,transaction);assert.equal(call.options.replacements.eventId,result.eventId);}
 // Payload parametre olarak JSON metni gider (SQL'e gömülmez).
 assert.equal(transaction.calls[0].options.replacements.payload,'{"quantity":"10.500","lines":[{"no":1}]}');
 // Abonesi olmayan olay yalnız olay satırı yazar.
 const lonely=fakeTransaction();await appendEvent(lonely,{...EVENT,eventName:'test.outbox.ignored'},{registry});assert.equal(lonely.calls.length,1);
// Test sonu.
});
// Test: yeniden deneme aralığı ve hata kodu.
test('Retry delay doubles from 30 s up to 1 h; only safe error codes are stored',()=>{
 // Deneme 1..9 için bekleme.
 assert.deepEqual([1,2,3,4,5,6,7,8,9].map(retryDelaySeconds),[30,60,120,240,480,960,1920,3600,3600]);
 // Abone kodu, SQLSTATE ve diğerleri.
 assert.equal(deliveryErrorCode(new OutboxHandlerError('STOCK_LOCKED')),'STOCK_LOCKED');
 assert.equal(deliveryErrorCode({original:{code:'23505'}}),'DB_23505');assert.equal(deliveryErrorCode(new Error('secret SQL text')),'HANDLER_FAILED');
 // Biçimsiz kod genel koda düşer (ham mesaj asla kod olmaz).
 assert.equal(new OutboxHandlerError('bad code; DROP').code,'HANDLER_FAILED');assert.equal(deliveryErrorCode({code:'ECONNRESET'}),'ECONNRESET');
// Test sonu.
});
// Test: çalıştırıcı ayarları ve durdurma.
test('Outbox runner validates settings and stops cleanly',async()=>{
 // DB yoksa veya aralık geçersizse oluşturulmaz.
 assert.throws(()=>createOutboxRunner({}),/DB/);assert.throws(()=>createOutboxRunner({db:{transaction(){}},intervalMs:10}),/aralığı/);
 // Hiç teslim döndürmeyen sahte DB; tur sayısı.
 let queries=0; const db={transaction(){},query:async()=>{queries++;return [];}};
 // Sessiz log.
 const runner=createOutboxRunner({db,intervalMs:100,logger:{warn(){},error(){}}});
 // Başlar, bir tur atar, durur.
 runner.start();assert.equal(runner.running,true);await new Promise(resolve=>setTimeout(resolve,50));await runner.stop();assert.equal(runner.running,false);
 // Tur: kiralama dolumu + alma sorguları.
 assert.ok(queries>=2);const after=queries;await new Promise(resolve=>setTimeout(resolve,200));assert.equal(queries,after);
// Test sonu.
});
// Test: settings girdi şemaları.
test('Failed delivery filters default to dead; retry requires version and reason',()=>{
 // Varsayılan süzgeç.
 assert.deepEqual(deliveryListQuery({}),{status:'dead',subscriber:null,eventName:null,beforeId:null,limit:50});
 // Geçerli süzgeçler.
 assert.deepEqual(deliveryListQuery({status:'pending',subscriber:'stock.reserve',event_name:'a.b.c',before_id:'10',limit:'5'}),{status:'pending',subscriber:'stock.reserve',eventName:'a.b.c',beforeId:'10',limit:5});
 // Bilinmeyen parametre/durum, biçimsiz değerler ve dizi değer reddedilir.
 for(const query of [{x:'1'},{status:'all'},{subscriber:'Bad'},{event_name:'a.b'},{before_id:'0'},{limit:'0'},{limit:'101'},{status:['dead']}])
  assert.throws(()=>deliveryListQuery(query),error=>error.status===400&&error.code==='INVALID_FILTER');
 // Kimlik biçimi 404.
 assert.throws(()=>recordId('abc'),error=>error.status===404);
 // Yeniden deneme: gerekçe zorunlu, alan allowlist'i, sürüm.
 assert.deepEqual(retryInput({version:2,reason:'  Abone düzeltildi  '}),{version:2,reason:'Abone düzeltildi'});
 assert.throws(()=>retryInput({version:2}),error=>error.code==='REASON_REQUIRED');assert.throws(()=>retryInput({version:2,reason:'  '}),error=>error.code==='REASON_REQUIRED');
 assert.throws(()=>retryInput({version:2,reason:'x'.repeat(501)}),error=>error.code==='INVALID_REASON');
 assert.throws(()=>retryInput({version:2,reason:'ok',status:'pending'}),error=>error.code==='UNKNOWN_FIELD');
 assert.throws(()=>retryInput({version:'2',reason:'ok'}),error=>error.code==='INVALID_VERSION');
// Test sonu.
});
// Örnek teslim satırı.
const ROW={id:'5',event_id:'e1',subscriber:'test.effect',status:'dead',attempts:8,next_attempt_at:null,lease_until:null,lease_token:'secret-token',last_error_code:'HANDLER_FAILED',
 last_error_at:new Date('2026-11-03T10:00:00Z'),processed_at:null,blocked_by:null,version:9,created_at:new Date('2026-11-03T09:00:00Z'),updated_at:new Date('2026-11-03T10:00:00Z'),
 event_name:'test.outbox.happened',schema_version:1,aggregate_type:'test.items',aggregate_id:'42',aggregate_version:3,occurred_at:new Date('2026-11-03T09:00:00Z')};
// Test: presenter kiralama belirtecini sızdırmaz; payload yalnız ayrıntıda.
test('Delivery presenter hides lease token and exposes payload only in detail',()=>{
 // Liste görünümü.
 const item=presentDelivery(ROW);assert.equal(JSON.stringify(item).includes('secret-token'),false);assert.equal(item.event.payload,undefined);
 assert.equal(item.last_error_at,'2026-11-03T10:00:00.000Z');
 // Ayrıntı görünümü.
 const detail=presentDelivery({...ROW,payload:{a:1},correlation_id:'req-1',actor_id:'7',actor_name:'Yönetici'});
 assert.deepEqual(detail.event.payload,{a:1});assert.deepEqual(detail.event.actor,{id:'7',name:'Yönetici'});
 // Sayfa imleci limit+1 satırdan.
 assert.equal(presentDeliveryPage([ROW,{...ROW,id:'4'},{...ROW,id:'3'}],2).next_before_id,'4');assert.equal(presentDeliveryPage([ROW],2).next_before_id,null);
// Test sonu.
});
// Test: yeniden deneme servisi anahtar, sürüm ve durum kurallarını uygular.
test('Retry service enforces key, version and dead-only rule before writing',async()=>{
 // Sahte repository: SQL çağrılarını sayar.
 const writes=[], audits=[]; let row={...ROW};
 const transaction={finished:undefined,sequelize:{query:async sql=>sql.startsWith('INSERT')?[{id:'1'}]:sql.startsWith('SELECT')?[]:[{id:'1'}]}};
 const repository={transaction:work=>work(transaction),getDelivery:async()=>row,retryDelivery:async(...args)=>{writes.push(args);return {id:'5',version:10};},
  audit:async entry=>{audits.push(entry);},listDeliveries:async()=>[]};
 // Servis (boş abone kaydı).
 const service=createSettingsService(repository,{registry:createSubscriberRegistry()});
 const context={actor:{id:'1'},requestId:'req-9',idempotencyKey:KEY};
 // Anahtarsız 400; gerekçesiz 400.
 await assert.rejects(service.retryFailedDelivery({...context,idempotencyKey:undefined},'5',{version:9,reason:'x'}),error=>error.code==='IDEMPOTENCY_KEY_REQUIRED');
 await assert.rejects(service.retryFailedDelivery(context,'5',{version:9}),error=>error.code==='REASON_REQUIRED');
 // Eski sürüm 409; 'dead' olmayan 409.
 await assert.rejects(service.retryFailedDelivery(context,'5',{version:8,reason:'x'}),error=>error.status===409&&error.code==='VERSION_CONFLICT');
 row={...ROW,status:'pending'};await assert.rejects(service.retryFailedDelivery(context,'5',{version:9,reason:'x'}),error=>error.code==='DELIVERY_NOT_DEAD');
 assert.equal(writes.length,0);assert.equal(audits.length,0);
 // Geçerli istek: yazma + gerekçeli audit.
 row={...ROW};const result=await service.retryFailedDelivery(context,'5',{version:9,reason:'Abone düzeltildi'});
 assert.equal(result.status,200);assert.equal(writes.length,1);assert.equal(audits[0].action,'settings.failed-delivery.retried');assert.equal(audits[0].reason,'Abone düzeltildi');
 assert.deepEqual(audits[0].after,{status:'pending',attempts:0});
// Test sonu.
});
// Test: HTTP sırası CSRF → oturum → izin; okuma izni yeniden denemeye yetmez; diğer kaynaklar 501.
test('Settings routes enforce CSRF, session and separate read/retry permissions',async t=>{
 // Servis çağrı sayacı.
 let calls=0;
 const service={listFailedDeliveries:async()=>{calls++;return {items:[],next_before_id:null};},getFailedDelivery:async()=>{calls++;return {item:{}};},
  retryFailedDelivery:async context=>{calls++;return {replayed:context.idempotencyKey.startsWith('replay'),status:200,body:{item:{id:'5'}}};}};
 // Çerez → oturum.
 const sessions={reader:{must_change_password:false,permissions:['settings.failed-deliveries.read']},
  operator:{must_change_password:false,permissions:['settings.failed-deliveries.read','settings.failed-deliveries.retry']},nobody:{must_change_password:false,permissions:[]}};
 // Sahte oturum doğrulaması.
 const authenticate=(req,_res,next)=>{const auth=sessions[req.get('Cookie')];if(!auth)return next(new AuthError(401,'SESSION_REQUIRED'));req.auth={id:'1',session_id:'2',roles:[],...auth};next();};
 // Gerçek CSRF ve izin ara katmanlarıyla router.
 const router=createSettingsRouter(createSettingsController(service),{guard:requestGuard(['http://app.test']),authenticate,requirePermission});
 const app=express();app.use(express.json());app.use('/settings',router);app.use((err,_req,res,_next)=>res.status(err.status||500).json({error:err.code}));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();}));
 // İstek yardımcısı.
 const call=(path,{method='GET',headers={},body}={})=>fetch(`http://127.0.0.1:${server.address().port}/settings${path}`,{method,
  headers:{'X-ERP-Request':'1',Origin:'http://app.test','Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
 // CSRF 403, oturum yok 401, izin yok 403.
 assert.equal((await call('/failed-deliveries',{headers:{'X-ERP-Request':''}})).status,403);assert.equal((await call('/failed-deliveries')).status,401);
 assert.equal((await call('/failed-deliveries',{headers:{Cookie:'nobody'}})).status,403);
 // Okuma izni: liste/ayrıntı 200 ve no-store; yeniden deneme 403.
 const list=await call('/failed-deliveries',{headers:{Cookie:'reader'}});assert.equal(list.status,200);assert.equal(list.headers.get('cache-control'),'no-store');
 assert.equal((await call('/failed-deliveries/5',{headers:{Cookie:'reader'}})).status,200);
 assert.equal((await call('/failed-deliveries/5/actions/retry',{method:'POST',headers:{Cookie:'reader','Idempotency-Key':KEY},body:{}})).status,403);
 // Yeniden deneme izni: 200; tekrar başlığı.
 assert.equal((await call('/failed-deliveries/5/actions/retry',{method:'POST',headers:{Cookie:'operator','Idempotency-Key':KEY},body:{}})).status,200);
 const replayed=await call('/failed-deliveries/5/actions/retry',{method:'POST',headers:{Cookie:'operator','Idempotency-Key':'replay-'+KEY},body:{}});
 assert.equal(replayed.headers.get('idempotency-replayed'),'true');
 // Silme yok 404; uygulanmamış kaynaklar 501.
 assert.equal((await call('/failed-deliveries/5',{method:'DELETE',headers:{Cookie:'operator'}})).status,404);
 // Sistem ayarları kendi iznini ister (K-139). Saklama politikaları bilinçli olarak yok (K-117); /definitions artık 501 değil (neden listeleri; bu testte tanım okuyucusu bağlı değil → 404).
 assert.equal((await call('/settings',{headers:{Cookie:'operator'}})).status,403);
 assert.equal((await call('/retention-policies',{headers:{Cookie:'operator'}})).status,501);
 assert.equal((await call('/definitions/scrap-reasons',{headers:{Cookie:'operator'}})).status,404);
 // Servis yalnız izinli dört istekte çağrıldı.
 assert.equal(calls,4);
// Test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testleri — outbox çekirdeği ve settings/failed-deliveries (npm test; DB gerektirmez).
 * Doğrulananlar: payload'da hassas anahtarın maskelenmeyip reddedilmesi, JSON/boyut sınırları; abone kaydının ad/olay
 * doğrulaması ve tekrar kaydı reddi; appendEvent'in transaction'sız çalışmaması, geçersiz alanda SQL'e gitmemesi, olay ve
 * teslim satırını aynı transaction'da yazması; yeniden deneme aralığı (30 sn → 1 sa) ve güvenli hata kodu; çalıştırıcının
 * durdurulduktan sonra tur atmaması; liste süzgeci (varsayılan dead) ve zorunlu gerekçe; presenter'ın lease_token
 * sızdırmaması; yeniden deneme servisinin anahtar/sürüm/yalnız-dead kurallarını yazmadan önce uygulaması; HTTP sırası ve
 * okuma/yeniden deneme izinlerinin ayrı olması. Gerçek PostgreSQL davranışı tests/integration/outbox.test.js'tedir.
 */
