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
import { buildQualityRouter } from '../../src/modules/quality/index.js';
import { buildPurchasingRouter } from '../../src/modules/purchasing/index.js';
import { buildExternalRouter } from '../../src/modules/external/index.js';
import { buildStockRouter } from '../../src/modules/stock/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Bitmiş ürün deposu ve fazla üretim (K-132): onaylı fazla üretim, sevk sınırı, depo girişi / geri alma, çekme isteği, kalite kararı, malzeme izi.
test('Finished goods store and overproduction: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Finished-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'finished-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='finished-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter(deps),stockRouter:buildStockRouter({...deps,secret})}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('finished-admin@example.test',adminPassword);
 const command=(path,body,{as=cookie,key=randomUUID()}={})=>request(path,{method:'POST',body,cookie:as,key});
 const get=(path,as=cookie)=>request(path,{cookie:as});
 const ok=(result,status=200)=>{assert.equal(result.res.status,status,JSON.stringify(result.data));return result.data;};
 const fails=(result,error,status)=>{assert.equal(result.data.error,error,JSON.stringify(result.data));if(status) assert.equal(result.res.status,status);};
 async function userWith(code,permissions) {
  const role=(await command('/users/roles',{code,name:code})).data.item;
  ok(await command(`/users/roles/${role.id}/actions/assign-permissions`,{version:role.version,permission_codes:permissions}));
  const temporary='Gecici-parola-2026!',personal='Kisisel-parola-2026!',email=code+'@example.test';
  const user=ok(await command('/users/users',{email,full_name:code,role_codes:[code],temporary_password:temporary}),201).item;
  const first=await login(email,temporary);
  ok(await request('/auth/password/change',{method:'POST',body:{current_password:temporary,new_password:personal},cookie:first}));
  return {id:user.id,cookie:await login(email,personal)};
 }
 let customer, deburring, shipping, item, shelf, me, operator, quality, A, B, C;
 const PIN={op:'482619',qc:'593718'}, who=(x,extra={})=>({staff_id:x.id,pin:PIN[x.key],...extra});
 const shop=(path,body)=>command('/production/shop-floor'+path,body);
 const operation=async id=>ok(await get('/production/shop-floor/operations/'+id)).item;
 const FG='/stock/finished-goods';
 // Tesviye + sevkiyat adımlı, üretime açılmış iş emri.
 async function workOrder(partNo,quantity,{revision='A',release=true}={}) {
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:partNo,description:'Burç',drawing_revision:revision,quantity,unit_price:'5'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-'+created.id}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-'+created.id,order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,freight_by:null,payment_terms:null,notes:null,
   lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity,due_date:null,lot_no:'KF-'+created.id,material_grade:'AL 7075',material_size:null,processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order, planOf=async()=>(await get(`/production/work-orders/${wo.id}/plan`)).data.item, plan=await planOf();
  const base={execution:'in_house',machine_group_id:null,machine_id:null,process_type_id:null,description:null,document_no:null,planned_quantity:null,notes:null,sheet:null,first_piece_waived:false,first_articles_join:false,characteristics:[]};
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:[{...base,operation_type_id:deburring.id},{...base,operation_type_id:shipping.id}]}));
  if(release) ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:(await planOf()).version,material_ready:true}));
  return {...wo,order_id:order.id,step:(await planOf()).operations[0].id,shipStep:(await planOf()).operations[1].id};
 }
 const record=(wo,good,extra={})=>shop(`/operations/${wo.step}/actions/record`,who(operator,{good_quantity:good,...extra}));
 const start=wo=>shop(`/operations/${wo.step}/actions/start`,who(operator));
 async function finish(wo) {
  for(const e of (await operation(wo.step)).entries.filter(x=>x.check_status==='pending')) ok(await shop(`/entries/${e.id}/actions/check`,who(quality)));
  return ok(await shop(`/operations/${wo.step}/actions/complete`,who(operator)));
 }
 const shippable=async wo=>(ok(await get('/sales/shipments/ready')).items.find(x=>x.id===wo.id)?.available_quantity)??'0';
 const surplus=async wo=>(ok(await get(FG+'/surplus')).items.find(x=>x.work_order.id===wo.id)?.surplus)??'0';
 const store=(wo,quantity,options)=>command(FG,{work_order_id:wo.id,quantity,location_id:shelf.id,stored_on:'2026-12-20',notes:null},options);
 const ask=(lot,wo,quantity,options)=>command(FG+'/requests',{lot_id:lot.id,work_order_id:wo.id,quantity,notes:null},options);
 const decide=(id,body,options)=>command(`${FG}/requests/${id}/actions/decide`,{version:0,...body},options);
 const lotOf=async id=>ok(await get(FG+'?status=all&limit=100')).items.find(x=>x.id===id);
 async function prepare(wo,quantity) {
  const s=ok(await command('/sales/shipments',{work_order_id:wo.id,quantity}),201).item;
  return ok(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version})).item;
 }
 const ship=s=>command(`/sales/shipments/${s.id}/actions/ship`,{version:s.version,shipped_on:'2026-12-21',waybill_no:'IRS-1',carrier:null});
 const status=async wo=>(await rows(`SELECT status,completed_quantity::text AS q FROM production.work_orders WHERE id=:id`,{id:wo.id}))[0];
 let lot;

 await t.test('Migration and setup',async()=>{
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['stock.finished_lots','stock.finished_requests']) assert.ok(foundation.tables.includes(table));
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  me=(await get('/auth/me')).data.user;
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id, types=(await get('/settings/operation-types')).data.items;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title('Tesviye operatörü'),user_id:null}),201).item,key:'op'};
  quality={...ok(await command('/users/staff',{full_name:'Kalite Örnek',employee_no:'K-01',job_title_id:title('Kalite mühendisi'),user_id:me.id}),201).item,key:'qc'};
  for(const x of [operator,quality]) {ok(await command(`/users/staff/${x.id}/actions/set-pin`,{pin:'739142'}));ok(await shop('/pin',{staff_id:x.id,pin:'739142',new_pin:PIN[x.key]}));}
  deburring=types.find(x=>x.code==='deburring');shipping=types.find(x=>x.code==='shipping');
  shelf=ok(await command('/stock/locations',{code:'BU-01',name:'Bitmiş ürün rafı',capacity:'100'}),201).item;
  item=ok(await command('/stock/items',{code:'hm-al-1',name:'Al 7075 çubuk',kind:'raw_material'}),201).item;
  A=await workOrder('PRT-1','10');B=await workOrder('PRT-1','10');C=await workOrder('PRT-2','10');
 });

 await t.test('Overproduction: only with explicit confirmation; customer never gets more than ordered; surplus is listed',async()=>{
  ok(await start(A));
  fails(await record(A,'13'),'EXTRA_NOT_CONFIRMED',409);
  assert.equal((await operation(A.step)).extra_allowed,true);
  ok(await record(A,'13',{extra_confirmed:true}));
  const op=await operation(A.step);
  assert.deepEqual([op.good,op.available,op.remaining,op.extra_quantity],['13','13','0','3']);
  assert.equal(await surplus(A),'3');assert.equal(await shippable(A),'10');
  fails(await command('/sales/shipments',{work_order_id:A.id,quantity:'11'}),'SHIPMENT_QUANTITY_EXCEEDS',409);
  await finish(A);
  assert.deepEqual(ok(await get(FG+'/surplus')).items.map(x=>[x.work_order.id,x.surplus]),[[A.id,'3']]);
 });

 await t.test('Store: permission, limit, concurrency, replay, shelf and ledger; used entry cannot be cancelled; undo',async()=>{
  const reader=(await userWith('fg_reader',['stock.items.read'])).cookie, key=randomUUID();
  fails(await store(A,'1',{as:reader}),'FORBIDDEN',403);ok(await get(FG,reader));
  fails(await store(A,'4'),'QUANTITY_EXCEEDS_SURPLUS',409);
  fails(await command(FG,{work_order_id:A.id,quantity:'1',location_id:shelf.id,stored_on:'2099-01-01',notes:null}),'INVALID_DATE',422);
  const both=await Promise.all([store(A,'2'),store(A,'2')]);
  assert.deepEqual(both.map(r=>r.res.status).sort(),[201,409]);
  const first=both.find(r=>r.res.status===201).data.item;
  assert.match(first.number,/^BMU-\d{4}-0001$/);
  const undone=ok(await command(`${FG}/${first.id}/actions/cancel`,{version:0,reason:'Yanlış raf'}));
  assert.equal(undone.item.status,'cancelled');assert.equal(await surplus(A),'3');
  lot=ok(await store(A,'3',{key}),201).item;
  assert.equal(ok(await store(A,'3',{key}),201).item.id,lot.id);
  assert.equal(await surplus(A),'0');assert.equal(await shippable(A),'10');
  const [shelfRow]=ok(await get('/stock/locations')).items;assert.deepEqual([shelfRow.used,shelfRow.lot_count],['3',1]);
  assert.deepEqual(ok(await get('/stock/locations/'+shelf.id)).finished_goods.map(x=>[x.number,x.remaining]),[[lot.number,'3']]);
  assert.deepEqual(ok(await get('/stock/ledger?limit=100')).items.filter(x=>x.kind.startsWith('finished')).map(x=>x.kind).sort(),['finished_cancelled','finished_stored','finished_stored']);
 });

 await t.test('Source order completes when the ordered quantity is shipped',async()=>{
  assert.equal((await status(A)).status,'released');
  ok(await ship(await prepare(A,'10')));
  assert.equal((await status(A)).status,'completed');
 });

 await t.test('Request: same part revision, need and stock limits; quality approval moves the pieces and reduces production',async()=>{
  const otherRevision=await workOrder('PRT-1','5',{revision:'B'}), planned=await workOrder('PRT-1','5',{release:false});
  fails(await ask(lot,C,'1'),'FINISHED_PART_MISMATCH',409);
  fails(await ask(lot,otherRevision,'1'),'FINISHED_PART_MISMATCH',409);
  fails(await ask(lot,planned,'1'),'WORK_ORDER_NOT_RELEASED',409);
  fails(await ask(lot,B,'4'),'QUANTITY_EXCEEDS_STOCK',409);
  assert.equal(ok(await get(FG+'?for_work_order='+B.id)).needed_quantity,'10');
  const planner=(await userWith('fg_planner',['stock.requests.create'])).cookie;
  const withdrawn=ok(await ask(lot,B,'2',{as:planner}),201);
  fails(await ask(lot,B,'2'),'QUANTITY_EXCEEDS_STOCK',409);
  fails(await decide(withdrawn.id,{decision:'approved'},{as:planner}),'FORBIDDEN',403);
  const order=(await get('/sales/orders/'+B.order_id)).data.item;
  fails(await command(`/sales/orders/${B.order_id}/actions/cancel`,{version:order.version,reason:'x'}),'FINISHED_GOODS_LINKED',409);
  fails(await command(`${FG}/${lot.id}/actions/cancel`,{version:(await lotOf(lot.id)).version,reason:'x'}),'FINISHED_LOT_USED',409);
  ok(await command(`${FG}/requests/${withdrawn.id}/actions/cancel`,{version:0},{as:planner}));
  fails(await decide(withdrawn.id,{version:1,decision:'approved'}),'FINISHED_REQUEST_DECIDED',409);
  const asked=ok(await ask(lot,B,'2'),201);
  assert.equal(ok(await get(FG+'/requests')).items.length,1);
  ok(await start(B));
  // İki kalite kullanıcısı aynı anda karar verirse biri geçer.
  const both=await Promise.all([decide(asked.id,{decision:'approved'}),decide(asked.id,{decision:'approved'})]);
  assert.deepEqual(both.map(r=>r.res.status).sort(),[200,409]);
  const op=await operation(B.step);
  assert.deepEqual([op.available,op.remaining],['8','8']);assert.equal(await shippable(B),'2');
  assert.deepEqual([(await lotOf(lot.id)).remaining,(await lotOf(lot.id)).issued_quantity],['1','2']);
  fails(await record(B,'9'),'EXTRA_NOT_CONFIRMED',409);
  // 7 sağlam + 1 hatalı: bozulan parçanın yerine 1 adet daha çekilebilir.
  ok(await shop(`/operations/${B.step}/actions/record`,who(operator,{good_quantity:'7',nonconforming_quantity:'1',nonconformance_description:'Çizik'})));
  assert.equal(await shippable(B),'9');
  assert.equal(ok(await get(FG+'?for_work_order='+B.id)).needed_quantity,'1');
 });

 await t.test('Rejection: defective pieces leave the shelf with a report on the source order; the rest stays',async()=>{
  const asked=ok(await ask(lot,B,'1'),201);
  fails(await decide(asked.id,{decision:'rejected'}),'REASON_REQUIRED',400);
  fails(await decide(asked.id,{decision:'rejected',note:'Pas',defective_quantity:'2'}),'INVALID_REJECTED_QUANTITY',422);
  const result=ok(await decide(asked.id,{decision:'rejected',note:'Pas',defective_quantity:'1'}));
  assert.match(result.nonconformance,/^UYG-/);
  const row=await lotOf(lot.id);assert.deepEqual([row.status,row.rejected_quantity,row.remaining],['finished','1','0']);
  const [report]=await rows(`SELECT work_order_id::text AS wo,source,quantity::text AS q FROM quality.nonconformances WHERE number=:n`,{n:result.nonconformance});
  assert.deepEqual([report.wo,report.source,Number(report.q)],[A.id,'quality_hold',1]);
  assert.equal(await surplus(A),'0');
  assert.equal(ok(await get('/stock/locations')).items[0].used,'0');
 });

 await t.test('Suspect material is traced through the finished goods store',async()=>{
  // A iş emrine verilen lot şüpheli olunca, A dan parça çekmiş B nin sevkiyatı da durur.
  const raw=ok(await command('/stock/lots',{item_id:item.id,lot_no:'L-1',received_on:'2026-12-01',quantity:'20'}),201).item;
  const released=ok(await command(`/stock/lots/${raw.id}/actions/decide-quality`,{version:raw.version,result:'released',certificate_no:'C-1',note:null})).item;
  const D=await workOrder('PRT-3','4'), E=await workOrder('PRT-3','2');
  const reservation=ok(await command('/stock/reservations',{work_order_id:D.id,lot_id:released.id,quantity:'5'}),201).item;
  ok(await command(`/stock/reservations/${reservation.id}/actions/issue`,{version:reservation.version,quantity:'5',issued_on:'2026-12-20',received_by_staff_id:quality.id,pin:PIN.qc}),201);
  ok(await start(D));ok(await record(D,'6',{extra_confirmed:true}));
  const stored=ok(await store(D,'2'),201).item, asked=ok(await ask(stored,E,'2'),201);
  assert.deepEqual(ok(await get(FG+'/requests')).items[0].materials.map(m=>[m.lot_no,m.certificate_no]),[['L-1','C-1']]);
  // Siparişin tamamı depodan karşılandı: başlamamış üretim adımı kendiliğinden kapanır, sevkiyat kalır.
  ok(await decide(asked.id,{decision:'approved'}));
  const [deburr]=await rows(`SELECT status,short_close_reason AS r FROM production.work_order_operations WHERE id=:id`,{id:E.step});
  assert.deepEqual([deburr.status,deburr.r],['completed','Bitmiş ürün deposundan karşılandı']);
  assert.equal(await shippable(E),'2');
  const approved=await prepare(E,'2');
  assert.deepEqual(ok(await get('/sales/shipments/'+approved.id)).item.finished_sources.map(x=>[x.number,x.work_order_number,Number(x.quantity)]),[[stored.number,D.number,2]]);
  const suspect=ok(await command('/quality/suspect-material',{target_type:'stock_lot',target_id:released.id,description:'Sertifika tutmuyor'}),201);
  assert.deepEqual(ok(await get('/quality/suspect-material/'+suspect.id)).item.work_orders.map(w=>[w.id,Number(w.used_quantity)]),[[D.id,5],[E.id,2]]);
  fails(await ship(approved),'SUSPECT_MATERIAL',409);
  ok(await command(`/quality/suspect-material/${suspect.id}/actions/decide`,{version:0,decision:'genuine',note:'Doğrulandı'}));
  ok(await ship(approved));
  assert.deepEqual([(await status(E)).status,Number((await status(E)).q)],['completed',2]);
 });

 await t.test('Entry of stored pieces cannot be cancelled by the office',async()=>{
  const F=await workOrder('PRT-4','5');
  ok(await start(F));ok(await record(F,'6',{extra_confirmed:true}));
  ok(await store(F,'1'),201);
  const entry=(await operation(F.step)).entries[0];
  fails(await command(`/production/operation-entries/${entry.id}/actions/cancel`,{reason:'Yanlış'}),'ENTRY_QUANTITY_USED',409);
 });
});
