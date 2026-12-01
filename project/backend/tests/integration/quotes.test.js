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
import { buildSettingsRouter,buildCompanyProfileReader } from '../../src/modules/settings/index.js';
import { buildAccountingRouter,buildPartyOperations } from '../../src/modules/accounting/index.js';
import { buildSalesRouter } from '../../src/modules/sales/index.js';
// Rollback senaryosu için teklif servisi ve repository'leri (son adımı bozulmuş).
import { createQuotesService } from '../../src/modules/sales/quotes.service.js';
import { createQuotesRepository } from '../../src/modules/sales/quotes.repository.js';
import { createSalesRepository } from '../../src/modules/sales/repository.js';
// Test DB adresi ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// CommonJS migration (teklif rollerine malzeme fiyatı izni; K-098).
import { createRequire } from 'node:module';
const quoteRolesMigration=createRequire(import.meta.url)('../../migrations/20261201000300-material-prices-quote-roles.js');
// Geçerli IBAN üretir (ISO 13616 kontrol haneleri); test verisi uydurmadır.
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Ana test: teklif ve firma profili gerçek PostgreSQL ve HTTP ile.
test('Quotes and company profile: SQL and HTTP integration',async t=>{
 // Test DB'si sıfırlanır; migration'lar (20261105000100 dahil) baştan uygulanır.
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 // Yönetici ve uygulama.
 const adminPassword='Quotes-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'quotes-admin@example.test',fullName:'Teklif Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='quotes-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),usersRouter:buildUsersRouter({...deps,secret}),
  settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('quotes-admin@example.test',adminPassword);
 const command=(path,body,{as=cookie,key=randomUUID()}={})=>request(path,{method:'POST',body,cookie:as,key});
 const get=(path,as=cookie)=>request(path,{cookie:as});
 // İstanbul yılı ve günü (numara ve tarih bunlara göre).
 const [{year,today}]=await rows(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year,to_char((now() AT TIME ZONE 'Europe/Istanbul')::date,'YYYY-MM-DD') AS today`);
 const plusDays=async days=>(await rows(`SELECT to_char(CAST(:today AS date)+CAST(:days AS int),'YYYY-MM-DD') AS d`,{today,days}))[0].d;
 // Banka hesapları (uydurma IBAN'lar).
 const tryIban=iban('TR','0001001000000000000001'), usdIban=iban('TR','0001001000000000000002');
 // Paylaşılan kayıtlar.
 let profile, abcMakina, abcKimya, xyz, quote;
 // Müşteri oluşturur.
 const customer=async(prefix,legalName,extra={})=>{
  const created=await command('/sales/customers',{code_prefix:prefix,party:{legal_name:legalName,tax_office:'Çankaya',addresses:[{kind:'billing',address:'Örnek Mah. 1. Cad. No:1',city:'Ankara'}],
   contacts:[{name:'Ayşe Yılmaz',email:'ayse@example.test'}],...extra}});
  assert.equal(created.res.status,201,JSON.stringify(created.data));return created.data.item;
 };
 // Ayrıntı okuma.
 const detail=async(id,as=cookie)=>(await get('/sales/quotes/'+id,as)).data.item;
 // Taslağı tam belgeyle günceller (ayrıntıdan başlık alanlarını alır).
 const header=item=>({currency:item.currency,vat_rate:item.vat_rate,validity_days:item.validity_days,lead_time_value:item.lead_time_value,lead_time_unit:item.lead_time_unit,
  delivery_place:item.delivery_place,freight_by:item.freight_by,payment_terms:item.payment_terms,customer_rfq_no:item.customer_rfq_no,contact_name:item.contact_name,
  contact_email:item.contact_email,notes:item.notes});
 // Maliyetli örnek kalem: (2 sa × 500)/100 + 0,25 sa × 400 + 50 + 1000/100 = 170 birim maliyet; %20 kâr → 204,00.
 const calculatedLine={part_no:'PRC-200',description:'Gövde',drawing_revision:'C',quantity:'100',price_source:'calculated',margin_percent:'20',
  cost_components:[{kind:'setup',basis:'per_lot',quantity:'2',unit_cost:'500'},{kind:'machining',basis:'per_piece',quantity:'0.25',unit_cost:'400'},
   {kind:'material',basis:'per_piece',quantity:'1',unit_cost:'50'},{kind:'external_process',description:'Anodize',basis:'per_lot',quantity:'1',unit_cost:'1000'}]};
 const manualLine={part_no:'PRC-100',description:'Burç',quantity:'280',unit_price:'16.50'};

 await t.test('Migration adds tables, append-only revisions, tax office and eleven permissions',async()=>{
  const tables=(await rows(`SELECT to_regclass(name)::text AS t FROM unnest(ARRAY['core.company_profile','core.company_bank_accounts','sales.quotes','sales.quote_lines',
   'sales.quote_cost_components','sales.quote_revisions']) AS name`)).map(row=>row.t);
  assert.ok(tables.every(Boolean),JSON.stringify(tables));
  assert.equal((await rows(`SELECT 1 FROM information_schema.columns WHERE table_schema='accounting' AND table_name='parties' AND column_name='tax_office'`)).length,1);
  assert.equal((await rows(`SELECT 1 FROM pg_trigger WHERE tgname='quote_revisions_append_only'`)).length,1);
  assert.equal((await rows(`SELECT to_regclass('sales.quote_price_tiers') AS t`))[0].t,null);
  const me=(await get('/auth/me')).data.user;
  for(const code of ['read','create','update','revise','send','accept','reject','cancel','costing'].map(x=>'sales.quotes.'+x).concat('settings.company-profile.read','settings.company-profile.update'))
   assert.ok(me.permissions.includes(code),code);
 });

 await t.test('Company profile is created with version 0, validates IBAN and keeps one account per currency',async()=>{
  assert.equal((await get('/settings/company-profile')).data.item,null);
  const body={version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK MÜHENDİSLİK',address:'Sanayi Mah. 5. Cad. No:4 Ankara',tax_office:'Kahramankazan',
   tax_id:'1234567890',email:'teklif@example.test',form_code:'FRM-04',form_published_on:'2023-05-22',form_revision:'00',default_quote_notes:'*Fiyatlarımıza ham malzeme dahildir.',
   bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',branch:'Merkez',iban:tryIban}]};
  assert.equal((await command('/settings/company-profile/actions/update',{...body,bank_accounts:[{currency:'TRY',bank_name:'X',iban:'TR000001'}]})).data.error,'INVALID_IBAN');
  assert.equal((await command('/settings/company-profile/actions/update',{...body,bank_accounts:[body.bank_accounts[0],{...body.bank_accounts[0]}]})).data.error,'DUPLICATE_CURRENCY');
  const created=await command('/settings/company-profile/actions/update',body);assert.equal(created.res.status,200,JSON.stringify(created.data));
  profile=created.data.item;assert.equal(profile.version,0);assert.equal(profile.bank_accounts.length,1);assert.equal(profile.form_published_on,'2023-05-22');
  // Yalnız banka hesabı eklemek de sürümü artırır; IBAN boşluklu girilebilir.
  const spaced=usdIban.replace(/(.{4})/g,'$1 ');
  const updated=await command('/settings/company-profile/actions/update',{...body,version:profile.version,bank_accounts:[{...profile.bank_accounts[0]},{currency:'USD',bank_name:'Örnek Bank',iban:spaced}]});
  assert.equal(updated.res.status,200,JSON.stringify(updated.data));profile=updated.data.item;assert.equal(profile.version,1);
  // Eski sürümle (0) güncelleme 409.
  assert.equal((await command('/settings/company-profile/actions/update',{...body,legal_name:'Başka'})).data.error,'VERSION_CONFLICT');
  assert.deepEqual(profile.bank_accounts.map(item=>[item.currency,item.iban]),[['TRY',tryIban],['USD',usdIban]]);
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type IN ('core.company_profile','core.company_bank_accounts') ORDER BY id`)).map(row=>row.action);
  assert.deepEqual(actions,['settings.company-profile.created','settings.company-bank-account.added','settings.company-bank-account.added']);
 });

 await t.test('Numbers follow customer code + per-customer sequence (ABC-001, K-074); concurrent creates leave no gaps',async()=>{
  abcMakina=await customer('ABC','ABC Makina A.Ş.',{tax_id:'1111111111'});abcKimya=await customer('ABK','ABC Kimya A.Ş.',{tax_id:'2222222222'});
  xyz=await customer('XYZ','XYZ Savunma A.Ş.',{tax_id:'3333333333'});
  assert.deepEqual([abcMakina.code,abcKimya.code,xyz.code],['ABC','ABK','XYZ']);
  assert.equal((await command('/sales/customers',{code_prefix:'ABC',party:{legal_name:'ABC Başka A.Ş.'}})).data.error,'CUSTOMER_CODE_TAKEN');
  const results=await Promise.all(Array.from({length:10},(_,i)=>command('/sales/quotes',{customer_id:(i%2?abcKimya:abcMakina).id})));
  assert.ok(results.every(result=>result.res.status===201),JSON.stringify(results.map(r=>r.data)));
  const numbers=results.map(result=>result.data.item.number).sort();
  assert.deepEqual(numbers,['ABC','ABK'].flatMap(code=>Array.from({length:5},(_,i)=>`${code}-${String(i+1).padStart(3,'0')}`)));
  const other=await command('/sales/quotes',{customer_id:xyz.id});assert.equal(other.data.item.number,'XYZ-001');
  // Varsayılanlar: müşterinin vadesinden ödeme koşulu, profilden ek bilgi, TRY, %20, 3 gün; tarih gönderime kadar boş.
  quote=await detail(results[0].data.item.id);
  assert.equal(quote.payment_terms,'Fatura tarihinden itibaren 30 gün içerisinde');assert.equal(quote.notes,'*Fiyatlarımıza ham malzeme dahildir.');
  assert.deepEqual([quote.currency,quote.vat_rate,quote.validity_days,quote.quote_date,quote.status,quote.revision],['TRY','20.00',3,null,'draft',0]);
  // Müşteri kaydından öneriler: ilk yetkili (ad, e-posta) ve Sevk adresi yoksa Fatura adresi teslimat yeri olarak gelir.
  assert.deepEqual([quote.contact_name,quote.contact_email,quote.delivery_place],['Ayşe Yılmaz','ayse@example.test','Örnek Mah. 1. Cad. No:1, Ankara']);
  // Sevk adresi varsa o tercih edilir; yetkilisi ve adresi olmayan müşteride alanlar boş kalır.
  const shipTo=await customer('SHP','Sevk Adresli A.Ş.',{tax_id:'4444444444',addresses:[{kind:'billing',address:'Fatura Sok. 2',city:'İzmir'},{kind:'shipping',address:'Depo Yolu 7',city:'Manisa'}]});
  const shipQuote=await detail((await command('/sales/quotes',{customer_id:shipTo.id})).data.item.id);
  assert.equal(shipQuote.delivery_place,'Depo Yolu 7, Manisa');
  const bare=await customer('BRE','Boş Bilgili A.Ş.',{tax_id:'5555555555',addresses:[],contacts:[]});
  const bareQuote=await detail((await command('/sales/quotes',{customer_id:bare.id})).data.item.id);
  assert.deepEqual([bareQuote.contact_name,bareQuote.contact_email,bareQuote.delivery_place],[null,null,null]);
  // Pasif müşteriye teklif açılmaz; bilinmeyen müşteri 422.
  assert.equal((await command('/sales/quotes',{customer_id:'999999'})).data.error,'UNKNOWN_CUSTOMER');
 });

 await t.test('Lines sync as a full list; calculated price and totals come from the database',async()=>{
  const body={version:quote.version,...header(quote),currency:'USD',customer_rfq_no:'2026-0001',lead_time_value:60,lead_time_unit:'business_day',freight_by:'supplier',
   delivery_place:'Fabrika deponuz',contact_name:'Ayşe Yılmaz',contact_email:'ayse@example.test',lines:[manualLine,{...calculatedLine,unit_price:'1'}]};
  // Float ve eksik maliyet reddedilir.
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/update`,{...body,lines:[{...manualLine,unit_price:16.5}]})).data.error,'INVALID_UNIT_PRICE');
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/update`,{...body,lines:[{...calculatedLine,cost_components:[]}]})).data.error,'COSTING_INCOMPLETE');
  const updated=await command(`/sales/quotes/${quote.id}/actions/update`,body);assert.equal(updated.res.status,200,JSON.stringify(updated.data));
  // Komut yanıtı kısa.
  assert.deepEqual(Object.keys(updated.data.item).sort(),['id','number','revision','status','version']);
  quote=await detail(quote.id);
  const [manual,calculated]=quote.lines;
  assert.deepEqual([manual.line_no,manual.unit_price,manual.line_total],[1,'16.5000','4620.00']);
  assert.deepEqual([calculated.line_no,calculated.unit_cost,calculated.suggested_unit_price,calculated.unit_price,calculated.line_total],[2,'170.0000','204.00','204.0000','20400.00']);
  assert.equal(calculated.cost_components.length,4);
  assert.deepEqual([quote.subtotal,quote.vat_amount,quote.total],['25020.00','5004.00','30024.00']);
  // Sıra değişimi ve silme: kalemler tam liste; DEFERRABLE tekillik sıra takasında çakışmaz.
  const swapped=await command(`/sales/quotes/${quote.id}/actions/update`,{...body,version:quote.version,lines:[{id:calculated.id,...calculatedLine},{id:manual.id,...manualLine}]});
  assert.equal(swapped.res.status,200,JSON.stringify(swapped.data));
  quote=await detail(quote.id);assert.deepEqual(quote.lines.map(line=>line.part_no),['PRC-200','PRC-100']);
  // Başka teklifin kalem kimliği 422; eski sürüm 409.
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/update`,{...body,version:quote.version,lines:[{id:'999999',...manualLine}]})).data.error,'UNKNOWN_LINE');
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/update`,{...body,version:quote.version-1,lines:[]})).data.error,'VERSION_CONFLICT');
  const audit=(await rows(`SELECT after FROM core.audit_logs WHERE action='sales.quote.updated' AND entity_id=:id ORDER BY id`,{id:quote.id}));
  assert.deepEqual(audit[0].after.lines_added,[1,2]);assert.equal(audit[0].after.costing_changed,true);
 });

 await t.test('Without costing permission cost fields are hidden, refused and preserved',async()=>{
  // Maliyet izni olmayan rol ve kullanıcı.
  const role=(await command('/users/roles',{code:'quote_clerk',name:'Teklif sorumlusu'})).data.item;
  const assigned=await command(`/users/roles/${role.id}/actions/assign-permissions`,{version:role.version,permission_codes:['sales.quotes.read','sales.quotes.update','sales.quotes.send']});
  assert.equal(assigned.res.status,200,JSON.stringify(assigned.data));
  const temporary='Gecici-parola-2026!',personal='Kisisel-parola-2026!';
  assert.equal((await command('/users/users',{email:'clerk@example.test',full_name:'Teklif Sorumlusu',role_codes:['quote_clerk'],temporary_password:temporary})).res.status,201);
  let clerk=await login('clerk@example.test',temporary);
  assert.equal((await request('/auth/password/change',{method:'POST',body:{current_password:temporary,new_password:personal},cookie:clerk})).res.status,200);
  clerk=await login('clerk@example.test',personal);
  const seen=await detail(quote.id,clerk);
  assert.equal(seen.costing_visible,false);assert.equal(seen.lines[0].margin_percent,undefined);assert.equal(seen.lines[0].cost_components,undefined);
  const base={version:seen.version,...header(seen)};
  // Yeni hesaplanan kalem ve maliyet alanı göndermek 403.
  const keep=seen.lines.map(line=>({id:line.id,part_no:line.part_no,description:line.description,drawing_revision:line.drawing_revision,quantity:line.quantity,
   price_source:line.price_source,...(line.price_source==='manual'?{unit_price:line.unit_price}:{})}));
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/update`,{...base,lines:[...keep,{part_no:'NEW',quantity:'1',price_source:'calculated'}]},{as:clerk})).data.error,'COSTING_FORBIDDEN');
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/update`,{...base,lines:[{...keep[0],margin_percent:'50'}]},{as:clerk})).data.error,'COSTING_FORBIDDEN');
  // Elle fiyat değişir; hesaplanan kalemin maliyet satırları ve fiyatı korunur.
  const changed=await command(`/sales/quotes/${quote.id}/actions/update`,{...base,lines:keep.map(line=>line.part_no==='PRC-100'?{...line,unit_price:'17'}:line)},{as:clerk});
  assert.equal(changed.res.status,200,JSON.stringify(changed.data));
  quote=await detail(quote.id);
  const calculated=quote.lines.find(line=>line.part_no==='PRC-200');
  assert.deepEqual([calculated.unit_price,calculated.margin_percent,calculated.cost_components.length],['204.0000','20.00',4]);
  assert.equal(quote.lines.find(line=>line.part_no==='PRC-100').unit_price,'17.0000');
  // Taslak belge ön izlemesi maliyetsiz.
  const preview=(await get(`/sales/quotes/${quote.id}/document`,clerk)).data.item;
  assert.equal(preview.draft,true);assert.equal(preview.document.costing,undefined);assert.equal(preview.document.quote_date,today);
  t.clerk=clerk;
 });

 await t.test('Send freezes the document; later profile and customer changes do not alter it',async()=>{
  // Kalemsiz teklif ve banka hesabı olmayan para birimi gönderilemez.
  const empty=await detail((await command('/sales/quotes',{customer_id:xyz.id})).data.item.id);
  assert.equal((await command(`/sales/quotes/${empty.id}/actions/send`,{version:empty.version})).data.error,'QUOTE_HAS_NO_LINES');
  const eur=await command(`/sales/quotes/${empty.id}/actions/update`,{version:empty.version,...header(empty),currency:'EUR',lines:[manualLine]});
  assert.equal((await command(`/sales/quotes/${empty.id}/actions/send`,{version:eur.data.item.version})).data.error,'BANK_ACCOUNT_REQUIRED');
  // Gönderim.
  const sent=await command(`/sales/quotes/${quote.id}/actions/send`,{version:quote.version});assert.equal(sent.res.status,200,JSON.stringify(sent.data));
  quote=await detail(quote.id);
  assert.deepEqual([quote.status,quote.quote_date,quote.valid_until,quote.revision],['sent',today,await plusDays(3),0]);
  const revision=(await get(`/sales/quotes/${quote.id}/revisions/0`)).data.item;
  const doc=revision.document;
  assert.equal(doc.display_number,`${quote.number}-2KLM`);
  assert.deepEqual([doc.supplier.legal_name,doc.supplier.bank.iban,doc.supplier.contact_name,doc.form.code],['Örnek Havacılık Ltd. Şti.',usdIban,'Teklif Yöneticisi','FRM-04']);
  assert.deepEqual([doc.customer.legal_name,doc.customer.tax_office,doc.customer.address,doc.customer_rfq_no],['ABC Makina A.Ş.','Çankaya','Örnek Mah. 1. Cad. No:1 Ankara','2026-0001']);
  assert.deepEqual(doc.totals,{subtotal:quote.subtotal,vat_amount:quote.vat_amount,total:quote.total});
  assert.equal(doc.costing.length,2);
  // Gönderilmiş teklif düzenlenemez.
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/update`,{version:quote.version,...header(quote),lines:[]})).data.error,'QUOTE_NOT_EDITABLE');
  // Profil ve müşteri unvanı değişir; dondurulmuş belge aynı kalır.
  const current=(await get('/settings/company-profile')).data.item;
  const {id:_id,created_at:_c,updated_at:_u,bank_accounts,...profileFields}=current;
  assert.equal((await command('/settings/company-profile/actions/update',{...profileFields,legal_name:'Yeni Unvan Ltd.',bank_accounts})).res.status,200);
  const customerDetail=(await get('/sales/customers/'+abcMakina.id)).data.item;
  assert.equal((await command(`/sales/customers/${abcMakina.id}/actions/update`,{version:customerDetail.version,party:{version:customerDetail.party.version,legal_name:'ABC Makina Yeni A.Ş.'}})).res.status,200);
  const again=(await get(`/sales/quotes/${quote.id}/revisions/0`)).data.item.document;
  assert.deepEqual([again.supplier.legal_name,again.customer.legal_name],['Örnek Havacılık Ltd. Şti.','ABC Makina A.Ş.']);
  // Belge ucu gönderilmiş teklifte son sürümü döner; maliyet izni olmayan kullanıcı maliyet görmez.
  const printed=(await get(`/sales/quotes/${quote.id}/document`,t.clerk)).data.item;
  assert.deepEqual([printed.draft,printed.revision,printed.document.costing],[false,0,undefined]);
  // Dondurulmuş sürüm DB'de de değiştirilemez.
  await assert.rejects(db.query(`UPDATE sales.quote_revisions SET total=0 WHERE quote_id=CAST(:id AS bigint)`,{replacements:{id:quote.id}}));
  await assert.rejects(db.query(`DELETE FROM sales.quote_revisions WHERE quote_id=CAST(:id AS bigint)`,{replacements:{id:quote.id}}));
 });

 await t.test('Revise reopens the same quote as R1; sending again freezes a second revision',async()=>{
  const revised=await command(`/sales/quotes/${quote.id}/actions/revise`,{version:quote.version});assert.equal(revised.res.status,200,JSON.stringify(revised.data));
  quote=await detail(quote.id);
  assert.deepEqual([quote.status,quote.revision,quote.quote_date,quote.number],['draft',1,null,quote.number]);
  // Ayrıntıdaki hesaplanmış alanlar (satır toplamı, birim maliyet, öneri, satır tutarı, sipariş edilen adet) geri gönderilmez.
  const lines=quote.lines.map(({line_no,line_total,unit_cost,suggested_unit_price,ordered_quantity,cost_components,...line})=>({...line,
   cost_components:cost_components.map(({amount,...item})=>item),...(line.price_source==='manual'?{}:{unit_price:undefined})}));
  const edited=await command(`/sales/quotes/${quote.id}/actions/update`,{version:quote.version,...header(quote),validity_days:10,
   lines:lines.map(line=>line.part_no==='PRC-100'?{...line,unit_price:'15'}:line)});
  assert.equal(edited.res.status,200,JSON.stringify(edited.data));
  quote=await detail(quote.id);
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/send`,{version:quote.version})).res.status,200);
  const list=(await get(`/sales/quotes/${quote.id}/revisions`)).data.items;
  assert.deepEqual(list.map(item=>item.revision),[1,0]);
  const r1=(await get(`/sales/quotes/${quote.id}/revisions/1`)).data.item.document;
  assert.equal(r1.display_number,`${quote.number}-R1-2KLM`);assert.equal(r1.validity_days,10);
  const r0=(await get(`/sales/quotes/${quote.id}/revisions/0`)).data.item.document;
  assert.equal(r0.lines.find(line=>line.part_no==='PRC-100').unit_price,'17.0000');
  quote=await detail(quote.id);
 });

 await t.test('Expired quotes cannot be accepted; accept, reject and cancel record decisions',async()=>{
  // Süresi geçmiş: listede expired, kabul 422.
  await db.query(`UPDATE sales.quotes SET valid_until=CAST(:day AS date)-1 WHERE id=CAST(:id AS bigint)`,{replacements:{id:quote.id,day:today}});
  const listed=(await get(`/sales/quotes?customer_id=${abcMakina.id}&status=sent`)).data.items.find(item=>item.id===quote.id);
  assert.equal(listed.display_status,'expired');
  quote=await detail(quote.id);
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/accept`,{version:quote.version})).data.error,'QUOTE_EXPIRED');
  await db.query(`UPDATE sales.quotes SET valid_until=CAST(:day AS date)+5 WHERE id=CAST(:id AS bigint)`,{replacements:{id:quote.id,day:today}});
  // Kabul (referansla); kabul edilen revize edilemez.
  const accepted=await command(`/sales/quotes/${quote.id}/actions/accept`,{version:quote.version,reference:'PO-2026-77',note:'E-posta ile onaylandı'});
  assert.equal(accepted.res.status,200,JSON.stringify(accepted.data));
  quote=await detail(quote.id);
  assert.deepEqual([quote.status,quote.decision.reference,quote.decision.reason],['accepted','PO-2026-77','E-posta ile onaylandı']);
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/revise`,{version:quote.version})).data.error,'INVALID_QUOTE_STATUS');
  // Ret gerekçe ister; reddedilen revize edilebilir.
  const other=await detail((await command('/sales/quotes',{customer_id:abcKimya.id,currency:'TRY',lines:[manualLine]})).data.item.id);
  assert.equal((await command(`/sales/quotes/${other.id}/actions/send`,{version:other.version})).res.status,200);
  const sentOther=await detail(other.id);
  assert.equal((await command(`/sales/quotes/${other.id}/actions/reject`,{version:sentOther.version})).data.error,'REASON_REQUIRED');
  assert.equal((await command(`/sales/quotes/${other.id}/actions/reject`,{version:sentOther.version,reason:'Fiyat yüksek'})).res.status,200);
  const rejected=await detail(other.id);
  assert.equal((await command(`/sales/quotes/${other.id}/actions/revise`,{version:rejected.version})).res.status,200);
  const reopened=await detail(other.id);assert.deepEqual([reopened.status,reopened.revision,reopened.decision],['draft',1,null]);
  // İptal: gerekçeli; iptal edilen düzenlenemez.
  assert.equal((await command(`/sales/quotes/${other.id}/actions/cancel`,{version:reopened.version,reason:'Müşteri vazgeçti'})).res.status,200);
  const cancelled=await detail(other.id);
  assert.equal((await command(`/sales/quotes/${other.id}/actions/update`,{version:cancelled.version,...header(cancelled),lines:[]})).data.error,'QUOTE_NOT_EDITABLE');
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='sales.quotes' AND entity_id=:id ORDER BY id`,{id:other.id})).map(row=>row.action);
  assert.deepEqual(actions,['sales.quote.created','sales.quote.sent','sales.quote.rejected','sales.quote.revised','sales.quote.cancelled']);
 });

 await t.test('Repeated requests replay; concurrent sends have one winner',async()=>{
  const key=randomUUID(),body={customer_id:xyz.id,lines:[manualLine]};
  const first=await command('/sales/quotes',body,{key}), second=await command('/sales/quotes',body,{key});
  assert.equal(second.res.headers.get('idempotency-replayed'),'true');assert.equal(second.data.item.number,first.data.item.number);
  assert.equal((await command('/sales/quotes',{...body,lines:[]},{key})).data.error,'IDEMPOTENCY_KEY_REUSED');
  const target=await detail(first.data.item.id);
  const results=await Promise.all([1,2,3].map(()=>command(`/sales/quotes/${target.id}/actions/send`,{version:target.version})));
  assert.equal(results.filter(result=>result.res.status===200).length,1,JSON.stringify(results.map(r=>r.data)));
  assert.equal((await rows(`SELECT count(*)::int AS n FROM sales.quote_revisions WHERE quote_id=CAST(:id AS bigint)`,{id:target.id}))[0].n,1);
 });

 await t.test('Tooling and overhead (percent of direct cost) are part of the calculated price',async()=>{
  // 10 adet: malzeme 50/adet + takım 100/parti (10/adet) = 60 doğrudan; %15 genel gider → 69; %10 kâr → 75,90.
  const line={part_no:'OVH-1',quantity:'10',price_source:'calculated',margin_percent:'10',cost_components:[{kind:'material',basis:'per_piece',quantity:'1',unit_cost:'50'},
   {kind:'tooling',basis:'per_lot',quantity:'1',unit_cost:'100'},{kind:'overhead',basis:'percent',quantity:'15'}]};
  const created=await command('/sales/quotes',{customer_id:xyz.id,lines:[line]});assert.equal(created.res.status,201,JSON.stringify(created.data));
  const item=await detail(created.data.item.id), [row]=item.lines;
  assert.deepEqual([row.unit_cost,row.suggested_unit_price,row.unit_price],['69.0000','75.90','75.9000']);
  assert.deepEqual(row.cost_components.map(c=>[c.kind,c.basis,c.amount]),[['material','per_piece','50.0000'],['tooling','per_lot','100.0000'],['overhead','percent',null]]);
  // Yüzde yalnız genel giderde; DB kısıtı da korur.
  assert.equal((await command('/sales/quotes',{customer_id:xyz.id,lines:[{...line,cost_components:[{kind:'material',basis:'percent',quantity:'5'}]}]})).data.error,'INVALID_COST_COMPONENT');
  await assert.rejects(db.query(`UPDATE sales.quote_cost_components SET kind='material' WHERE basis='percent'`));
 });

 await t.test('A failing last step rolls back the quote, its number and its idempotency record',async()=>{
  const counter=async()=>(await rows(`SELECT last_value::int AS v FROM core.number_counters WHERE kind='sales.quote:XYZ' AND year=0`))[0].v;
  const before=await counter();
  const repository=createQuotesRepository(db), customers=createSalesRepository(db);
  const broken=createQuotesService({...repository,audit:async()=>{throw new Error('audit bozuk');}},{parties:buildPartyOperations(db),
   companyProfile:buildCompanyProfileReader(db),customers:{get:(id,transaction)=>customers.getCustomer(id,transaction)}});
  const me=(await get('/auth/me')).data.user, key=randomUUID();
  await assert.rejects(broken.createQuote({actor:{...me,id:me.id},requestId:'test',idempotencyKey:key},{customer_id:xyz.id,lines:[manualLine]}),/audit bozuk/);
  assert.equal(await counter(),before);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.idempotency_records WHERE key=:key`,{key}))[0].n,0);
  const next=await command('/sales/quotes',{customer_id:xyz.id});
  assert.equal(next.data.item.number,`XYZ-${String(before+1).padStart(3,'0')}`);
 });

 await t.test('Material price list (K-098): definitions CRUD, validation, unique name; costing users read active items only',async()=>{
  const created=await command('/settings/material-prices',{name:'Al 7075-T6',standard:'AMS 4078',density:'2,81',kg_price:'450.5'});
  assert.equal(created.res.status,201,JSON.stringify(created.data));
  assert.deepEqual([created.data.item.density,created.data.item.kg_price,created.data.item.active],['2.81','450.5',true]);
  assert.equal((await command('/settings/material-prices',{name:'al 7075-t6',density:'2.8',kg_price:'1'})).data.error,'DUPLICATE_NAME');
  for(const density of ['0','-1','31','abc','2.12345']) assert.equal((await command('/settings/material-prices',{name:'X'+density,density,kg_price:'1'})).data.error,'INVALID_DENSITY',density);
  assert.equal((await command('/settings/material-prices',{name:'Y',density:'7.85',kg_price:'-5'})).data.error,'INVALID_PRICE');
  const steel=(await command('/settings/material-prices',{name:'Çelik 4140',density:'7.85',kg_price:'95'})).data.item;
  const off=await command(`/settings/material-prices/${steel.id}/actions/update`,{version:steel.version,name:steel.name,standard:null,density:steel.density,kg_price:steel.kg_price,active:false});
  assert.equal(off.res.status,200,JSON.stringify(off.data));
  const listed=await get('/sales/quotes/material-prices');
  assert.equal(listed.res.status,200);
  assert.deepEqual(listed.data.items.map(x=>[x.name,x.density,x.kg_price,x.currency]),[['Al 7075-T6','2.81','450.5','TRY']]);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE action LIKE 'settings.material-price.%'`))[0].n,3);
  // Maliyet izni olmayan teklif sorumlusu listeyi okuyamaz; tanım ekranına da erişemez.
  const clerk=await login('clerk@example.test','Kisisel-parola-2026!');
  assert.equal((await get('/sales/quotes/material-prices',clerk)).res.status,403);
  assert.equal((await get('/settings/material-prices',clerk)).res.status,403);
  // Migration 20261201000300: teklif hazırlayan role (sales.quotes.update) liste izinleri verilir, audit'e yazılır; tekrar çalışınca çoğaltmaz.
  await quoteRolesMigration.up({sequelize:db});await quoteRolesMigration.up({sequelize:db});
  const granted=await rows(`SELECT p.code FROM system.role_permissions rp JOIN system.roles r ON r.id=rp.role_id JOIN system.permissions p ON p.id=rp.permission_id
   WHERE r.code='quote_clerk' AND p.code LIKE 'settings.material-prices.%' ORDER BY p.code`);
  assert.deepEqual(granted.map(x=>x.code),['settings.material-prices.read','settings.material-prices.update']);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE request_id='migration:20261201000300-material-prices-quote-roles'`))[0].n,2);
  const fresh=await login('clerk@example.test','Kisisel-parola-2026!');
  assert.equal((await get('/settings/material-prices',fresh)).res.status,200);
  // Fiyat oluşturma ucu hâlâ maliyet izni ister.
  assert.equal((await get('/sales/quotes/material-prices',fresh)).res.status,403);
 });
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon testi (npm run test:integration; gerçek PostgreSQL gerekir).
 * Adım 08 kabul ölçütleri: migration ve izinler; firma profili (version 0 ile oluşturma, IBAN, para birimi başına hesap, audit);
 * müşteri ön eki + yıl + ön ek başına boşluksuz numara (eşzamanlı); kalemlerin tam liste eşitlenmesi ve DB'de hesaplanan
 * fiyat/toplamlar; maliyet izni olmadan gizleme/ret/koruma; gönderimde dondurma ve sonradan değişmeyen belge (salt-ekleme);
 * aynı kayıt üzerinde revizyon; süresi geçmiş kabul reddi, kabul/ret/iptal kayıtları; tekrar istek ve eşzamanlı gönderim;
 * son adım hatasında numara ve idempotency kaydı dahil tam rollback. Veriler uydurmadır; gerçek müşteri verisi kullanılmaz.
 */
