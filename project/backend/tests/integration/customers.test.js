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
import { buildAccountingRouter,buildPartyOperations } from '../../src/modules/accounting/index.js';
import { buildSalesRouter } from '../../src/modules/sales/index.js';
// Rollback senaryosu için servis ve repository (son adımı bozulmuş).
import { createSalesService } from '../../src/modules/sales/service.js';
import { createSalesRepository } from '../../src/modules/sales/repository.js';
// Test DB adresi ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// Ana test: cari ve müşteri gerçek PostgreSQL ve HTTP ile.
test('Parties and customers: SQL and HTTP integration',async t=>{
 // Test DB'si sıfırlanır; migration'lar (20261104000100 dahil) baştan uygulanır.
 await resetTestDatabase();
 // Eşzamanlı istekler için havuz.
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 // Satır okuma yardımcısı.
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 // Yönetici ve uygulama.
 const adminPassword='Customers-admin-password-2026!';
 const admin=await bootstrapAdmin(db,models,{email:'customers-admin@example.test',fullName:'Müşteri yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='customers-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),usersRouter:buildUsersRouter({...deps,secret}),
  settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 // İstek yardımcısı.
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  // İstek.
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  // Yanıt ve veri.
  return {res,data:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 // request sonu.
 }
 // Yönetici oturumu ve komut yardımcısı.
 const cookie=(await request('/auth/login',{method:'POST',body:{email:'customers-admin@example.test',password:adminPassword}})).cookie;
 const command=(path,body,key=randomUUID())=>request(path,{method:'POST',body,cookie,key});
 // Paylaşılan müşteri.
 let aselsan;
 // Alt test: migration.
 await t.test('Migration creates schemas, tables and constraints; bootstrap grants the nine permissions',async()=>{
  // Kısıtlar.
  // Müşteri kodu üç harf ve tekil (K-074): customers_code_check + customers_code_unique.
  const names=(await rows(`SELECT conname FROM pg_constraint WHERE conname IN ('customers_party_unique','customers_code_check','customers_code_unique','number_counters_kind_year_unique','customer_requirements_customer_code_unique','parties_tr_tax_id')`)).map(row=>row.conname);
  assert.equal(names.length,6);
  assert.equal((await rows(`SELECT 1 FROM pg_indexes WHERE indexname='parties_country_tax_id_unique'`)).length,1);
  // İzinler.
  const me=await request('/auth/me',{cookie});
  for(const code of ['accounting.parties.read','accounting.parties.create','accounting.parties.update','sales.customers.read','sales.customers.create','sales.customers.update',
   'sales.customer-requirements.read','sales.customer-requirements.create','sales.customer-requirements.update']) assert.ok(me.data.user.permissions.includes(code),code);
 // Alt test sonu.
 });
 // Alt test: müşteri oluşturma.
 await t.test('Customer with a new party, addresses and contacts is created in one command with code ASE',async()=>{
  // Ön izleme.
  const preview=await request('/sales/customers/code-preview?legal_name='+encodeURIComponent('Aselsan A.Ş.'),{cookie});assert.deepEqual(preview.data,{prefix:'ASE',code:'ASE',requested:'ASE',taken:false});
  // Oluşturma.
  const created=await command('/sales/customers',{payment_term_days:45,party:{legal_name:'Aselsan A.Ş.',tax_id:'1234567890',
   addresses:[{kind:'billing',address:'Macunköy',city:'Ankara'},{kind:'shipping',address:'Akyurt',city:'Ankara'}],contacts:[{name:'Ayşe Yılmaz',email:'Ayse@Example.TEST'}]}});
  assert.equal(created.res.status,201);aselsan=created.data.item;
  assert.equal(aselsan.code,'ASE');assert.equal(aselsan.payment_term_days,45);assert.equal(aselsan.party.addresses.length,2);assert.equal(aselsan.party.contacts[0].email,'ayse@example.test');
  // Audit: taraf, 2 adres, 1 yetkili, müşteri.
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE actor_id=CAST(:id AS bigint) AND action LIKE ANY(ARRAY['accounting.%','sales.%']) ORDER BY id`,{id:admin.id})).map(row=>row.action);
  assert.deepEqual(actions,['accounting.party.created','accounting.party-address.added','accounting.party-address.added','accounting.party-contact.added','sales.customer.created']);
  // Liste: yetkili yok; arama koda ve unvana göre.
  const list=await request('/sales/customers?q=asel',{cookie});assert.equal(list.data.total,1);assert.equal(list.data.items[0].party.contacts,undefined);
  assert.equal((await request('/sales/customers?q=ASE',{cookie})).data.total,1);
 // Alt test sonu.
 });
 // Alt test: rollback.
 await t.test('If the last step fails, party and audit are rolled back together',async()=>{
  // Gerçek repository; yalnız müşteri satırı eklenirken hata.
  const repository={...createSalesRepository(db),insertCustomer:async()=>{throw new Error('son adım hatası');}};
  const service=createSalesService(repository,{parties:buildPartyOperations(db)});
  // Önceki durum.
  const [{n:audits}]=await rows('SELECT count(*)::int AS n FROM core.audit_logs');
  // Hata.
  await assert.rejects(service.createCustomer({actor:{id:admin.id},requestId:'rollback-test',idempotencyKey:randomUUID()},{code_prefix:'ROL',party:{legal_name:'Rollback Ltd.',addresses:[{kind:'billing',address:'a',city:'b'}]}}),/son adım/);
  // Taraf, sayaç, audit ve idempotency kaydı yok.
  assert.equal((await rows(`SELECT 1 FROM accounting.parties WHERE legal_name='Rollback Ltd.'`)).length,0);
  assert.equal((await rows('SELECT count(*)::int AS n FROM core.audit_logs'))[0].n,audits);
  assert.equal((await rows(`SELECT 1 FROM core.idempotency_records WHERE scope LIKE '%sales.customers.create'`)).length,1);
 // Alt test sonu.
 });
 // Alt test: eşzamanlı numara.
 await t.test('Customer codes are unique (K-074): same code concurrently → one winner; without a code each gets a free candidate',async()=>{
  // Aynı kodla 10 eşzamanlı istek: biri kazanır, diğerleri 409 CUSTOMER_CODE_TAKEN; kaybedenlerin tarafı da geri alınır.
  const same=await Promise.all(Array.from({length:10},(_,index)=>command('/sales/customers',{code_prefix:'ABC',party:{legal_name:'ABC Aynı '+index}})));
  assert.deepEqual(same.map(result=>result.res.status).sort(),[201,...Array(9).fill(409)],JSON.stringify(same.map(result=>result.data)));
  assert.ok(same.filter(result=>result.res.status===409).every(result=>result.data.error==='CUSTOMER_CODE_TAKEN'));
  assert.equal((await rows(`SELECT count(*)::int AS n FROM accounting.parties WHERE legal_name LIKE 'ABC Aynı %'`))[0].n,1);
  // Kodsuz 10 eşzamanlı istek: her biri unvandan farklı boş kod alır (ABC dolu).
  const auto=await Promise.all(Array.from({length:10},(_,index)=>command('/sales/customers',{party:{legal_name:'ABC Firma '+index}})));
  assert.ok(auto.every(result=>result.res.status===201),JSON.stringify(auto.map(result=>result.data)));
  const codes=auto.map(result=>result.data.item.code);assert.equal(new Set(codes).size,10);assert.ok(!codes.includes('ABC'));
  // Ön izleme: dolu kod işaretlenir ve unvandan boş aday önerilir; boş kod olduğu gibi döner.
  const taken=await request('/sales/customers/code-preview?legal_name='+encodeURIComponent('ABC Kimya A.Ş.'),{cookie});
  assert.deepEqual([taken.data.requested,taken.data.taken],['ABC',true]);assert.match(taken.data.code,/^[A-Z]{3}$/);assert.notEqual(taken.data.code,'ABC');
  assert.equal((await request('/sales/customers/code-preview?prefix=ABC&legal_name='+encodeURIComponent('ABC Kimya A.Ş.'),{cookie})).data.code,taken.data.code);
  assert.deepEqual((await request('/sales/customers/code-preview?prefix=QQQ',{cookie})).data,{prefix:'QQQ',code:'QQQ',requested:'QQQ',taken:false});
  // Önerilen kodla kayıt; farklı kod etkilenmez.
  assert.equal((await command('/sales/customers',{party:{legal_name:'ABC Kimya A.Ş.'}})).data.item.code,taken.data.code);
  assert.equal((await command('/sales/customers',{code_prefix:'ROL',party:{legal_name:'Rol Makina'}})).data.item.code,'ROL');
  // DB de tekilliği korur.
  await assert.rejects(db.query(`UPDATE sales.customers SET code='ABC' WHERE code='ROL'`));
 // Alt test sonu.
 });
 // Alt test: vergi no yarışı.
 await t.test('Same country + tax id: concurrent creates let exactly one win; the other gets 409 TAX_ID_TAKEN',async()=>{
  // İki eşzamanlı istek.
  const results=await Promise.all(['Bir','İki'].map(name=>command('/sales/customers',{party:{legal_name:'Vergi '+name+' Ltd.',tax_id:'9990001112'}})));
  // Bir 201, bir 409.
  assert.deepEqual(results.map(result=>result.res.status).sort(),[201,409]);assert.equal(results.find(result=>result.res.status===409).data.error,'TAX_ID_TAKEN');
  // Sıralı denemede de 409; başka ülkede aynı numara serbest.
  assert.equal((await command('/accounting/parties',{legal_name:'Vergi Üç',tax_id:'999.000.1112'})).data.error,'TAX_ID_TAKEN');
  assert.equal((await command('/accounting/parties',{legal_name:'Foreign GmbH',country_code:'DE',tax_id:'9990001112'})).res.status,201);
  // TR biçim kuralı DB'de de var.
  await assert.rejects(db.query(`INSERT INTO accounting.parties(kind,legal_name,country_code,tax_id) VALUES('company','X','TR','123')`),error=>error.original?.code==='23514');
 // Alt test sonu.
 });
 // Alt test: idempotency.
 await t.test('Same key replays the first response; a different body with the same key is 409',async()=>{
  // İlk istek ve tekrar.
  const key=randomUUID(),body={code_prefix:'IDM',party:{legal_name:'Idem Ltd.'}};
  const first=await command('/sales/customers',body,key),again=await command('/sales/customers',body,key);
  assert.equal(again.res.headers.get('idempotency-replayed'),'true');assert.equal(again.data.item.code,first.data.item.code);assert.equal((await rows(`SELECT count(*)::int AS n FROM sales.customers WHERE code='IDM'`))[0].n,1);
  // Farklı içerik.
  assert.equal((await command('/sales/customers',{...body,payment_term_days:10},key)).data.error,'IDEMPOTENCY_KEY_REUSED');
 // Alt test sonu.
 });
 // Alt test: güncelleme ve sürümler.
 await t.test('Updates check both customer and party versions; concurrent edits let one win; deactivation goes through the party',async()=>{
  // Eski müşteri sürümü.
  assert.equal((await command(`/sales/customers/${aselsan.id}/actions/update`,{version:aselsan.version+5,payment_term_days:60})).data.error,'VERSION_CONFLICT');
  // Taraf başka uçtan değişir; eski taraf sürümüyle müşteri ekranı onu ezemez.
  const party=(await command(`/accounting/parties/${aselsan.party.id}/actions/update`,{version:aselsan.party.version,legal_name:'Aselsan Elektronik A.Ş.'})).data.item;
  assert.equal((await command(`/sales/customers/${aselsan.id}/actions/update`,{version:aselsan.version,party:{version:aselsan.party.version,legal_name:'Eski Ad'}})).data.error,'VERSION_CONFLICT');
  // Eşzamanlı iki düzenleme: tek kazanan.
  const results=await Promise.all([30,60].map(days=>command(`/sales/customers/${aselsan.id}/actions/update`,{version:aselsan.version,payment_term_days:days})));
  assert.deepEqual(results.map(result=>result.res.status).sort(),[200,409]);aselsan=results.find(result=>result.res.status===200).data.item;
  // Kod değişmedi; unvan güncel.
  assert.equal(aselsan.code,'ASE');assert.equal(aselsan.party.legal_name,party.legal_name);
  // Pasife alma: taraf üzerinden; liste süzgeci.
  const deactivated=await command(`/sales/customers/${aselsan.id}/actions/update`,{version:aselsan.version,party:{version:aselsan.party.version,active:false}});
  assert.equal(deactivated.res.status,200);assert.equal(deactivated.data.item.party.active,false);aselsan=deactivated.data.item;
  assert.equal((await request('/sales/customers?active=false',{cookie})).data.items.some(item=>item.id===aselsan.id),true);
  assert.equal((await rows(`SELECT 1 FROM core.audit_logs WHERE action='accounting.party.deactivated' AND entity_id=:id`,{id:aselsan.party.id})).length,1);
  // Değişiklik içermeyen güncelleme sürüm artırmaz.
  const same=await command(`/sales/customers/${aselsan.id}/actions/update`,{version:aselsan.version,payment_term_days:aselsan.payment_term_days});assert.equal(same.data.item.version,aselsan.version);
 // Alt test sonu.
 });
 // Alt test: adres/yetkili eşitleme.
 await t.test('Address and contact lists are synchronized; ids of another party are rejected',async()=>{
  // Mevcut satırlar.
  const [billing,shipping]=aselsan.party.addresses;
  // Fatura adresi değişir, sevk adresi silinir, yeni adres eklenir; yetkililer boşaltılır.
  const result=await command(`/sales/customers/${aselsan.id}/actions/update`,{version:aselsan.version,party:{version:aselsan.party.version,
   addresses:[{...billing,city:'Ankara/Yenimahalle'},{kind:'other',address:'Depo',city:'Kocaeli'}],contacts:[]}});
  assert.equal(result.res.status,200);aselsan=result.data.item;
  assert.deepEqual(aselsan.party.addresses.map(item=>[item.id===billing.id,item.city]),[[true,'Ankara/Yenimahalle'],[false,'Kocaeli']]);assert.equal(aselsan.party.contacts.length,0);
  assert.equal((await rows('SELECT 1 FROM accounting.party_addresses WHERE id=CAST(:id AS bigint)',{id:shipping.id})).length,0);
  // Audit: güncellendi, silindi, eklendi; silinen yetkili.
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE action LIKE 'accounting.party-%' AND (entity_id=:a OR entity_id=:b) ORDER BY id`,{a:billing.id,b:shipping.id})).map(row=>row.action);
  assert.ok(actions.includes('accounting.party-address.updated')&&actions.includes('accounting.party-address.removed'));
  // Başka tarafın adres kimliği 422.
  const other=(await command('/sales/customers',{code_prefix:'OTH',party:{legal_name:'Other Ltd.',addresses:[{kind:'billing',address:'x',city:'y'}]}})).data.item;
  assert.equal((await command(`/sales/customers/${aselsan.id}/actions/update`,{version:aselsan.version,party:{version:aselsan.party.version,addresses:[other.party.addresses[0]]}})).data.error,'UNKNOWN_ADDRESS');
 // Alt test sonu.
 });
 // Alt test: var olan taraf.
 await t.test('An existing party can become a customer once; inactive or unknown parties are refused',async()=>{
  // Muhasebeden açılmış taraf.
  const party=(await command('/accounting/parties',{legal_name:'Türk Havacılık',kind:'company'})).data.item;
  const customer=await command('/sales/customers',{party_id:party.id,code_prefix:'TUS'});assert.equal(customer.res.status,201);assert.equal(customer.data.item.code,'TUS');
  // İkinci profil 409; bilinmeyen taraf 422.
  assert.equal((await command('/sales/customers',{party_id:party.id})).data.error,'PARTY_ALREADY_CUSTOMER');
  assert.equal((await command('/sales/customers',{party_id:'999999'})).data.error,'UNKNOWN_PARTY');
  // Pasif taraf 422.
  const passive=(await command('/accounting/parties',{legal_name:'Pasif Ltd.'})).data.item;
  await command(`/accounting/parties/${passive.id}/actions/update`,{version:passive.version,active:false});
  assert.equal((await command('/sales/customers',{party_id:passive.id})).data.error,'PARTY_INACTIVE');
 // Alt test sonu.
 });
 // Alt test: şartlar.
 await t.test('Customer requirements: unique code per customer, update and deactivation, unknown customer refused',async()=>{
  // Oluşturma.
  const created=await command('/sales/customer-requirements',{customer_id:aselsan.id,code:'coc',description:'Uygunluk sertifikası (CoC)'});
  assert.equal(created.res.status,201);assert.equal(created.data.item.code,'COC');
  // Aynı kod 409; bilinmeyen müşteri 422.
  assert.equal((await command('/sales/customer-requirements',{customer_id:aselsan.id,code:'COC',description:'x'})).data.error,'REQUIREMENT_CODE_TAKEN');
  assert.equal((await command('/sales/customer-requirements',{customer_id:'999999',code:'FAI',description:'x'})).data.error,'UNKNOWN_CUSTOMER');
  // Pasife alma; liste ve müşteri ayrıntısı.
  const updated=await command(`/sales/customer-requirements/${created.data.item.id}/actions/update`,{version:created.data.item.version,active:false});
  assert.equal(updated.data.item.active,false);
  assert.equal((await request(`/sales/customer-requirements?customer_id=${aselsan.id}&active=false`,{cookie})).data.total,1);
  assert.equal((await request('/sales/customers/'+aselsan.id,{cookie})).data.item.requirements[0].code,'COC');
 // Alt test sonu.
 });
 // Alt test (KVKK): şahıs carinin kimlik numarası (TCKN) yalnız ayrıntıda görünür ve her ayrıntı okuması "Hassas okumalar"a yazılır.
 await t.test('Reading an individual party national id is written to access logs; company tax ids are not',async()=>{
  const access=async()=>(await rows(`SELECT resource_type,resource_id,purpose,user_id::text AS user_id FROM core.access_logs ORDER BY id`));
  const before=(await access()).length;
  // Şirket müşterisinin ayrıntısı hassas okuma sayılmaz.
  assert.equal((await request('/sales/customers/'+aselsan.id,{cookie})).res.status,200);
  assert.equal((await access()).length,before);
  // Şahıs müşteri: listede TCKN yok, ayrıntıda var; müşteri ve cari ayrıntısı okumaları kayda geçer.
  const person=await command('/sales/customers',{code_prefix:'KSI',party:{kind:'individual',legal_name:'Ayşe Örnek',tax_id:'12345678901'}});
  assert.equal(person.res.status,201);
  const listed=(await request('/sales/customers?q=Ayşe',{cookie})).data.items[0];
  assert.equal(listed.party.tax_id,null);
  assert.equal((await request('/sales/customers/'+person.data.item.id,{cookie})).data.item.party.tax_id,'12345678901');
  assert.equal((await request('/accounting/parties/'+person.data.item.party.id,{cookie})).data.item.tax_id,'12345678901');
  const logs=(await access()).slice(before);
  assert.deepEqual(logs.map(log=>[log.resource_type,log.resource_id]),[['sales.customers',person.data.item.id],['accounting.parties',person.data.item.party.id]]);
  assert.ok(logs.every(log=>log.user_id && log.purpose.includes('kimlik numarası')));
 // Alt test sonu.
 });
// Ana test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon testi — cari ve müşteri (npm run test:integration; yalnız *_test DB).
 * Doğrulananlar: migration ve izinler; yeni taraf + adres + yetkili + müşteri tek komut (ASE) ve audit; son adım hata
 * verirse taraf, numara, audit ve idempotency kaydının birlikte geri alınması; aynı ön ekle 10 eşzamanlı oluşturmada
 * boşluksuz kodlar; ülke + vergi no yarışında tek kazanan ve DB biçim kısıtı; idempotent tekrar; müşteri ve taraf sürümleri,
 * eşzamanlı düzenlemede tek kazanan, taraf üzerinden pasife alma; adres/yetkili tam liste eşitleme ve başka tarafın satır
 * kimliğinin reddi; var olan tarafın tek müşteri profili; şartlarda müşteri içi tekil kod ve pasife alma.
 */
