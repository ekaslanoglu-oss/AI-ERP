// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Sunucunun dinlemeye başlamasını beklemek için.
import { once } from 'node:events';
// Sahte router testleri için.
import express from 'express';
// Cari şema ve presenter.
import { partyCreateInput,partyUpdateInput,taxIdValue,checkTaxRule } from '../../src/modules/accounting/schemas.js';
import { presentParty } from '../../src/modules/accounting/presenter.js';
// Müşteri şema, presenter, route ve controller.
import { createRequire } from 'node:module';
import { customerCodePrefix,customerCodeCandidates,prefixValue,formatCustomerCode,customerCreateInput,customerUpdateInput,codePreviewQuery,requirementCreateInput,requirementUpdateInput } from '../../src/modules/sales/schemas.js';
import { presentCustomer } from '../../src/modules/sales/presenter.js';
import { createSalesRouter } from '../../src/modules/sales/routes.js';
import { createSalesController } from '../../src/modules/sales/controller.js';
// Numara sayacı.
import { nextNumber } from '../../src/core/numbering/index.js';
// Gerçek CSRF ve izin ara katmanları.
import { requirePermission,requestGuard,AuthError } from '../../src/modules/auth/index.js';
// Hata kodu doğrulama kısayolu.
const code=expected=>error=>error.status===400&&error.code===expected;
// Test: unvandan ön ek önerisi ve kod biçimi.
test('Customer code is three letters from the legal name; candidates follow when it is taken (K-074)',()=>{
 // Örnekler: şirket ekleri atlanır, Türkçe harfler çevrilir.
 assert.equal(customerCodePrefix('Aselsan A.Ş.'),'ASE');assert.equal(customerCodePrefix('Şahin Öztürk Ltd. Şti.'),'SAH');
 assert.equal(customerCodePrefix('ABC Makina San. ve Tic. A.Ş.'),'ABC');assert.equal(customerCodePrefix('çağ işleme'),'CAG');
 assert.equal(customerCodePrefix('Ürün Ğıda'),'URU');assert.equal(customerCodePrefix('Müller GmbH'),'MUL');
 // Harfler kelimeler arasında birleşir; rakamlar atlanır.
 assert.equal(customerCodePrefix('3M Türkiye'),'MTU');assert.equal(customerCodePrefix('Ab C'),'ABC');
 // Yeterli harf yoksa öneri yok.
 for(const name of ['AB A.Ş.','12 34','',null]) assert.equal(customerCodePrefix(name),null);
 // Ön ek doğrulaması: tam 3 harf, küçük harf büyütülür.
 assert.equal(prefixValue('ase'),'ASE');for(const value of ['AS','ASEL','A1C','ŞAH',3]) assert.throws(()=>prefixValue(value),code('INVALID_CODE_PREFIX'));
 // Kod ön ekin kendisidir (K-074).
 assert.equal(formatCustomerCode('ASE'),'ASE');
 // Adaylar: ilk üç harf, kelime baş harfleri, ilk harf + ünsüz çiftleri; hepsi üç harf ve tekrarsız.
 assert.deepEqual(customerCodeCandidates('Sağlık Ltd.').slice(0,4),['SAG','SGL','SGK','SLK']);
 assert.deepEqual(customerCodeCandidates('Sağlam A.Ş.').slice(0,3),['SAG','SGL','SGM']);
 assert.deepEqual(customerCodeCandidates('Türk Havacılık Sanayi A.Ş.').slice(0,3),['TUR','THS','THA']);
 for(const name of ['Sağlık Ltd.','Aselsan A.Ş.','Türk Havacılık Sanayi A.Ş.','ABC Firma 7']){const list=customerCodeCandidates(name);
  assert.ok(list.length>5);assert.equal(new Set(list).size,list.length);assert.ok(list.every(item=>/^[A-Z]{3}$/.test(item)));assert.equal(list[0],customerCodePrefix(name));}
 assert.deepEqual(customerCodeCandidates('AB A.Ş.'),[]);
 // Migration aynı aday sırasını kullanır (var olan çakışan kodlar bu sırayla dağıtılır).
 const migration=createRequire(import.meta.url)('../../migrations/20261123000100-customer-code-quote-number.js');
 for(const name of ['Sağlık Ltd.','Aselsan A.Ş.','Şahin Öztürk Ltd. Şti.','3M Türkiye','Müller GmbH','Türk Havacılık Sanayi A.Ş.','AB A.Ş.',null])
  assert.deepEqual(migration.customerCodeCandidates(name),customerCodeCandidates(name));
// Test sonu.
});
// Test: vergi no kuralları.
test('Tax id is normalized; TR company needs 10 digits, TR individual 11; other countries are free-form',()=>{
 // Boşluk/nokta/tire atılır; boş → null.
 assert.equal(taxIdValue(' 123.456-7890 '),'1234567890');assert.equal(taxIdValue(''),null);assert.equal(taxIdValue(null),null);
 assert.throws(()=>taxIdValue('12/34'),code('INVALID_TAX_ID'));assert.throws(()=>taxIdValue('x'.repeat(31)),code('INVALID_TAX_ID'));
 // TR şirket 10, şahıs 11.
 assert.doesNotThrow(()=>checkTaxRule({kind:'company',country_code:'TR',tax_id:'1234567890'}));
 assert.throws(()=>checkTaxRule({kind:'company',country_code:'TR',tax_id:'12345678901'}),code('INVALID_TAX_ID'));
 assert.doesNotThrow(()=>checkTaxRule({kind:'individual',country_code:'TR',tax_id:'12345678901'}));
 // Yabancı ülke serbest; vergi no yoksa kural yok.
 assert.doesNotThrow(()=>checkTaxRule({kind:'company',country_code:'DE',tax_id:'DE123456789'}));assert.doesNotThrow(()=>checkTaxRule({kind:'company',country_code:'TR',tax_id:null}));
// Test sonu.
});
// Test: cari girdisi.
test('Party input defaults to TR company, validates children and rejects mass assignment',()=>{
 // Varsayılanlar, adres ülkesi ve yetkili e-postası.
 const input=partyCreateInput({legal_name:' Aselsan A.Ş. ',tax_id:'1234567890',addresses:[{kind:'billing',address:'Ankara yolu\nNo: 1',city:'Ankara'}],
  contacts:[{name:'Ayşe Yılmaz',email:'Ayse@Example.TEST',phone:'+90 312 000 00 00'}]});
 assert.deepEqual([input.kind,input.country_code,input.legal_name,input.addresses[0].country_code,input.contacts[0].email],['company','TR','Aselsan A.Ş.','TR','ayse@example.test']);
 // Yeni kayıtta etkinlik veya satır kimliği verilemez; bilinmeyen alan reddedilir.
 assert.throws(()=>partyCreateInput({legal_name:'X Ltd',active:false}),code('UNKNOWN_FIELD'));
 assert.throws(()=>partyCreateInput({legal_name:'X Ltd',addresses:[{id:'5',kind:'billing',address:'a',city:'b'}]}),code('UNKNOWN_FIELD'));
 // Geçersiz değerler.
 assert.throws(()=>partyCreateInput({legal_name:''}),code('INVALID_LEGAL_NAME'));assert.throws(()=>partyCreateInput({legal_name:'X',kind:'other'}),code('INVALID_PARTY_KIND'));
 assert.throws(()=>partyCreateInput({legal_name:'X',country_code:'TUR'}),code('INVALID_COUNTRY'));assert.throws(()=>partyCreateInput({legal_name:'X',tax_id:'123'}),code('INVALID_TAX_ID'));
 assert.throws(()=>partyCreateInput({legal_name:'X',contacts:[{name:'A',email:'yok'}]}),code('INVALID_CONTACT'));
 assert.throws(()=>partyCreateInput({legal_name:'X',addresses:Array.from({length:21},()=>({kind:'other',address:'a',city:'b'}))}),code('INVALID_ADDRESS'));
 // Güncelleme: değişiklik alanı zorunlu; aynı satır kimliği iki kez verilemez.
 assert.throws(()=>partyUpdateInput({version:1}),code('NO_CHANGES'));
 assert.throws(()=>partyUpdateInput({version:1,contacts:[{id:'3',name:'A'},{id:'3',name:'B'}]}),code('INVALID_CONTACT'));
 assert.deepEqual(partyUpdateInput({version:2,active:false}),{version:2,active:false});
// Test sonu.
});
// Test: müşteri ve şart girdisi.
test('Customer input needs exactly one of party or party_id; payment term defaults to 30 days',()=>{
 // Varsayılan vade ve ön ek.
 const input=customerCreateInput({party:{legal_name:'Aselsan A.Ş.'}});assert.equal(input.paymentTermDays,30);assert.equal(input.codePrefix,null);
 assert.equal(customerCreateInput({party_id:'7',code_prefix:'tus'}).codePrefix,'TUS');
 // İkisi birden veya hiçbiri.
 assert.throws(()=>customerCreateInput({}),code('PARTY_REQUIRED'));assert.throws(()=>customerCreateInput({party:{legal_name:'X'},party_id:'1'}),code('PARTY_REQUIRED'));
 // Kod ve vade sınırları; kod istemciden alınmaz.
 assert.throws(()=>customerCreateInput({party_id:'1',code:'ASE-001'}),code('UNKNOWN_FIELD'));assert.throws(()=>customerCreateInput({party_id:'1',payment_term_days:400}),code('INVALID_PAYMENT_TERM'));
 // Güncelleme: kod değiştirilemez; taraf kendi sürümüyle.
 assert.throws(()=>customerUpdateInput({version:1,code:'XYZ-001'}),code('UNKNOWN_FIELD'));assert.throws(()=>customerUpdateInput({version:1}),code('NO_CHANGES'));
 assert.deepEqual(customerUpdateInput({version:1,party:{version:4,legal_name:'Yeni'}}).party,{version:4,legal_name:'Yeni'});
 // Ön izleme: ön ek veya unvandan öneri.
 assert.deepEqual(codePreviewQuery({legal_name:'Aselsan'}),{prefix:null,legalName:'Aselsan'});assert.deepEqual(codePreviewQuery({prefix:'abc'}),{prefix:'ABC',legalName:''});
 assert.deepEqual(codePreviewQuery({prefix:'abc',legal_name:'X'}),{prefix:'ABC',legalName:'X'});assert.deepEqual(codePreviewQuery({}),{prefix:null,legalName:''});
 // Şart: kod büyütülür, varsayılan zorunlu; güncellemede kod yok.
 assert.deepEqual(requirementCreateInput({customer_id:'3',code:'coc',description:'Uygunluk sertifikası'}),{customerId:'3',code:'COC',description:'Uygunluk sertifikası',required:true});
 assert.throws(()=>requirementUpdateInput({version:0,code:'X'}),code('UNKNOWN_FIELD'));
// Test sonu.
});
// Test: kişisel veri listede yok.
test('Lists hide contacts and individual identity numbers; details include them',()=>{
 // Şahıs taraf satırı.
 const party={id:'1',kind:'individual',legal_name:'Ali Veli',country_code:'TR',tax_id:'12345678901',active:true,version:0,created_at:new Date(0),updated_at:new Date(0),
  addresses:[],contacts:[{id:'9',name:'Ali Veli',email:'ali@example.test',phone:null}]};
 // Liste: TCKN ve yetkili yok. Ayrıntı: var.
 const list=presentParty(party);assert.equal(list.tax_id,null);assert.equal(list.contacts,undefined);
 const detail=presentParty(party,{detail:true});assert.equal(detail.tax_id,'12345678901');assert.equal(detail.contacts[0].email,'ali@example.test');
 // Şirket vergi no listede görünür.
 assert.equal(presentParty({...party,kind:'company',tax_id:'1234567890'}).tax_id,'1234567890');
 // Müşteri listesi tarafı özetle verir.
 const customer=presentCustomer({id:'4',code:'ALI-001',payment_term_days:30,version:2,requirement_count:1,created_at:new Date(0),updated_at:new Date(0),party_id:'1',party_kind:'individual',
  party_legal_name:'Ali Veli',party_country_code:'TR',party_tax_id:'12345678901',party_active:true,party_version:0,party_created_at:new Date(0),party_updated_at:new Date(0)});
 assert.equal(customer.party.tax_id,null);assert.equal(customer.party.version,0);assert.equal(JSON.stringify(customer).includes('12345678901'),false);
// Test sonu.
});
// Test: sayaç transaction ister.
test('Number counter refuses to run without an active transaction',async()=>{
 // Transaction yok veya bitmiş.
 await assert.rejects(nextNumber(null,{kind:'sales.customer:ASE'}),/transaction/);await assert.rejects(nextNumber({finished:'commit'},{kind:'sales.customer:ASE'}),/transaction/);
 // Geçersiz tür ve yıl.
 const transaction={finished:undefined,sequelize:{query:async()=>[{value:'1'}]}};
 await assert.rejects(nextNumber(transaction,{kind:'Bad Kind'}),/türü/);await assert.rejects(nextNumber(transaction,{kind:'sales.order',year:1999}),/yılı/);
 assert.equal(await nextNumber(transaction,{kind:'sales.order',year:2026}),'1');
// Test sonu.
});
// Test: HTTP izin sırası.
test('Sales routes separate read/create/update permissions; code preview needs create; returns 501, quotes/orders/shipments need permission',async t=>{
 // Servis çağrı sayacı.
 let calls=0; const ok=body=>async()=>{calls++;return body;};
 const service={listCustomers:ok({items:[]}),codePreview:ok({prefix:'ASE',code:'ASE'}),getCustomer:ok({item:{}}),createCustomer:async()=>{calls++;return {status:201,body:{item:{}}};},
  updateCustomer:async()=>{calls++;return {status:200,body:{item:{}}};},listRequirements:ok({items:[]}),getRequirement:ok({item:{}}),createRequirement:ok({}),updateRequirement:ok({})};
 // Çerez → oturum.
 const sessions={reader:{must_change_password:false,permissions:['sales.customers.read']},writer:{must_change_password:false,permissions:['sales.customers.read','sales.customers.create']}};
 const authenticate=(req,_res,next)=>{const auth=sessions[req.get('Cookie')];if(!auth)return next(new AuthError(401,'SESSION_REQUIRED'));req.auth={id:'1',session_id:'2',roles:[],...auth};next();};
 // Router.
 const app=express();app.use(express.json());app.use('/sales',createSalesRouter(createSalesController(service),{guard:requestGuard(['http://app.test']),authenticate,requirePermission}));
 app.use((err,_req,res,_next)=>res.status(err.status||500).json({error:err.code}));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();}));
 const call=(path,{method='GET',cookie,body}={})=>fetch(`http://127.0.0.1:${server.address().port}/sales${path}`,{method,
  headers:{'X-ERP-Request':'1',Origin:'http://app.test','Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});
 // Oturum yok 401; okuma izni listeye yeter, ön izleme ve oluşturmaya yetmez.
 assert.equal((await call('/customers')).status,401);assert.equal((await call('/customers',{cookie:'reader'})).status,200);
 assert.equal((await call('/customers/code-preview?prefix=ASE',{cookie:'reader'})).status,403);assert.equal((await call('/customers',{method:'POST',cookie:'reader',body:{}})).status,403);
 // Oluşturma izni: ön izleme (":id" ile karışmaz) ve oluşturma; güncelleme izni yok.
 const preview=await call('/customers/code-preview?prefix=ASE',{cookie:'writer'});assert.equal(preview.status,200);assert.equal((await preview.json()).code,'ASE');
 assert.equal((await call('/customers',{method:'POST',cookie:'writer',body:{}})).status,201);assert.equal((await call('/customers/4/actions/update',{method:'POST',cookie:'writer',body:{}})).status,403);
 // Şart izni yok 403; teklif izni yok 403; sipariş 501; silme 404.
 assert.equal((await call('/customer-requirements',{cookie:'writer'})).status,403);assert.equal((await call('/quotes',{cookie:'writer'})).status,403);assert.equal((await call('/orders',{cookie:'writer'})).status,403);assert.equal((await call('/returns',{cookie:'writer'})).status,501);assert.equal((await call('/shipments',{cookie:'writer'})).status,403);
 assert.equal((await call('/customers/4',{method:'DELETE',cookie:'writer'})).status,404);
 // Servis yalnız izinli üç istekte çağrıldı.
 assert.equal(calls,3);
// Test sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / birim testleri — cari (accounting/parties) ve müşteri (sales) (npm test; DB gerektirmez).
 * Doğrulananlar: unvandan 3 harfli ön ek önerisi (Türkçe harfler, şirket ekleri), 'ASE' kodu (K-074); vergi no normalizasyonu ve
 * TR VKN/TCKN kuralı; cari girdisinde varsayılanlar, alt liste sınırları, kitlesel atama reddi; müşteri girdisinde taraf
 * seçimi, kodun istemciden alınmaması; listelerde yetkili ve şahıs kimlik no'sunun gizlenmesi; sayacın transaction istemesi;
 * HTTP izin ayrımı (okuma/oluşturma/güncelleme, ön izleme oluşturma izni ister), teklifin 501 dönmesi.
 * Gerçek PostgreSQL davranışı (eşzamanlı numara, vergi no yarışı, rollback) tests/integration/customers.test.js'tedir.
 */
