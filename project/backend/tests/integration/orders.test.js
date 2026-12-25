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
// Diğer router'lar.
import { buildAuditRouter } from '../../src/modules/audit/index.js';
import { buildUsersRouter } from '../../src/modules/users/index.js';
import { buildSettingsRouter,buildProcessTypeReader } from '../../src/modules/settings/index.js';
import { buildAccountingRouter } from '../../src/modules/accounting/index.js';
import { buildSalesRouter } from '../../src/modules/sales/index.js';
import { buildProductionRouter,buildProductionOperations } from '../../src/modules/production/index.js';
// Rollback senaryosu için sipariş servisi ve repository'si.
import { createOrdersService } from '../../src/modules/sales/orders.service.js';
import { createOrdersRepository } from '../../src/modules/sales/orders.repository.js';
// Test DB adresi ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN üretir (ISO 13616 kontrol haneleri); test verisi uydurmadır.
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Ana test: teklif → sipariş → iş emri gerçek PostgreSQL ve HTTP ile.
test('Orders, parts and work orders: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Orders-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'orders-admin@example.test',fullName:'Sipariş Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='orders-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('orders-admin@example.test',adminPassword);
 const command=(path,body,{as=cookie,key=randomUUID()}={})=>request(path,{method:'POST',body,cookie:as,key});
 const get=(path,as=cookie)=>request(path,{cookie:as});
 const [{year,today}]=await rows(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year,to_char((now() AT TIME ZONE 'Europe/Istanbul')::date,'YYYY-MM-DD') AS today`);
 const order=async id=>(await get('/sales/orders/'+id)).data.item;
 // Kullanıcı oluşturur (geçici parola değiştirilir) ve oturum çerezi döner.
 async function userWith(code,permissions) {
  const role=(await command('/users/roles',{code,name:code})).data.item;
  assert.equal((await command(`/users/roles/${role.id}/actions/assign-permissions`,{version:role.version,permission_codes:permissions})).res.status,200);
  const temporary='Gecici-parola-2026!',personal='Kisisel-parola-2026!',email=code+'@example.test';
  assert.equal((await command('/users/users',{email,full_name:code,role_codes:[code],temporary_password:temporary})).res.status,201);
  const first=await login(email,temporary);
  assert.equal((await request('/auth/password/change',{method:'POST',body:{current_password:temporary,new_password:personal},cookie:first})).res.status,200);
  return login(email,personal);
 }
 // Kabul edilmiş teklif hazırlar.
 async function acceptedQuote(customerId,lines) {
  const created=(await command('/sales/quotes',{customer_id:customerId})).data.item;
  const detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:detail.payment_terms,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines});
  assert.equal(updated.res.status,200,JSON.stringify(updated.data));
  const sent=await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.data.item.version});assert.equal(sent.res.status,200,JSON.stringify(sent.data));
  const accepted=await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.data.item.version});assert.equal(accepted.res.status,200,JSON.stringify(accepted.data));
  return (await get('/sales/quotes/'+created.id)).data.item;
 }
 // Sipariş ayrıntısını taslak güncelleme gövdesine çevirir.
 const draftBody=(item,change=line=>line)=>({version:item.version,customer_po:item.customer_po,order_date:item.order_date,due_date:item.due_date,delivery_place:item.delivery_place,
  freight_by:item.freight_by,payment_terms:item.payment_terms,notes:item.notes,lines:item.lines.map(line=>change({id:line.id,quote_line_id:line.quote_line_id,quantity:line.quantity,
   due_date:line.due_date,lot_no:line.lot_no,material_grade:line.material_grade,material_standard:line.material_standard,material_size:line.material_size,
   processes:line.processes.map(p=>({process_type_id:p.process_type_id,stage:p.stage,notes:p.notes}))}))});
 let customer, quote, types, first, second;

 await t.test('Migration adds tables, seed process types and twelve permissions',async()=>{
  const tables=(await rows(`SELECT to_regclass(name)::text AS t FROM unnest(ARRAY['external.process_types','production.parts','production.part_revisions','sales.orders',
   'sales.order_lines','sales.order_line_processes','production.work_orders']) AS name`)).map(row=>row.t);
  assert.ok(tables.every(Boolean),JSON.stringify(tables));
  const me=(await get('/auth/me')).data.user;
  for(const code of ['sales.orders.read','sales.orders.create','sales.orders.update','sales.orders.confirm','sales.orders.cancel','sales.orders.change-due',
   'production.parts.read','production.parts.update','production.work-orders.read','production.work-orders.mark-urgent','settings.process-types.read','settings.process-types.update'])
   assert.ok(me.permissions.includes(code),code);
  types=(await get('/settings/process-types')).data.items;
  assert.equal(types.length,7);assert.deepEqual(types.filter(x=>x.default_stage==='pre').map(x=>x.name).sort(),['Isıl işlem','Ultrasonik test']);
 });

 await t.test('Process types: create, case-insensitive unique name, deactivate',async()=>{
  const created=await command('/settings/process-types',{name:'Pasivasyon',default_stage:'post'});assert.equal(created.res.status,201,JSON.stringify(created.data));
  // K-059: aynı ad aynı aşamada reddedilir; farklı aşamada ayrı kayıt olur.
  assert.equal((await command('/settings/process-types',{name:'pasivasyon',default_stage:'post'})).data.error,'DUPLICATE_NAME');
  const twin=await command('/settings/process-types',{name:'pasivasyon',default_stage:'pre'});assert.equal(twin.res.status,201,JSON.stringify(twin.data));
  assert.equal((await command(`/settings/process-types/${twin.data.item.id}/actions/update`,{version:twin.data.item.version,name:'pasivasyon',default_stage:'post',active:true})).data.error,'DUPLICATE_NAME');
  assert.equal((await command(`/settings/process-types/${twin.data.item.id}/actions/delete`,{version:twin.data.item.version})).res.status,200);
  assert.equal((await command('/settings/process-types',{name:'X',default_stage:'middle'})).data.error,'INVALID_STAGE');
  const off=await command(`/settings/process-types/${created.data.item.id}/actions/update`,{version:0,name:'Pasivasyon',default_stage:'post',active:false});
  assert.equal(off.res.status,200);assert.equal(off.data.item.active,false);
  const active=(await get('/sales/orders/process-types')).data.items;
  assert.equal(active.length,7);assert.ok(!active.some(x=>x.name==='Pasivasyon'));
  types=(await get('/settings/process-types')).data.items;
 });

 await t.test('Setup: company profile, customer and accepted quote',async()=>{
  const profile=await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]});
  assert.equal(profile.res.status,200,JSON.stringify(profile.data));
  const created=await command('/sales/customers',{code_prefix:'ASE',party:{legal_name:'ASE Savunma A.Ş.',tax_id:'1111111111',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}});
  assert.equal(created.res.status,201,JSON.stringify(created.data));customer=created.data.item;
  quote=await acceptedQuote(customer.id,[{part_no:'PRC-100',description:'Burç',drawing_revision:'C',quantity:'280',unit_price:'16.50'},
   {part_no:'PRC-200',description:'Gövde',material_grade:'Ti-6Al-4V',material_size:'Ø50 x 120 mm',quantity:'40',unit_price:'204'}]);
  assert.equal(quote.status,'accepted');
  // Teklif kaleminde malzeme cinsi ve ölçü (K-102).
  assert.deepEqual(quote.lines.map(l=>[l.material_grade,l.material_size]),[[null,null],['Ti-6Al-4V','Ø50 x 120 mm']]);
 });

 await t.test('Only accepted quotes convert; PO is required and unique per customer (case-insensitive)',async()=>{
  const draft=(await command('/sales/quotes',{customer_id:customer.id})).data.item;
  assert.equal((await command(`/sales/quotes/${draft.id}/actions/convert-to-order`,{customer_po:'PO-X'})).data.error,'QUOTE_NOT_ACCEPTED');
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'x'.repeat(101)})).data.error,'INVALID_CUSTOMER_PO');
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-1',quote_line_ids:['999999']})).data.error,'UNKNOWN_QUOTE_LINE');
  const converted=await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-1001'});
  assert.equal(converted.res.status,201,JSON.stringify(converted.data));
  assert.deepEqual([converted.data.item.status,converted.data.item.work_order_number],['draft',null]);
  first=await order(converted.data.item.id);
  assert.deepEqual(first.lines.map(l=>[l.line_no,l.part_no,l.drawing_revision,l.quantity,l.unit_price,l.due_date]),
   [[1,'PRC-100','C','280.0000','16.5000',null],[2,'PRC-200',null,'40.0000','204.0000',null]]);
  // Malzeme cinsi ve ölçü teklif kaleminden gelir (parça kartı henüz yok).
  assert.deepEqual(first.lines.map(l=>[l.material_grade,l.material_size]),[[null,null],['Ti-6Al-4V','Ø50 x 120 mm']]);
  assert.equal(first.order_date,today);assert.equal(first.subtotal,'12780.00');assert.equal(first.quote.number,quote.number);
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'po-1001'})).data.error,'DUPLICATE_CUSTOMER_PO');
 });

 await t.test('Draft update: lines only from the quote, processes must be active, due date required to confirm',async()=>{
  assert.equal((await command(`/sales/orders/${first.id}/actions/confirm`,{version:first.version})).data.error,'DUE_DATE_REQUIRED');
  const heat=types.find(x=>x.name==='Isıl işlem'), coating=types.find(x=>x.name==='Kaplama'), inactive=types.find(x=>x.name==='Pasivasyon');
  const other=(await command('/sales/quotes',{customer_id:customer.id})).data.item;
  const otherLine=await command(`/sales/quotes/${other.id}/actions/update`,{version:0,currency:'TRY',vat_rate:'20',validity_days:3,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'Z',quantity:'1',unit_price:'1'}]});
  const foreignLine=(await get('/sales/quotes/'+other.id)).data.item.lines[0].id;assert.equal(otherLine.res.status,200);
  assert.equal((await command(`/sales/orders/${first.id}/actions/update`,draftBody(first,line=>({...line,quote_line_id:foreignLine,id:undefined})))).data.error,'UNKNOWN_QUOTE_LINE');
  assert.equal((await command(`/sales/orders/${first.id}/actions/update`,draftBody(first,line=>({...line,processes:[{process_type_id:inactive.id,stage:'post'}]})))).data.error,'PROCESS_TYPE_INACTIVE');
  assert.equal((await command(`/sales/orders/${first.id}/actions/update`,draftBody(first,line=>({...line,quantity:300})))).data.error,'INVALID_QUANTITY');
  // Termin bugünden önce olamaz (sipariş ve kalem).
  assert.equal((await command(`/sales/orders/${first.id}/actions/update`,{...draftBody(first),due_date:'2020-01-01'})).data.error,'DUE_DATE_IN_PAST');
  assert.equal((await command(`/sales/orders/${first.id}/actions/update`,draftBody(first,line=>({...line,due_date:'2020-01-01'})))).data.error,'DUE_DATE_IN_PAST');
  // Termin siparişin üst kısmında (2030-12-20); 1. kalemin kendi termini var, 2. kalem sipariş terminine uyar.
  const body={...draftBody(first,line=>line.quote_line_id===first.lines[0].quote_line_id
   ?{...line,due_date:'2030-12-15',lot_no:'K-01',material_grade:'AL 7075-T6',material_standard:'AMS 4078',material_size:'Ø40x60',quantity:'300',
     processes:[{process_type_id:heat.id,stage:'pre'},{process_type_id:coating.id,stage:'post',standard:'MIL-A-8625 Tip II',notes:'Siyah anodize'}]}
   :{...line,due_date:null}),due_date:'2030-12-20'};
  const updated=await command(`/sales/orders/${first.id}/actions/update`,body);assert.equal(updated.res.status,200,JSON.stringify(updated.data));
  first=await order(first.id);
  assert.deepEqual(first.lines[0].processes.map(p=>[p.name,p.stage,p.standard,p.notes]),[['Isıl işlem','pre',null,null],['Kaplama','post','MIL-A-8625 Tip II','Siyah anodize']]);
  assert.equal(first.lines[0].quantity,'300.0000');assert.equal(first.lines[0].quote_quantity,'280.0000');
  assert.equal(first.lines[0].unit_price,'16.5000');
 });

 await t.test('Confirm creates parts, IE number and one work order per line; replay and concurrency are safe',async()=>{
  const key=randomUUID(), body={version:first.version};
  const confirmed=await command(`/sales/orders/${first.id}/actions/confirm`,body,{key});
  assert.equal(confirmed.res.status,200,JSON.stringify(confirmed.data));
  assert.equal(confirmed.data.item.work_order_number,`IE-${year}-0001`);
  const replay=await command(`/sales/orders/${first.id}/actions/confirm`,body,{key});
  assert.equal(replay.res.headers.get('idempotency-replayed'),'true');assert.deepEqual(replay.data,confirmed.data);
  first=await order(first.id);
  assert.deepEqual(first.lines.map(l=>l.work_order.number),[`IE-${year}-0001-001`,`IE-${year}-0001-002`]);
  assert.deepEqual([first.due_date,first.original_due_date],['2030-12-20','2030-12-20']);
  assert.deepEqual(first.lines.map(l=>[l.due_date,l.effective_due_date,l.effective_original_due_date]),[['2030-12-15','2030-12-15','2030-12-15'],[null,'2030-12-20','2030-12-20']]);
  assert.equal((await rows('SELECT count(*)::int AS n FROM production.work_orders'))[0].n,2);
  const parts=await rows(`SELECT part_no,name,material_grade,material_size FROM production.parts ORDER BY part_no`);
  assert.deepEqual(parts.map(p=>[p.part_no,p.name,p.material_grade]),[['PRC-100','Burç','AL 7075-T6'],['PRC-200','Gövde','Ti-6Al-4V']]);
  assert.deepEqual((await rows(`SELECT r.revision FROM production.part_revisions r JOIN production.parts p ON p.id=r.part_id ORDER BY p.part_no`)).map(r=>r.revision),['C',null]);
  // Onaylı siparişte taslak güncellemesi ve ikinci onay reddedilir.
  assert.equal((await command(`/sales/orders/${first.id}/actions/update`,draftBody(first))).data.error,'ORDER_NOT_EDITABLE');
  assert.equal((await command(`/sales/orders/${first.id}/actions/confirm`,{version:first.version})).data.error,'INVALID_ORDER_STATUS');
  // İkinci sipariş: eşzamanlı iki onaydan biri kazanır; tek iş emri seti.
  const converted=await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-1002',quote_line_ids:[quote.lines[0].id]});
  second=await order(converted.data.item.id);
  // Öneriler: malzeme parça kartından, dış prosesler önceki siparişten; diğer siparişteki adet görünür.
  assert.deepEqual([second.lines[0].material_grade,second.lines[0].material_size],['AL 7075-T6','Ø40x60']);
  assert.deepEqual(second.lines[0].processes.map(p=>p.name),['Isıl işlem','Kaplama']);
  assert.equal(second.lines[0].ordered_elsewhere,'300.0000');
  const dated=await command(`/sales/orders/${second.id}/actions/update`,{...draftBody(second,line=>({...line,lot_no:'k-01'})),due_date:'2031-01-10'});
  assert.equal(dated.res.status,200);second=await order(second.id);
  // Taslakta kalmış geçmiş termin: başka alanın kaydı engellenmez, onay reddedilir.
  await db.query(`UPDATE sales.orders SET due_date='2020-01-01' WHERE id=:id`,{replacements:{id:second.id}});second=await order(second.id);
  const stale=await command(`/sales/orders/${second.id}/actions/update`,{...draftBody(second),notes:'eski termin'});assert.equal(stale.res.status,200,JSON.stringify(stale.data));
  second=await order(second.id);
  assert.equal((await command(`/sales/orders/${second.id}/actions/confirm`,{version:second.version})).data.error,'DUE_DATE_IN_PAST');
  assert.equal((await command(`/sales/orders/${second.id}/actions/update`,{...draftBody(second),due_date:'2031-01-10'})).res.status,200);second=await order(second.id);
  assert.equal(second.lines[0].lot_no_reused,true);
  const results=await Promise.all([1,2].map(()=>command(`/sales/orders/${second.id}/actions/confirm`,{version:second.version})));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[200,409]);
  assert.equal((await rows('SELECT count(*)::int AS n FROM production.work_orders'))[0].n,3);
  assert.equal((await rows('SELECT count(*)::int AS n FROM production.parts'))[0].n,2);
  second=await order(second.id);assert.equal(second.work_order_number,`IE-${year}-0002`);
  assert.equal(second.lines[0].work_order.number,`IE-${year}-0002-001`);
  // Teklif ekranı: kalem başına sipariş edilen adet ve bağlı siparişler.
  const q=(await get('/sales/quotes/'+quote.id)).data.item;
  assert.deepEqual(q.lines.map(l=>l.ordered_quantity),['580.0000','40.0000']);
  assert.deepEqual(q.orders.map(o=>o.customer_po),['PO-1001','PO-1002']);
 });

 await t.test('Due date change keeps the original; line info is editable after confirm; work orders read from the line',async()=>{
  const line=first.lines[1];
  assert.equal((await command(`/sales/orders/${first.id}/lines/${line.id}/actions/change-due`,{version:first.version,due_date:'2020-01-01',reason:'x'})).data.error,'DUE_DATE_IN_PAST');
  assert.equal((await command(`/sales/orders/${first.id}/actions/change-due`,{version:first.version,due_date:'2020-01-01',reason:'x'})).data.error,'DUE_DATE_IN_PAST');
  assert.equal((await command(`/sales/orders/${first.id}/lines/${line.id}/actions/change-due`,{version:first.version,due_date:'2030-12-28'})).data.error,'REASON_REQUIRED');
  const changed=await command(`/sales/orders/${first.id}/lines/${line.id}/actions/change-due`,{version:first.version,due_date:'2030-12-28',reason:'Müşteri talebi'});
  assert.equal(changed.res.status,200,JSON.stringify(changed.data));
  assert.equal((await command(`/sales/orders/${first.id}/lines/${line.id}/actions/change-due`,{version:first.version,due_date:'2030-12-29',reason:'x'})).data.error,'VERSION_CONFLICT');
  first=await order(first.id);
  assert.deepEqual([first.lines[1].due_date,first.lines[1].effective_original_due_date],['2030-12-28','2030-12-20']);
  const [entry]=await rows(`SELECT reason,before,after FROM core.audit_logs WHERE action='sales.order-line.due-changed'`);
  assert.equal(entry.reason,'Müşteri talebi');assert.equal(entry.before.due_date,null);assert.equal(entry.after.order_due_date,'2030-12-20');
  // Sipariş termini: gerekçe zorunlu; ilk termin korunur; kendi termini olmayan kalemler uyar.
  assert.equal((await command(`/sales/orders/${first.id}/actions/change-due`,{version:first.version,due_date:'2031-01-05'})).data.error,'REASON_REQUIRED');
  const moved=await command(`/sales/orders/${first.id}/actions/change-due`,{version:first.version,due_date:'2031-01-05',reason:'Malzeme gecikmesi'});
  assert.equal(moved.res.status,200,JSON.stringify(moved.data));first=await order(first.id);
  assert.deepEqual([first.due_date,first.original_due_date],['2031-01-05','2030-12-20']);
  // Kalemin kendi termini kaldırılınca sipariş terminine döner.
  const cleared=await command(`/sales/orders/${first.id}/lines/${line.id}/actions/change-due`,{version:first.version,due_date:null,reason:'Sipariş terminine uyar'});
  assert.equal(cleared.res.status,200,JSON.stringify(cleared.data));first=await order(first.id);
  assert.deepEqual([first.lines[1].due_date,first.lines[1].effective_due_date],[null,'2031-01-05']);
  const info=await command(`/sales/orders/${first.id}/lines/${line.id}/actions/update`,{version:first.version,lot_no:'K-77',material_grade:'Ti6Al4V',material_standard:'AMS 4911',material_size:null,processes:[]});
  assert.equal(info.res.status,200,JSON.stringify(info.data));
  // Malzeme standardı onaylı kalemde de güncellenir; çok uzun değer reddedilir.
  assert.equal((await order(first.id)).lines.find(l=>l.id===line.id).material_standard,'AMS 4911');
  assert.equal((await command(`/sales/orders/${first.id}/lines/${line.id}/actions/update`,{version:(await order(first.id)).version,lot_no:'K-77',material_grade:'Ti6Al4V',material_standard:'x'.repeat(101),material_size:null,processes:[]})).data.error,'INVALID_MATERIAL');
  const list=(await get('/production/work-orders')).data;
  const group=list.items.find(g=>g.order.work_order_number===`IE-${year}-0001`);
  assert.deepEqual(group.work_orders.map(w=>[w.number,w.due_date,w.lot_no]),[[`IE-${year}-0001-001`,'2030-12-15','K-01'],[`IE-${year}-0001-002`,'2031-01-05','K-77']]);
  assert.equal(group.work_orders[0].unit_price,undefined);
 });

 await t.test('Urgent work orders sort their group first; production role sees no prices and cannot touch orders',async()=>{
  const groups=(await get('/production/work-orders')).data.items;
  assert.deepEqual(groups.map(g=>g.order.work_order_number),[`IE-${year}-0001`,`IE-${year}-0002`]);
  const wo=groups[1].work_orders[0];
  const marked=await command(`/production/work-orders/${wo.id}/actions/mark-urgent`,{version:wo.version,urgent:true,note:'Müşteri hattı durdu'});
  assert.equal(marked.res.status,200,JSON.stringify(marked.data));assert.equal(marked.data.item.is_urgent,true);
  const sorted=(await get('/production/work-orders')).data.items;
  assert.deepEqual(sorted.map(g=>[g.order.work_order_number,g.has_urgent]),[[`IE-${year}-0002`,true],[`IE-${year}-0001`,false]]);
  assert.equal((await get('/production/work-orders?urgent=true')).data.total,1);
  const worker=await userWith('planner',['production.work-orders.read','production.parts.read']);
  const seen=await get('/production/work-orders',worker);assert.equal(seen.res.status,200);
  assert.ok(!JSON.stringify(seen.data).includes('unit_price'));
  assert.equal((await get('/sales/orders',worker)).res.status,403);
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-9'},{as:worker})).res.status,403);
  assert.equal((await command(`/production/work-orders/${wo.id}/actions/mark-urgent`,{version:1,urgent:false},{as:worker})).res.status,403);
  const parts=(await get('/production/parts',worker)).data;assert.equal(parts.total,2);
  const part=(await get('/production/parts/'+parts.items.find(p=>p.part_no==='PRC-100').id,worker)).data.item;
  const history=(await get('/production/parts/'+part.id+'/orders?limit=1',worker)).data;
  assert.equal(history.has_more,true);
  assert.equal(history.items[0].id,part.orders[0].id);
  const revisions=(await get('/production/part-revisions?part_id='+part.id,worker)).data.items;
  assert.ok(revisions.length>0);
  const filtered=await get('/production/parts/'+part.id+'/orders?revision_id='+revisions[0].id,worker);
  assert.equal(filtered.res.status,200);
  assert.ok(filtered.data.items.every(r=>r.drawing_revision===revisions[0].revision));
  assert.equal((await get('/production/operations?work_order_id='+wo.id,worker)).res.status,200);
  assert.deepEqual(part.orders.map(o=>o.work_order).sort(),[`IE-${year}-0001-001`,`IE-${year}-0002-001`]);
 });

 await t.test('Cancelling lines cancels work orders; last line cancels the order; cancelled PO is reusable',async()=>{
  first=await order(first.id);
  const line=first.lines[0];
  assert.equal((await command(`/sales/orders/${first.id}/lines/${line.id}/actions/cancel`,{version:first.version})).data.error,'REASON_REQUIRED');
  const cancelled=await command(`/sales/orders/${first.id}/lines/${line.id}/actions/cancel`,{version:first.version,reason:'Müşteri vazgeçti'});
  assert.equal(cancelled.res.status,200,JSON.stringify(cancelled.data));assert.equal(cancelled.data.item.status,'confirmed');
  first=await order(first.id);
  assert.deepEqual(first.lines.map(l=>[l.status,l.work_order.status]),[['cancelled','cancelled'],['open','planned']]);
  assert.equal(first.subtotal,'8160.00');
  const last=await command(`/sales/orders/${first.id}/lines/${first.lines[1].id}/actions/cancel`,{version:first.version,reason:'Sipariş iptal'});
  assert.equal(last.data.item.status,'cancelled');
  // İptal edilen PO aynı müşteride yeniden kullanılabilir; taslak iptali numara harcamaz.
  const again=await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-1001'});assert.equal(again.res.status,201,JSON.stringify(again.data));
  const draft=await order(again.data.item.id);
  const dropped=await command(`/sales/orders/${draft.id}/actions/cancel`,{version:draft.version,reason:'Yanlış giriş'});
  assert.deepEqual([dropped.data.item.status,dropped.data.item.work_order_number],['cancelled',null]);
  // Kalem eki iptalden sonra yeniden verilmez: iptal edilen iş emirleri kayıtta kalır.
  assert.deepEqual((await rows(`SELECT number,status FROM production.work_orders ORDER BY number`)).map(r=>r.number+':'+r.status),
   [`IE-${year}-0001-001:cancelled`,`IE-${year}-0001-002:cancelled`,`IE-${year}-0002-001:planned`]);
  assert.equal((await get('/production/work-orders?status=cancelled')).data.items[0].order.work_order_number,`IE-${year}-0001`);
 });

 await t.test('Home page numbers count every work order, not only the listed page',async()=>{
  const open=await rows(`SELECT id::text AS id,order_line_id::text AS line FROM production.work_orders WHERE status IN ('planned','released')`);
  assert.ok(open.length>0);
  const numbers=async()=>{const d=(await get('/production/work-orders?status=open&limit=1')).data;return [d.active_count,d.overdue_count];};
  const due=(await rows(`SELECT id::text AS id,to_char(due_date,'YYYY-MM-DD') AS due FROM sales.order_lines WHERE id=CAST(:id AS bigint)`,{id:open[0].line}))[0];
  const setDue=shift=>db.query(`UPDATE sales.order_lines SET due_date=(now() AT TIME ZONE 'Europe/Istanbul')::date+CAST(:shift AS int) WHERE id=CAST(:id AS bigint)`,{replacements:{shift,id:due.id}});
  await setDue(0);const [active,late]=await numbers();assert.equal(active,open.length);// bugün terminli olan gecikmiş sayılmaz
  await setDue(-1);assert.deepEqual(await numbers(),[active,late+1]);
  // Sayfa boş olsa bile sayılar tam gelir.
  const empty=(await get('/production/work-orders?status=open&limit=1&offset=1000')).data;
  assert.deepEqual([empty.items.length,empty.active_count,empty.overdue_count],[0,active,late+1]);
  await db.query(`UPDATE sales.order_lines SET due_date=CAST(:due AS date) WHERE id=CAST(:id AS bigint)`,{replacements:{due:due.due,id:due.id}});
 });

 await t.test('Copy quote: new number, R0, lines and terms copied, RFQ number cleared',async()=>{
  const copied=await command(`/sales/quotes/${quote.id}/actions/copy`,{});assert.equal(copied.res.status,201,JSON.stringify(copied.data));
  const item=(await get('/sales/quotes/'+copied.data.item.id)).data.item;
  assert.notEqual(item.number,quote.number);assert.deepEqual([item.status,item.revision,item.customer_rfq_no],['draft',0,null]);
  assert.deepEqual(item.lines.map(l=>[l.part_no,l.quantity,l.unit_price]),quote.lines.map(l=>[l.part_no,l.quantity,l.unit_price]));
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/copy`,{x:1})).data.error,'UNKNOWN_FIELD');
  const [{action}]=await rows(`SELECT after->>'copied_from' AS action FROM core.audit_logs WHERE entity_id=:id AND action='sales.quote.created'`,{id:item.id});
  assert.equal(action,quote.number);
 });

 await t.test('Cross-module: inactive customer blocks conversion; failing step rolls back parts, numbers and work orders',async()=>{
  // Başarısız iş emri adımı: sipariş taslak kalır, parça ve sayaç geri alınır.
  const converted=await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-RB'});
  let draft=await order(converted.data.item.id);
  await command(`/sales/orders/${draft.id}/actions/update`,{...draftBody(draft),due_date:'2031-02-01'});
  draft=await order(draft.id);
  await db.query(`UPDATE sales.order_lines SET part_no='PRC-NEW' WHERE order_id=:id AND line_no=1`,{replacements:{id:draft.id}});
  const counter=async()=>(await rows(`SELECT last_value FROM core.number_counters WHERE kind='production.work-order'`))[0].last_value;
  const before=await counter(), operations=buildProductionOperations(db);
  let calls=0;
  const broken=createOrdersService(createOrdersRepository(db),{processTypes:buildProcessTypeReader(db),production:{...operations,
   createWorkOrder:async(...args)=>{if(++calls===2) throw new Error('iş emri bozuk');return operations.createWorkOrder(...args);}}});
  const me=(await get('/auth/me')).data.user, key=randomUUID();
  await assert.rejects(broken.confirmOrder({actor:me,requestId:'test',idempotencyKey:key},draft.id,{version:draft.version}),/iş emri bozuk/);
  assert.equal(await counter(),before);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM production.parts WHERE part_no='PRC-NEW'`))[0].n,0);
  assert.equal((await order(draft.id)).status,'draft');
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.idempotency_records WHERE key=:key`,{key}))[0].n,0);
  // Pasif müşteri: yeni sipariş açılmaz, mevcutlar görünür.
  await db.query(`UPDATE accounting.parties SET active=false WHERE id=(SELECT party_id FROM sales.customers WHERE id=:id)`,{replacements:{id:customer.id}});
  assert.equal((await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-PASSIVE'})).data.error,'CUSTOMER_INACTIVE');
  assert.equal((await command(`/sales/orders/${draft.id}/actions/confirm`,{version:draft.version})).data.error,'CUSTOMER_INACTIVE');
  assert.equal((await get('/sales/orders/'+second.id)).res.status,200);
 });

 await t.test('Order form document: supplier, customer, form code from company profile; cancelled lines left out; read permission',async()=>{
  // Form kodu Firma bilgileri'nden; boşken null.
  let doc=await get(`/sales/orders/${first.id}/document`);
  assert.equal(doc.res.status,200,JSON.stringify(doc.data));
  assert.deepEqual(doc.data.item.form,{code:null,published_on:null,revision:null});
  const current=(await get('/settings/company-profile')).data.item;
  const {created_at,updated_at,...body}=current;
  const saved=await command('/settings/company-profile/actions/update',{...body,order_form_code:'FRM-05',order_form_published_on:'2026-12-01',order_form_revision:'00'});
  assert.equal(saved.res.status,200,JSON.stringify(saved.data));
  assert.equal((await command('/settings/company-profile/actions/update',{...body,version:saved.data.item.version,order_form_code:'X'.repeat(31)})).data.error,'INVALID_FORM_CODE');
  doc=await get(`/sales/orders/${first.id}/document`);
  const item=doc.data.item, detail=await order(first.id);
  assert.deepEqual(item.form,{code:'FRM-05',published_on:'2026-12-01',revision:'00'});
  assert.equal(item.supplier.legal_name,'Örnek Havacılık Ltd. Şti.');
  assert.equal(item.supplier.bank,undefined);
  assert.equal(item.customer.legal_name,'ASE Savunma A.Ş.');assert.equal(item.customer.address,'Örnek Cad. 1 Ankara');assert.equal(item.customer.tax_id,'1111111111');
  assert.equal(item.order.customer_po,detail.customer_po);
  assert.deepEqual(item.order.lines.map(l=>l.id),detail.lines.filter(l=>l.status!=='cancelled').map(l=>l.id));
  assert.ok(item.order.lines.every(l=>l.unit_price===undefined&&l.line_total===undefined));
  assert.deepEqual([item.order.subtotal,item.order.total,item.order.vat_amount],[undefined,undefined,undefined]);
  // Kurumsal müşteride hassas okuma kaydı yazılmaz.
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.access_logs WHERE resource_type='sales.orders'`))[0].n,0);
  // Yetki: sipariş okuma izni olmayan 403; bilinmeyen sipariş 404.
  const viewer=await userWith('doc-viewer',['production.work-orders.read']);
  assert.equal((await get(`/sales/orders/${first.id}/document`,viewer)).res.status,403);
  assert.equal((await get('/sales/orders/999999/document')).res.status,404);
 });

 // K-105: müşteri siparişi onaylar ama PO'yu sonra gönderir; sipariş PO'suz açılır, onaylanır, iş emri açılır; PO sonradan bir kez girilir.
 await t.test('Order without PO: convert, confirm and work orders; PO set once later, unique per customer, audited; update permission',async()=>{
  // Önceki testte pasife alınan müşteri yeniden etkin.
  await db.query(`UPDATE accounting.parties SET active=true WHERE id=(SELECT party_id FROM sales.customers WHERE id=:id)`,{replacements:{id:customer.id}});
  const converted=await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'',quote_line_ids:[quote.lines[1].id]});
  assert.equal(converted.res.status,201,JSON.stringify(converted.data));
  let pending=await order(converted.data.item.id);
  assert.equal(pending.customer_po,null);
  // Taslakta PO boş kaydedilebilir; onay PO istemez.
  const dated=await command(`/sales/orders/${pending.id}/actions/update`,{...draftBody(pending),customer_po:null,due_date:'2031-02-01'});
  assert.equal(dated.res.status,200,JSON.stringify(dated.data));pending=await order(pending.id);
  // Taslakta "set-po" yok (taslak güncellemesiyle girilir).
  assert.equal((await command(`/sales/orders/${pending.id}/actions/set-po`,{version:pending.version,customer_po:'PO-LATE'})).data.error,'INVALID_ORDER_STATUS');
  const confirmed=await command(`/sales/orders/${pending.id}/actions/confirm`,{version:pending.version});
  assert.equal(confirmed.res.status,200,JSON.stringify(confirmed.data));pending=await order(pending.id);
  assert.deepEqual([pending.status,pending.customer_po,Boolean(pending.lines[0].work_order?.number)],['confirmed',null,true]);
  // Sonradan PO: zorunlu, müşteri başına tekil (büyük/küçük harf), eski sürüm 409; bir kez girilir.
  assert.equal((await command(`/sales/orders/${pending.id}/actions/set-po`,{version:pending.version,customer_po:' '})).data.error,'INVALID_CUSTOMER_PO');
  const taken=(await rows(`SELECT customer_po FROM sales.orders WHERE customer_po IS NOT NULL AND status<>'cancelled' LIMIT 1`))[0].customer_po;
  assert.equal((await command(`/sales/orders/${pending.id}/actions/set-po`,{version:pending.version,customer_po:taken.toLowerCase()})).data.error,'DUPLICATE_CUSTOMER_PO');
  assert.equal((await command(`/sales/orders/${pending.id}/actions/set-po`,{version:pending.version+1,customer_po:'PO-LATE'})).data.error,'VERSION_CONFLICT');
  const noRights=await userWith('po-reader',['sales.orders.read']);
  assert.equal((await command(`/sales/orders/${pending.id}/actions/set-po`,{version:pending.version,customer_po:'PO-LATE'},{as:noRights})).res.status,403);
  const key=randomUUID(), body={version:pending.version,customer_po:'PO-LATE'};
  const set=await command(`/sales/orders/${pending.id}/actions/set-po`,body,{key});
  assert.equal(set.res.status,200,JSON.stringify(set.data));
  assert.deepEqual(await command(`/sales/orders/${pending.id}/actions/set-po`,body,{key}).then(r=>r.data),set.data);
  pending=await order(pending.id);assert.equal(pending.customer_po,'PO-LATE');
  assert.equal((await command(`/sales/orders/${pending.id}/actions/set-po`,{version:pending.version,customer_po:'PO-OTHER'})).data.error,'CUSTOMER_PO_ALREADY_SET');
  const audit=await rows(`SELECT after FROM core.audit_logs WHERE action='sales.order.customer-po-set' AND entity_id=:id`,{id:pending.id});
  assert.deepEqual(audit.map(a=>a.after.customer_po),['PO-LATE']);
 });
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / sipariş, parça kartı ve iş emri entegrasyon testi (Adım 09). Gerçek PostgreSQL (Neon test branch) ve HTTP.
 * Kapsam: dış proses türleri; kabul edilmiş tekliften dönüşüm, PO tekilliği; taslak kalemlerinin yalnız tekliften gelmesi;
 * onayda parça kartı (K-032), IE-YYYY-NNNN ve -NNN iş emirleri, tekrar istek ve eşzamanlı onay; termin değişikliği ve ilk termin;
 * gruplu iş emri listesi, acil sıralama, fiyatsız üretim görünümü ve yetki; kalem/sipariş iptali; teklif kopyalama; pasif
 * müşteri ve onayın ortasında hata olunca tam rollback. Veriler uydurmadır.
 */
