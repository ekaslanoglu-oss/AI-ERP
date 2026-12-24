// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Sequelize } from 'sequelize';
import settings from '../../config/values.cjs';
import { initModels } from '../../src/models/index.js';
import { createApp } from '../../src/app.js';
import { buildAuthRouter,bootstrapAdmin,buildAuthenticator,requestGuard,requirePermission } from '../../src/modules/auth/index.js';
import { buildAuditRouter } from '../../src/modules/audit/index.js';
import { buildUsersRouter } from '../../src/modules/users/index.js';
import { buildSettingsRouter } from '../../src/modules/settings/index.js';
import { buildAccountingRouter } from '../../src/modules/accounting/index.js';
import { buildSalesRouter } from '../../src/modules/sales/index.js';
import { buildProductionRouter } from '../../src/modules/production/index.js';
import { buildStockRouter } from '../../src/modules/stock/index.js';
import { buildQualityRouter,buildNonconformanceOperations } from '../../src/modules/quality/index.js';
import { url,resetTestDatabase } from './test-db.js';
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Hurda (K-125): UYG hurda kararı / yeniden işlem reddi kendiliğinden kayıt açar; stok partisinden hurda stoktan düşer; hurda alanı → imha; maliyet; satış; rapor.
test('Scrap: records from nonconformance and stock, quarantine and destruction, cost, sales, report: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Scrap-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'scrap-admin@example.test',fullName:'Kalite Müdürü',password:adminPassword});
 const origin='http://localhost:5173',secret='scrap-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),stockRouter:buildStockRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('scrap-admin@example.test',adminPassword);
 const command=(path,body,{as=cookie,key=randomUUID()}={})=>request(path,{method:'POST',body,cookie:as,key});
 const get=(path,as=cookie)=>request(path,{cookie:as});
 const ok=(result,status=200)=>{assert.equal(result.res.status,status,JSON.stringify(result.data));return result.data;};
 const fails=(result,error,status)=>{assert.equal(result.data.error,error,JSON.stringify(result.data));if(status) assert.equal(result.res.status,status);};
 async function userWith(code,permissions) {
  const role=(await command('/users/roles',{code,name:code})).data.item;
  ok(await command(`/users/roles/${role.id}/actions/assign-permissions`,{version:role.version,permission_codes:permissions}));
  const temporary='Gecici-parola-2026!',personal='Kisisel-parola-2026!',email=code+'@example.test';
  ok(await command('/users/users',{email,full_name:code,role_codes:[code],temporary_password:temporary}),201);
  const first=await login(email,temporary);
  ok(await request('/auth/password/change',{method:'POST',body:{current_password:temporary,new_password:personal},cookie:first}));
  return login(email,personal);
 }
 const scrapOf=async id=>ok(await get('/quality/scrap/'+id)).item;
 const act=(id,name,body,options)=>command(`/quality/scrap/${id}/actions/${name}`,body,options);
 const istanbul=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
 const thisMonth=istanbul(0).slice(0,7);
 let me,wo,op,staff,inactive,reader,manager,seller,operations,reason;

 await t.test('Migration: tables, permissions, foundation, stock movement kind',async()=>{
  me=(await get('/auth/me')).data.user;
  for(const code of ['read','manage','sales']) assert.ok(me.permissions.includes('quality.scrap.'+code),code);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  for(const table of ['quality.scrap_records','quality.scrap_sales']) {assert.equal((await rows(`SELECT to_regclass(:table)::text AS t`,{table}))[0].t,table);assert.ok(foundation.tables.includes(table));}
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  await assert.rejects(rows(`INSERT INTO quality.scrap_records(number,source,quantity) VALUES('HRD-2026-9999','stock','1') RETURNING id`),/scrap_records_source/);
 });

 await t.test('Setup: work order, staff, reason, users',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'HRD',party:{legal_name:'Hurda Havacılık A.Ş.',tax_id:'4444444444',addresses:[{kind:'billing',address:'Örnek Cad. 4',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item;
  const quoteDetail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:quoteDetail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,
   lines:[{part_no:'HRD-100',description:'Braket',drawing_revision:'A',quantity:'10',unit_price:'10'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const quote=(await get('/sales/quotes/'+created.id)).data.item;
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-HRD-1',quote_line_ids:[quote.lines[0].id]}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-HRD-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'K-9',
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const template=(await get(`/production/work-orders/${wo.id}/plan-template?source=method&method=in_house`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:plan.first_article_required,measurement_ratio:plan.measurement_ratio,
   cam_revision:plan.cam_revision,cam_archive:plan.cam_archive,design_archive:plan.design_archive,planned_start_date:plan.planned_start_date,target_date:plan.target_date,
   project_manager_id:plan.project_manager_id,production_manager_id:plan.production_manager_id,quality_manager_id:plan.quality_manager_id,planning_engineer_id:plan.planning_engineer_id,
   operations:template.operations}));
  [op]=await rows(`SELECT id::text AS id FROM production.work_order_operations WHERE work_order_id=CAST(:id AS bigint) ORDER BY step_no LIMIT 1`,{id:wo.id});
  const [title]=await rows(`SELECT id::text AS id FROM system.job_titles WHERE department='quality' ORDER BY id LIMIT 1`);
  [staff]=await rows(`INSERT INTO system.staff(full_name,job_title_id) VALUES('Kalite Teknisyeni',CAST(:title AS bigint)) RETURNING id::text AS id`,{title:title.id});
  [inactive]=await rows(`INSERT INTO system.staff(full_name,job_title_id,active) VALUES('Ayrılan Kişi',CAST(:title AS bigint),false) RETURNING id::text AS id`,{title:title.id});
  [reason]=await rows(`INSERT INTO system.scrap_reasons(code,name) VALUES('OLCU','Ölçü dışı') RETURNING id::text AS id`);
  operations=buildNonconformanceOperations(db);
  reader=await userWith('scrap_reader',['quality.scrap.read']);
  manager=await userWith('scrap_manager',['quality.scrap.read','quality.scrap.manage']);
  seller=await userWith('scrap_seller',['quality.scrap.read','quality.scrap.sales']);
  const options=ok(await get('/quality/scrap/options',reader));
  assert.deepEqual([options.reasons.map(r=>r.code),options.staff.some(s=>s.id===inactive.id)],[['OLCU'],false]);
 });

 const meta=()=>({actorId:me.id,requestId:randomUUID()});
 const openNc=(quantity,description)=>db.transaction(tx=>operations.open(tx,{workOrderId:wo.id,operationId:op.id,source:'incoming',quantity,description,staffId:staff.id},meta()));
 let fromNc,fromRework;
 await t.test('Nonconformance: scrap decision opens a record for the whole quantity; rework rejection opens one for the rest; other decisions none',async()=>{
  const a=await openNc('2','Ø25 delik tolerans dışı');
  await db.transaction(tx=>operations.decide(tx,a.id,{disposition:'scrap',note:'Kurtarılamaz',deviationNo:null,staffId:staff.id,reasonId:reason.id},meta()));
  const b=await openNc('3','Yüzeyde çizik');
  await db.transaction(tx=>operations.decide(tx,b.id,{disposition:'rework',note:'Polisaj',deviationNo:null,staffId:staff.id},meta()));
  assert.equal((await rows(`SELECT count(*)::int AS n FROM quality.scrap_records`))[0].n,1);
  await db.transaction(tx=>operations.closeRework(tx,b.id,{accepted:'1',note:'1 adet düzeldi',staffId:staff.id},meta()));
  const c=await openNc('1','Çapak');
  await db.transaction(tx=>operations.decide(tx,c.id,{disposition:'use_as_is',note:'Sapma',deviationNo:'SAP-1',staffId:staff.id},meta()));
  const d=await openNc('1','Çapak');
  await db.transaction(tx=>operations.decide(tx,d.id,{disposition:'rework',note:'Çapak alma',deviationNo:null,staffId:staff.id},meta()));
  await db.transaction(tx=>operations.closeRework(tx,d.id,{accepted:'1',note:'Düzeldi',staffId:staff.id},meta()));
  const list=ok(await get('/quality/scrap',reader));
  assert.deepEqual(list.items.map(x=>[x.source,x.quantity,x.nonconformance.number,x.status]),[['nonconformance','2',b.number,'segregated'],['nonconformance','2',a.number,'segregated']]);
  [fromRework,fromNc]=list.items;
  fromNc=await scrapOf(fromNc.id);
  assert.match(fromNc.number,/^HRD-\d{4}-0001$/);
  // Malzeme çıkışı olmadığından maliyet bilinmiyor.
  assert.deepEqual([fromNc.reason.code,fromNc.nonconformance.part_no,fromNc.nonconformance.work_order.number,fromNc.cost,fromNc.created_by],['OLCU','HRD-100',wo.number,null,'Kalite Müdürü']);
  // Rapora ikinci kayıt açılmaz.
  await assert.rejects(rows(`INSERT INTO quality.scrap_records(number,source,nonconformance_id,quantity) VALUES('HRD-2026-9998','nonconformance',CAST(:id AS bigint),'1') RETURNING id`,
   {id:fromNc.nonconformance.id}),error=>error.parent?.constraint==='scrap_records_nonconformance_unique');
 });

 let bar,lot,fromStock;
 await t.test('Stock: validation, insufficient stock, idempotent replay, short response, scrap movement lowers the balance, ledger',async()=>{
  bar=ok(await command('/stock/items',{code:'HM-AL-30',name:'Al 7075 çubuk',kind:'raw_material',material_grade:'AL 7075-T6',dimensions:'Ø30 x 3000 mm'}),201).item;
  lot=ok(await command('/stock/lots',{item_id:bar.id,lot_no:'L-1',heat_no:null,certificate_no:null,supplier_id:null,waybill_no:null,received_on:istanbul(-3),quantity:'10',location_id:null,notes:null}),201).item;
  assert.deepEqual(ok(await get('/quality/scrap/lots?q=L-1',manager)).items.map(x=>[x.gkk_number,x.balance]),[[lot.gkk_number,'10']]);
  assert.equal((await get('/quality/scrap/lots',reader)).res.status,403);
  const body={lot_id:lot.id,quantity:'3',reason_id:reason.id,description:'Forklift çarptı, çubuklar eğildi'};
  fails(await command('/quality/scrap',{...body,quantity:'0'}),'INVALID_QUANTITY',400);
  fails(await command('/quality/scrap',{...body,description:' '}),'INVALID_SCRAP_DESCRIPTION',400);
  fails(await command('/quality/scrap',{...body,quantity:'11'}),'INSUFFICIENT_STOCK',409);
  fails(await command('/quality/scrap',{...body,lot_id:'999999'}),'INVALID_LOT',422);
  assert.equal((await command('/quality/scrap',body,{as:reader})).res.status,403);
  const key=randomUUID(), created=ok(await command('/quality/scrap',body,{key,as:manager}),201);
  assert.deepEqual(ok(await command('/quality/scrap',body,{key,as:manager}),201),created);
  assert.deepEqual(Object.keys(created.item).sort(),['id','number','status','version']);
  fromStock=await scrapOf(created.item.id);
  assert.deepEqual([fromStock.source,fromStock.quantity,fromStock.lot.gkk_number,fromStock.lot.item_code,fromStock.cost,fromStock.description],
   ['stock','3',lot.gkk_number,'HM-AL-30',null,'Forklift çarptı, çubuklar eğildi']);
  const after=ok(await get('/stock/lots/'+lot.id)).item;
  assert.equal(after.balance,'7');
  assert.deepEqual(after.movements.filter(m=>m.kind==='scrap').map(m=>[m.quantity,m.reason]),[['-3',`Hurda ${fromStock.number}: Forklift çarptı, çubuklar eğildi`]]);
  assert.ok(ok(await get('/stock/ledger?kind=scrap')).items.length===1);
  // Eşzamanlı iki hurda bakiyeyi aşamaz.
  const [x,y]=await Promise.all([command('/quality/scrap',{...body,quantity:'5'}),command('/quality/scrap',{...body,quantity:'5'})]);
  assert.deepEqual([x.res.status,y.res.status].sort(),[201,409]);
  assert.equal(ok(await get('/stock/lots/'+lot.id)).item.balance,'2');
  assert.deepEqual(ok(await get('/quality/scrap?source=stock&q=HM-AL')).items.length,2);
 });

 await t.test('Flow: quarantine then destruction; order, staff, dates, method note; version lock; cost entry',async()=>{
  const destroy={destroyed_on:istanbul(0),method:'cut',note:null,staff_id:staff.id};
  fails(await act(fromNc.id,'destroy',{version:fromNc.version,...destroy}),'SCRAP_NOT_QUARANTINED',409);
  fails(await act(fromNc.id,'quarantine',{version:fromNc.version,location:'Hurda kafesi',staff_id:inactive.id}),'STAFF_NOT_ACTIVE',422);
  fails(await act(fromNc.id,'quarantine',{version:fromNc.version+1,location:'Hurda kafesi',staff_id:staff.id}),'VERSION_CONFLICT',409);
  assert.equal((await act(fromNc.id,'quarantine',{version:fromNc.version,location:'Hurda kafesi',staff_id:staff.id},{as:reader})).res.status,403);
  ok(await act(fromNc.id,'quarantine',{version:fromNc.version,location:'Hurda kafesi',staff_id:staff.id},{as:manager}));
  fromNc=await scrapOf(fromNc.id);
  assert.deepEqual([fromNc.status,fromNc.quarantine.location,fromNc.quarantine.staff,fromNc.quarantine.by],['quarantined','Hurda kafesi','Kalite Teknisyeni','scrap_manager']);
  fails(await act(fromNc.id,'quarantine',{version:fromNc.version,location:'x',staff_id:staff.id}),'SCRAP_NOT_SEGREGATED',409);
  fails(await act(fromNc.id,'destroy',{version:fromNc.version,...destroy,method:'other'}),'DESTRUCTION_NOTE_REQUIRED',400);
  fails(await act(fromNc.id,'destroy',{version:fromNc.version,...destroy,destroyed_on:istanbul(1)}),'DESTROYED_IN_FUTURE',422);
  fails(await act(fromNc.id,'destroy',{version:fromNc.version,...destroy,destroyed_on:istanbul(-30)}),'DESTROYED_BEFORE_SCRAP',422);
  ok(await act(fromNc.id,'destroy',{version:fromNc.version,...destroy,method:'painted'}));
  fromNc=await scrapOf(fromNc.id);
  assert.deepEqual([fromNc.status,fromNc.destruction.on,fromNc.destruction.method,fromNc.destruction.staff],['destroyed',istanbul(0),'painted','Kalite Teknisyeni']);
  fails(await act(fromNc.id,'destroy',{version:fromNc.version,...destroy}),'SCRAP_NOT_QUARANTINED',409);
  // Açık kayıtlar listede; imha edilen "Tümü" / "İmha edildi" süzgecinde.
  assert.equal(ok(await get('/quality/scrap')).items.some(x=>x.id===fromNc.id),false);
  assert.equal(ok(await get('/quality/scrap?status=destroyed')).items[0].id,fromNc.id);
  // Maliyet elle (imhadan sonra da).
  fails(await act(fromNc.id,'set-cost',{version:fromNc.version,unit_cost:'12.5',currency:'GBP'}),'INVALID_CURRENCY',400);
  ok(await act(fromNc.id,'set-cost',{version:fromNc.version,unit_cost:'12.5',currency:'TRY'}));
  fromNc=await scrapOf(fromNc.id);
  assert.deepEqual(fromNc.cost,{unit_cost:'12.5',currency:'TRY',source:'manual',total:'25.00'});
  fromStock=await scrapOf(fromStock.id);
  ok(await act(fromStock.id,'set-cost',{version:fromStock.version,unit_cost:'40',currency:'USD'}));
 });

 let sale;
 await t.test('Sales: validation, permission, list, cancel with reason',async()=>{
  const body={sold_on:istanbul(0),buyer:'Ankara Hurdacılık',material:'aluminum',form:'chips',weight_kg:'125.5',amount:'3765',currency:'TRY',document_no:'IRS-55',note:null};
  fails(await command('/quality/scrap/sales',{...body,currency:null}),'AMOUNT_CURRENCY_TOGETHER',400);
  fails(await command('/quality/scrap/sales',{...body,weight_kg:'0'}),'INVALID_WEIGHT',400);
  fails(await command('/quality/scrap/sales',{...body,sold_on:istanbul(1)}),'SOLD_IN_FUTURE',422);
  assert.equal((await command('/quality/scrap/sales',body,{as:manager})).res.status,403);
  sale=ok(await command('/quality/scrap/sales',body,{as:seller}),201).item;
  assert.match(sale.number,/^HST-\d{4}-0001$/);
  ok(await command('/quality/scrap/sales',{...body,material:'steel',form:'pieces',weight_kg:'40',amount:null,currency:null,document_no:null}),201);
  const wrong=ok(await command('/quality/scrap/sales',{...body,weight_kg:'999'}),201).item;
  fails(await command(`/quality/scrap/sales/${wrong.id}/actions/cancel`,{version:0,reason:' '}),'INVALID_CANCEL_REASON',400);
  ok(await command(`/quality/scrap/sales/${wrong.id}/actions/cancel`,{version:0,reason:'Yanlış kilo girildi'},{as:seller}));
  fails(await command(`/quality/scrap/sales/${wrong.id}/actions/cancel`,{version:1,reason:'x'}),'SALE_CANCELLED',409);
  const list=ok(await get('/quality/scrap/sales',reader));
  assert.deepEqual(list.items.map(x=>[x.buyer,x.material,x.weight_kg,x.amount]),[['Ankara Hurdacılık','steel','40',null],['Ankara Hurdacılık','aluminum','125.5',{value:'3765.00',currency:'TRY'}]]);
  assert.equal(ok(await get('/quality/scrap/sales?status=cancelled')).items[0].cancelled.reason,'Yanlış kilo girildi');
 });

 await t.test('Report: months, source, reason, machine, part; cost by currency; sales; range validation; audit trail',async()=>{
  fails(await get('/quality/scrap/report?from=2026-13'),'INVALID_MONTH',400);
  fails(await get('/quality/scrap/report?from=2020-01&to=2026-12'),'REPORT_RANGE_TOO_LONG',400);
  const r=ok(await get('/quality/scrap/report',reader)).report;
  assert.equal(r.by_month.length,12);assert.equal(r.to,thisMonth);
  const month=r.by_month.find(m=>m.month===thisMonth);
  // UYG 2 + 2 adet, stok 3 + 5 adet; maliyet: 2 × 12,5 TRY, 3 × 40 USD; maliyeti bilinmeyen 2 kayıt.
  assert.deepEqual(month,{month:thisMonth,count:4,quantity:'12',unknown_cost:2,costs:{TRY:'25.00',USD:'120.00'}});
  assert.deepEqual(r.total,{count:4,quantity:'12',unknown_cost:2,costs:{TRY:'25.00',USD:'120.00'}});
  assert.deepEqual(r.by_source.map(x=>[x.source,x.count,x.quantity]),[['nonconformance',2,'4'],['stock',2,'8']]);
  assert.deepEqual(r.by_reason.map(x=>[x.reason?.name??null,x.quantity]),[['Ölçü dışı','10'],[null,'2']]);
  assert.deepEqual(r.by_machine.map(x=>[x.machine,x.quantity]),[[null,'4']]);
  assert.deepEqual(r.by_part.map(x=>[x.kind,x.code,x.quantity]),[['stock_item','HM-AL-30','8'],['part','HRD-100','4']]);
  assert.deepEqual(r.sales.total,{count:2,weight_kg:'165.5',amounts:{TRY:'3765.00'}});
  assert.deepEqual(r.sales.by_material.map(x=>[x.material,x.weight_kg]),[['aluminum','125.5'],['steel','40']]);
  assert.equal(r.sales.by_month.find(m=>m.month===thisMonth).count,2);
  const trail=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='quality.scrap_records' AND entity_id=:id ORDER BY id`,{id:fromNc.id})).map(x=>x.action);
  assert.deepEqual(trail,['quality.scrap.created','quality.scrap.quarantined','quality.scrap.destroyed','quality.scrap.cost-set']);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE action='stock.lot.scrapped' AND entity_id=:id`,{id:lot.id}))[0].n,2);
  assert.equal((await get('/quality/suspect-material')).res.status,501);
 });
});
