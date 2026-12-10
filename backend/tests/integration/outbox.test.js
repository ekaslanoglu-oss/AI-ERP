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
// Auth router'ı, ilk yönetici ve ara katmanlar.
import { buildAuthRouter,bootstrapAdmin,buildAuthenticator,requestGuard,requirePermission } from '../../src/modules/auth/index.js';
// Diğer router'lar (createApp'in env'den gerçek router kurmaması için verilir).
import { buildAuditRouter } from '../../src/modules/audit/index.js';
import { buildUsersRouter } from '../../src/modules/users/index.js';
import { buildSettingsRouter } from '../../src/modules/settings/index.js';
// Outbox çekirdeği.
import { appendEvent,createSubscriberRegistry,OutboxHandlerError,createOutboxRunner } from '../../src/core/outbox/index.js';
import { claimDeliveries } from '../../src/core/outbox/dispatcher.js';
import { processDelivery } from '../../src/core/outbox/consumer.js';
// Test DB adresi (güvenlik kilidi yardımcıda) ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// Ana test: outbox gerçek PostgreSQL ve HTTP ile.
test('Outbox: SQL, worker and failed-delivery HTTP integration',async t=>{
 // Test DB'si sıfırlanır ve migration'lar (20261103000100 dahil) baştan uygulanır.
 await resetTestDatabase();
 // Eşzamanlı işleyiciler için birden çok bağlantılı havuz.
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 // Modeller; sunucu sonra atanır.
 const models=initModels(db);let server;
 // Test sonunda sunucu ve bağlantı kapatılır.
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 // Satır okuma yardımcısı.
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 // Yalnız test DB'sinde: abone etkisinin yazıldığı geçici tablo (her test dosyası başında şema düşürülür).
 await db.query('CREATE TABLE core.outbox_test_effects (id BIGSERIAL PRIMARY KEY, event_id UUID NOT NULL, subscriber TEXT NOT NULL, aggregate_id TEXT NOT NULL, aggregate_version INTEGER NOT NULL)');
 // Nesne kimliği → hata modu ('before': etkiden önce, 'after': etkiden sonra hata).
 const failures=new Map();
 // Deneme abonesi: etkiyi verilen transaction'la yazar.
 const effect=name=>async({event,transaction})=>{
  // Hata modu: nesnenin tümü için veya 'kimlik@sürüm' için.
  const mode=failures.get(event.aggregateId+'@'+event.aggregateVersion)??failures.get(event.aggregateId);
  // Etkiden önce hata.
  if(mode==='before') throw new OutboxHandlerError('TEST_FAILED');
  // Etki.
  await db.query('INSERT INTO core.outbox_test_effects(event_id,subscriber,aggregate_id,aggregate_version) VALUES(CAST(:id AS uuid),:name,:aggregate,:version)',
   {transaction,replacements:{id:event.eventId,name,aggregate:event.aggregateId,version:event.aggregateVersion}});
  // Etkiden sonra hata (etki de geri alınmalı).
  if(mode==='after') throw new Error('kişisel veri içerebilecek ham mesaj');
 // effect sonu.
 };
 // Test abone kaydı: sıralı ve sırasız aboneler.
 const registry=createSubscriberRegistry();
 registry.register({name:'test.effect',events:['test.outbox.happened'],handle:effect('test.effect')});
 registry.register({name:'test.free',events:['test.outbox.free'],handle:effect('test.free'),ordered:false});
 // Olay yazma yardımcısı: kendi transaction'ında.
 const append=(aggregateId,aggregateVersion,{eventName='test.outbox.happened',payload={note:'ok'},actorId=null}={})=>db.transaction(transaction=>
  appendEvent(transaction,{eventName,aggregateType:'test.items',aggregateId,aggregateVersion,payload,correlationId:'it-'+randomUUID(),actorId},{registry}));
 // Tek tur işleyici (çalıştırıcıyla aynı fonksiyonlar).
 const runner=createOutboxRunner({db,registry,batchSize:10,logger:{warn(){},error(){}}});
 // Teslim satırı.
 const delivery=async(eventId,subscriber='test.effect')=>(await rows('SELECT id::text AS id,status,attempts,version,last_error_code,next_attempt_at FROM core.event_deliveries WHERE event_id=CAST(:eventId AS uuid) AND subscriber=:subscriber',{eventId,subscriber}))[0];
 // Bekleyen teslimi hemen alınabilir yapar (yeniden deneme beklemesini atlamak için; yalnız test DB).
 const dueNow=id=>db.query("UPDATE core.event_deliveries SET next_attempt_at=now() WHERE id=CAST(:id AS bigint) AND status='pending'",{replacements:{id}});
 // Etki sayısı.
 const effects=async aggregateId=>(await rows('SELECT count(*)::int AS n FROM core.outbox_test_effects WHERE aggregate_id=:aggregateId',{aggregateId}))[0].n;
 // Yönetici ve HTTP uygulaması.
 const adminPassword='Outbox-admin-password-2026!';
 const admin=await bootstrapAdmin(db,models,{email:'outbox-admin@example.test',fullName:'Outbox yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='outbox-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret});
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter({db,guard,authenticate,requirePermission}),
  usersRouter:buildUsersRouter({db,secret,guard,authenticate,requirePermission}),settingsRouter:buildSettingsRouter({db,guard,authenticate,requirePermission,registry})}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 // İstek yardımcısı.
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  // İstek.
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  // Yanıt, veri ve çerez.
  return {res,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 // request sonu.
 }
 // Yönetici oturumu.
 const adminCookie=(await request('/auth/login',{method:'POST',body:{email:'outbox-admin@example.test',password:adminPassword}})).cookie;
 // Yeniden deneme komutu.
 const retry=(id,body,key=randomUUID())=>request(`/settings/failed-deliveries/${id}/actions/retry`,{method:'POST',body,cookie:adminCookie,key});
 // Alt test: migration.
 await t.test('Migration creates outbox tables, constraints, triggers and grants permissions through bootstrap',async()=>{
  // Migration kaydı.
  assert.equal((await rows(`SELECT 1 FROM public."SequelizeMeta" WHERE name='20261103000100-core-outbox.js'`)).length,1);
  // Tekillik kısıtları.
  const constraints=(await rows(`SELECT conname FROM pg_constraint WHERE conname IN ('event_deliveries_event_subscriber_unique','processed_events_event_subscriber_unique','outbox_events_event_id_unique')`)).map(row=>row.conname).sort();
  assert.deepEqual(constraints,['event_deliveries_event_subscriber_unique','outbox_events_event_id_unique','processed_events_event_subscriber_unique']);
  // Yönetici yeni izinlere sahip.
  const me=await request('/auth/me',{cookie:adminCookie});
  for(const code of ['settings.failed-deliveries.read','settings.failed-deliveries.retry']) assert.ok(me.data.user.permissions.includes(code),code);
 // Alt test sonu.
 });
 // Alt test: AT02.
 await t.test('AT02: rolled back business transaction leaves no event or delivery; committed one does',async()=>{
  // İş + olay aynı transaction'da, sonra hata.
  let eventId;
  await assert.rejects(db.transaction(async transaction=>{
   // Olay yazılır.
   ({eventId}=await appendEvent(transaction,{eventName:'test.outbox.happened',aggregateType:'test.items',aggregateId:'at02',aggregateVersion:1,payload:{},correlationId:'at02'},{registry}));
   // Son adım hata verir.
   throw new Error('son adım hatası');
  // Transaction sonu.
  }),/son adım/);
  // Ne olay ne teslim kaldı.
  assert.equal((await rows('SELECT 1 FROM core.outbox_events WHERE event_id=CAST(:eventId AS uuid)',{eventId})).length,0);
  assert.equal((await rows('SELECT 1 FROM core.event_deliveries WHERE event_id=CAST(:eventId AS uuid)',{eventId})).length,0);
  // Commit edilen olay ve bekleyen teslim.
  const committed=await append('at02',2,{actorId:admin.id});const row=await delivery(committed.eventId);
  assert.equal(row.status,'pending');assert.equal(row.attempts,0);
  const [event]=await rows('SELECT actor_id::text AS actor_id,created_by::text AS created_by,payload FROM core.outbox_events WHERE event_id=CAST(:id AS uuid)',{id:committed.eventId});
  assert.deepEqual([event.actor_id,event.created_by,event.payload],[admin.id,admin.id,{note:'ok'}]);
  // Teslim edilir.
  await runner.runOnce();assert.equal((await delivery(committed.eventId)).status,'done');assert.equal(await effects('at02'),1);
 // Alt test sonu.
 });
 // Alt test: hassas payload.
 await t.test('Sensitive payload is rejected and rolls back the whole business transaction',async()=>{
  // Önceki olay sayısı.
  const [{n:before}]=await rows('SELECT count(*)::int AS n FROM core.outbox_events');
  // Hassas anahtar → hata → hiçbir şey yazılmaz.
  await assert.rejects(append('secret',1,{payload:{customer:{access_token:'abc'}}}),/hassas/);
  assert.equal((await rows('SELECT count(*)::int AS n FROM core.outbox_events'))[0].n,before);
 // Alt test sonu.
 });
 // Alt test: salt-ekleme.
 await t.test('Append-only triggers reject UPDATE, DELETE and TRUNCATE on events and processed proofs',async()=>{
  // Örnek olay (işlenmiş; kanıtı var).
  const {eventId}=await append('immutable',1);await runner.runOnce();
  // Olay değiştirilemez/silinemez.
  for(const sql of [`UPDATE core.outbox_events SET payload='{}' WHERE event_id=CAST(:eventId AS uuid)`,'DELETE FROM core.outbox_events WHERE event_id=CAST(:eventId AS uuid)',
   `UPDATE core.processed_events SET subscriber='x.y' WHERE event_id=CAST(:eventId AS uuid)`,'DELETE FROM core.processed_events WHERE event_id=CAST(:eventId AS uuid)'])
   await assert.rejects(db.query(sql,{replacements:{eventId}}),error=>error.original?.code==='42501');
  // TRUNCATE de reddedilir.
  for(const table of ['core.outbox_events','core.processed_events']) await assert.rejects(db.query('TRUNCATE '+table+' CASCADE'),error=>error.original?.code==='42501');
 // Alt test sonu.
 });
 // Alt test: eşzamanlı işleyiciler.
 await t.test('Two workers processing 50 events concurrently apply each effect exactly once',async()=>{
  // 50 olay (farklı nesneler).
  const ids=[];for(let index=0;index<50;index++) ids.push((await append('bulk-'+index,1)).eventId);
  // İki işleyici: alınacak teslim kalmayana kadar tur atar.
  const worker=createOutboxRunner({db,registry,batchSize:5,logger:{warn(){},error(){}}});
  const drain=async runnerInstance=>{let total=0;for(;;){const counts=await runnerInstance.runOnce();total+=counts.done+counts.duplicate;if(!counts.claimed) return total;}};
  const [first,second]=await Promise.all([drain(runner),drain(worker)]);
  // Toplam 50; ikisi de iş yaptı (SKIP LOCKED paylaştırdı).
  assert.equal(first+second,50);
  // Her olay tam bir kez: etki, kanıt ve done.
  const [stats]=await rows(`SELECT count(*)::int AS effects,count(DISTINCT event_id)::int AS events FROM core.outbox_test_effects WHERE aggregate_id LIKE 'bulk-%'`);
  assert.deepEqual([stats.effects,stats.events],[50,50]);
  const [proofs]=await rows('SELECT count(*)::int AS n FROM core.processed_events WHERE event_id = ANY(ARRAY[:ids]::uuid[])',{ids});assert.equal(proofs.n,50);
  const statuses=await rows('SELECT status,count(*)::int AS n FROM core.event_deliveries WHERE event_id = ANY(ARRAY[:ids]::uuid[]) GROUP BY status',{ids});
  assert.deepEqual(statuses,[{status:'done',n:50}]);
 // Alt test sonu.
 });
 // Alt test: kiralama dolumu.
 await t.test('Expired lease is reclaimed; the stale holder cannot apply a second effect',async()=>{
  // Olay kiralanır ama işlenmez (işleyici çöktü).
  const {eventId}=await append('lease',1);
  const [stale]=(await claimDeliveries(db,{batchSize:100,leaseSeconds:60})).filter(item=>item.event_id===eventId);assert.ok(stale);
  // Kiralama sürerken başka işleyici almaz.
  assert.equal((await claimDeliveries(db,{batchSize:100})).filter(item=>item.event_id===eventId).length,0);
  // Kiralama süresi dolar (yalnız test DB'sinde zaman ileri alınır).
  await db.query(`UPDATE core.event_deliveries SET lease_until=now()-interval '1 second' WHERE id=CAST(:id AS bigint)`,{replacements:{id:stale.id}});
  // Yeni tur yeniden alır ve işler; deneme 2.
  await runner.runOnce();const row=await delivery(eventId);assert.equal(row.status,'done');assert.equal(row.attempts,2);
  // Eski sahip geç kalırsa sonuç 'lost'; etki tek.
  assert.equal(await processDelivery(db,stale,{registry}),'lost');assert.equal(await effects('lease'),1);
 // Alt test sonu.
 });
 // Alt test: etkiden sonra hata.
 await t.test('Failure after the effect rolls back effect and proof; only an error code is stored',async()=>{
  // Etkiden sonra hata veren olay.
  failures.set('after-effect','after');const {eventId}=await append('after-effect',1);
  // Tur: yeniden denenecek.
  await runner.runOnce();const row=await delivery(eventId);
  assert.equal(row.status,'pending');assert.equal(row.attempts,1);assert.equal(row.last_error_code,'HANDLER_FAILED');
  // İleri tarihli (yaklaşık 30 sn sonra).
  const [{wait}]=await rows('SELECT EXTRACT(EPOCH FROM next_attempt_at-now())::int AS wait FROM core.event_deliveries WHERE id=CAST(:id AS bigint)',{id:row.id});assert.ok(wait>20&&wait<=30,String(wait));
  // Etki ve kanıt yok; ham mesaj hiçbir sütunda yok.
  assert.equal(await effects('after-effect'),0);assert.equal((await rows('SELECT 1 FROM core.processed_events WHERE event_id=CAST(:eventId AS uuid)',{eventId})).length,0);
  assert.equal((await rows(`SELECT 1 FROM core.event_deliveries d WHERE d.id=CAST(:id AS bigint) AND d::text LIKE '%ham mesaj%'`,{id:row.id})).length,0);
  // Zamanı gelince ve hata giderilince işlenir.
  failures.delete('after-effect');await dueNow(row.id);await runner.runOnce();assert.equal((await delivery(eventId)).status,'done');assert.equal(await effects('after-effect'),1);
 // Alt test sonu.
 });
 // Alt test: dead ve yeniden deneme.
 let deadEventId,deadDelivery;
 await t.test('Eight failures make a delivery dead; retry needs reason, is audited and idempotent',async()=>{
  // Sürekli hata veren olay.
  failures.set('dead','before');({eventId:deadEventId}=await append('dead',1,{payload:{lot:'L-1',quantity:'4.000'}}));
  // 8 deneme.
  for(let attempt=1;attempt<=8;attempt++){const row=await delivery(deadEventId);await dueNow(row.id);await runner.runOnce();}
  deadDelivery=await delivery(deadEventId);assert.equal(deadDelivery.status,'dead');assert.equal(deadDelivery.attempts,8);assert.equal(deadDelivery.last_error_code,'TEST_FAILED');
  assert.equal(deadDelivery.next_attempt_at,null);
  // Liste (varsayılan dead) ve ayrıntı.
  const list=await request('/settings/failed-deliveries',{cookie:adminCookie});assert.equal(list.res.status,200);
  const listed=list.data.items.find(item=>item.id===deadDelivery.id);assert.ok(listed);assert.equal(listed.event.payload,undefined);assert.equal(JSON.stringify(list.data).includes('lease_token'),false);
  const detail=await request('/settings/failed-deliveries/'+deadDelivery.id,{cookie:adminCookie});assert.deepEqual(detail.data.item.event.payload,{lot:'L-1',quantity:'4.000'});
  // Gerekçesiz 400; eski sürüm 409.
  assert.equal((await retry(deadDelivery.id,{version:deadDelivery.version})).data.error,'REASON_REQUIRED');
  assert.equal((await retry(deadDelivery.id,{version:deadDelivery.version-1,reason:'x'})).data.error,'VERSION_CONFLICT');
  // Hata giderilir; yeniden deneme 200, bekleyen, deneme 0.
  failures.delete('dead');const key=randomUUID(),body={version:deadDelivery.version,reason:'Abone hatası giderildi'};
  const retried=await retry(deadDelivery.id,body,key);assert.equal(retried.res.status,200);assert.equal(retried.data.item.status,'pending');assert.equal(retried.data.item.attempts,0);
  // Aynı anahtarla tekrar: aynı yanıt, ikinci yazma yok.
  const replay=await retry(deadDelivery.id,body,key);assert.equal(replay.res.headers.get('idempotency-replayed'),'true');assert.equal(replay.data.item.version,retried.data.item.version);
  // Artık dead değil: yeni anahtarla 409.
  assert.equal((await retry(deadDelivery.id,{version:retried.data.item.version,reason:'tekrar'})).data.error,'DELIVERY_NOT_DEAD');
  // Audit: tek kayıt, gerekçe ve aktör.
  const audits=await rows(`SELECT reason,actor_id::text AS actor_id,before,after FROM core.audit_logs WHERE action='settings.failed-delivery.retried' AND entity_id=:id`,{id:deadDelivery.id});
  assert.equal(audits.length,1);assert.equal(audits[0].reason,'Abone hatası giderildi');assert.equal(audits[0].actor_id,admin.id);assert.equal(audits[0].before.last_error_code,'TEST_FAILED');
  // İşlenir; etki tek.
  await runner.runOnce();assert.equal((await delivery(deadEventId)).status,'done');assert.equal(await effects('dead'),1);
 // Alt test sonu.
 });
 // Alt test: işlenmiş olayın yeniden denenmesi.
 await t.test('Retrying an already processed event does not repeat the effect',async()=>{
  // İşlenmiş olay; teslim satırı yapay olarak dead yapılır (ör. kanıt yazılmış ama durum güncellenememiş varsayımı; yalnız test DB).
  const {eventId}=await append('processed-twice',1);await runner.runOnce();assert.equal(await effects('processed-twice'),1);
  await db.query(`UPDATE core.event_deliveries SET status='dead',processed_at=NULL,attempts=8,last_error_code='LEASE_EXPIRED' WHERE event_id=CAST(:eventId AS uuid)`,{replacements:{eventId}});
  const row=await delivery(eventId);
  // Yeniden deneme ve işleme: sonuç 'duplicate', etki hâlâ tek.
  assert.equal((await retry(row.id,{version:row.version,reason:'Kanıt var, durum düzeltilecek'})).res.status,200);
  const counts=await runner.runOnce();assert.equal(counts.duplicate,1);assert.equal((await delivery(eventId)).status,'done');assert.equal(await effects('processed-twice'),1);
 // Alt test sonu.
 });
 // Alt test: sıra koruması.
 await t.test('Ordering guard: a newer event waits while an older one is not done, even when the older one is dead',async()=>{
  // v1 hata verir; v2 sırada.
  failures.set('ordered','before');const v1=await append('ordered',1),v2=await append('ordered',2);
  await runner.runOnce();
  // v1 denendi, v2 hiç alınmadı.
  assert.equal((await delivery(v1.eventId)).attempts,1);assert.equal((await delivery(v2.eventId)).attempts,0);
  // Ekran: v2 bekliyor ve önündeki teslim v1.
  const v1Delivery=await delivery(v1.eventId),pending=await request('/settings/failed-deliveries?status=pending&subscriber=test.effect',{cookie:adminCookie});
  assert.equal(pending.data.items.find(item=>item.event.id===v2.eventId).blocked_by,v1Delivery.id);
  // v1 dead olur (yalnız test DB'sinde doğrudan); v2 yine alınmaz.
  await db.query(`UPDATE core.event_deliveries SET status='dead',next_attempt_at=NULL WHERE id=CAST(:id AS bigint)`,{replacements:{id:v1Delivery.id}});
  await runner.runOnce();assert.equal((await delivery(v2.eventId)).attempts,0);
  // v1 düzeltilip yeniden denenir: önce v1, sonraki turda v2.
  failures.delete('ordered');const dead=await delivery(v1.eventId);
  assert.equal((await retry(dead.id,{version:dead.version,reason:'Sıra açılıyor'})).res.status,200);
  await runner.runOnce();assert.equal((await delivery(v1.eventId)).status,'done');
  await runner.runOnce();assert.equal((await delivery(v2.eventId)).status,'done');
  // Etkiler sürüm sırasıyla yazıldı.
  assert.deepEqual((await rows(`SELECT aggregate_version FROM core.outbox_test_effects WHERE aggregate_id='ordered' ORDER BY id`)).map(row=>row.aggregate_version),[1,2]);
  // Sırasız abone: eski olay hata verse de yenisi işlenir.
  failures.set('free@1','before');const free1=await append('free',1,{eventName:'test.outbox.free'}),free2=await append('free',2,{eventName:'test.outbox.free'});
  await runner.runOnce();assert.equal((await delivery(free1.eventId,'test.free')).status,'pending');assert.equal((await delivery(free2.eventId,'test.free')).status,'done');
  failures.delete('free@1');
 // Alt test sonu.
 });
 // Alt test: geç eklenen abone.
 await t.test('A subscriber registered later does not receive earlier events',async()=>{
  // Abone eklenmeden önce yazılan olay.
  const old=await append('late',1);
  registry.register({name:'test.late',events:['test.outbox.happened'],handle:effect('test.late')});
  const fresh=await append('late',2);
  // Eski olayda geç abone için teslim yok; yenisinde var.
  assert.equal(await delivery(old.eventId,'test.late'),undefined);assert.equal((await delivery(fresh.eventId,'test.late')).status,'pending');
  await runner.runOnce();await runner.runOnce();assert.equal((await delivery(fresh.eventId,'test.late')).status,'done');
 // Alt test sonu.
 });
 // Alt test: zamanlayıcıyla çalışan işleyici ve kapanış.
 await t.test('Timer-driven runner processes new events and stops cleanly',async()=>{
  // Kısa aralıklı çalıştırıcı.
  const timed=createOutboxRunner({db,registry,intervalMs:100,logger:{warn(){},error(){}}});timed.start();
  // Olay yazılır; işlenmesi beklenir (en çok 5 sn).
  const {eventId}=await append('timed',1);let status;
  for(let wait=0;wait<50 && status!=='done';wait++){await new Promise(resolve=>setTimeout(resolve,100));status=(await delivery(eventId)).status;}
  // Durdurulur; işlenmiş.
  await timed.stop();assert.equal(status,'done');
  // Kiralamada kalmış teslim yok.
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.event_deliveries WHERE status='processing'`))[0].n,0);
 // Alt test sonu.
 });
// Ana test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon testi — outbox (npm run test:integration; yalnız *_test DB, ALLOW_TEST_DB_WRITES=1).
 * Gerçek PostgreSQL'de doğrulananlar: migration ve izinler; AT02 (iş geri alınırsa olay/teslim de geri alınır); hassas
 * payload reddi; salt-ekleme trigger'ları; iki işleyicinin 50 olayı eşzamanlı işlemesinde her etkinin tam bir kez yazılması;
 * süresi dolan kiralamanın yeniden alınması ve eski sahibin ikinci etki üretememesi; etkiden sonra hata çıkınca etkinin ve
 * kanıtın geri alınması, yalnız hata kodunun yazılması; 8 hatadan sonra 'dead', açıklamalı/idempotent/audit'li yeniden
 * deneme; işlenmiş olayın yeniden denenmesinde çift etki olmaması; sıra koruması (B10) ve sırasız abone; geç eklenen
 * abonenin eski olayları almaması; zamanlayıcılı çalıştırıcının işlemesi ve düzgün durması.
 * Abone etkisi yalnız test DB'sinde oluşturulan core.outbox_test_effects tablosuna yazılır. Test, zamanı ileri almak için
 * teslim satırlarını doğrudan günceller; bu yalnız test DB'sinde yapılır.
 */
