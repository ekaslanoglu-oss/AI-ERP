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
// Şüpheli malzeme (K-128): parti ve hazır parça; kilit, sevk engeli, gerçek / sahte kararı, hurda, engel kaldırma, bildirim.
test('Suspect material: lot and purchased part, hold, shipping block, decision, scrap, clearance, notifications: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Suspect-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'suspect-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='suspect-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('suspect-admin@example.test',adminPassword);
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
 const operation=async id=>(await get('/production/shop-floor/operations/'+id)).data.item;
 let customer, partOrder, shipping, seller, staff, item, shelf;
 const PIN='593718', receiver=()=>({received_by_staff_id:staff.id,pin:PIN});
 // Onaylı sipariş + "Parça siparişi" adımlı, üretime açılmış iş emri.
 async function workOrder(partNo) {
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:partNo,description:'Burç',drawing_revision:'A',quantity:'100',unit_price:'5'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-'+partNo}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-'+partNo,order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,freight_by:null,payment_terms:null,notes:null,
   lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'100',due_date:null,lot_no:'LOT-'+partNo,material_grade:'AL 7075',material_size:null,processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order, plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const base={machine_group_id:null,machine_id:null,process_type_id:null,description:null,document_no:null,planned_quantity:null,notes:null,sheet:null,first_piece_waived:false,first_articles_join:false,characteristics:[]};
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:[{...base,execution:'purchase',operation_type_id:partOrder.id},{...base,execution:'in_house',operation_type_id:shipping.id}]}));
  const ready=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:ready.version,material_ready:true}));
  return {...wo,step:(await get(`/production/work-orders/${wo.id}/plan`)).data.item.operations[0]};
 }
 // Hazır parça gelir: sipariş → gelen parça → GKK → yarı mamul depo; istenen adet üretime verilir.
 async function receiveParts(wo,issue) {
  const order=ok(await command('/purchasing/orders',{supplier_id:seller.id,currency:'TRY',lines:[{kind:'part',operation_id:wo.step.id,quantity:'100'}]}),201);
  const orderOf=async()=>(await get('/purchasing/orders/'+order.id)).data.item;
  ok(await command(`/purchasing/orders/${order.id}/actions/approve`,{version:(await orderOf()).version}));
  ok(await command(`/purchasing/orders/${order.id}/actions/send`,{version:(await orderOf()).version,ordered_on:'2026-12-01'}));
  const dispatch=ok(await command('/external/dispatches',{operation_id:wo.step.id,supplier_id:seller.id,quantity:'100',sent_on:'2026-12-02',expected_return_on:'2026-12-10',purchase_order_line_id:(await orderOf()).lines[0].id}),201).item;
  ok(await command(`/external/dispatches/${dispatch.id}/actions/receive`,{version:dispatch.version,quantity:'100',received_on:'2026-12-08',certificate_no:'MTR-'+wo.number}),201);
  const receipt=(await get('/external/receipts?status=pending')).data.items.find(x=>x.dispatch.id===dispatch.id);
  ok(await command(`/external/receipts/${receipt.id}/actions/decide-quality`,{version:receipt.version,accepted_quantity:'100',rejected_quantity:'0',note:null}));
  const wip=ok(await command(`/stock/semi-finished/receipts/${receipt.id}/actions/store`,{location_id:shelf.id,stored_on:'2026-12-08'}),201).item;
  if(issue) ok(await command(`/stock/semi-finished/${wip.id}/actions/issue`,{version:wip.version,quantity:issue,issued_on:'2026-12-09',...receiver()}));
  return wip;
 }
 async function newLot(lotNo,quantity,release=true) {
  const lot=ok(await command('/stock/lots',{item_id:item.id,lot_no:lotNo,received_on:'2026-12-01',quantity}),201).item;
  return release?ok(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:lot.version,result:'released',certificate_no:'CERT-'+lotNo,note:null})).item:lot;
 }
 async function issueLot(wo,lot,quantity) {
  const reservation=ok(await command('/stock/reservations',{work_order_id:wo.id,lot_id:lot.id,quantity}),201).item;
  ok(await command(`/stock/reservations/${reservation.id}/actions/issue`,{version:reservation.version,quantity,issued_on:'2026-12-09',...receiver()}),201);
  return (await rows(`SELECT id::text AS id FROM stock.issues WHERE lot_id=:lot AND work_order_id=:wo ORDER BY id DESC LIMIT 1`,{lot:lot.id,wo:wo.id}))[0].id;
 }
 const lotOf=async id=>(await get('/stock/lots/'+id)).data.item;
 const caseOf=async(id,as)=>ok(await get('/quality/suspect-material/'+id,as)).item;
 const open=(target_type,target_id,description='Sertifikadaki döküm no malzemeninkini tutmuyor',options)=>command('/quality/suspect-material',{target_type,target_id,description},options);
 const decide=(id,version,decision,note='Analiz sonucu',options)=>command(`/quality/suspect-material/${id}/actions/decide`,{version,decision,note},options);
 const clear=(id,version,work_order_id,note='Parçalar ayrıldı',options)=>command(`/quality/suspect-material/${id}/actions/clear-work-order`,{version,work_order_id,note},options);
 const ship=async(shipment)=>command(`/sales/shipments/${shipment.id}/actions/ship`,{version:shipment.version,shipped_on:'2026-12-10',waybill_no:null,carrier:null});
 let wo1, wo2, shared, reader;

 await t.test('Migration: tables, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user, foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  for(const code of ['read','create','decide']) assert.ok(me.permissions.includes('quality.suspect-material.'+code),code);
  for(const table of ['suspect_material_cases','suspect_material_clearances','suspect_material_notifications']) {
   assert.equal((await rows(`SELECT to_regclass('quality.${table}')::text AS t`))[0].t,'quality.'+table);
   assert.ok(foundation.tables.includes('quality.'+table));
  }
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  fails(await get('/quality/suspect-material/999'),'NOT_FOUND',404);
 });

 await t.test('Setup: supplier, customer, quality staff, two work orders with parts ready to ship, shared raw material lot',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  seller=ok(await command('/purchasing/suppliers',{party:{legal_name:'Parça Ticaret Ltd. Şti.'}}),201).item;
  seller=ok(await command(`/purchasing/suppliers/${seller.id}/actions/set-approval`,{version:seller.version,status:'approved',valid_until:null})).item;
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const titles=(await get('/users/job-titles')).data.items, me=(await get('/auth/me')).data.user;
  staff=ok(await command('/users/staff',{full_name:'Kalite Sorumlusu',employee_no:'K-91',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id,user_id:me.id}),201).item;
  ok(await command(`/users/staff/${staff.id}/actions/set-pin`,{pin:'739142'}));
  ok(await command('/production/shop-floor/pin',{staff_id:staff.id,pin:'739142',new_pin:PIN}));
  partOrder=(await get('/settings/operation-types')).data.items.find(x=>x.code==='part_order');
  shipping=(await get('/settings/operation-types')).data.items.find(x=>x.code==='shipping');
  shelf=ok(await command('/stock/locations',{code:'HP-01',name:'Hazır parça rafı',capacity:'1000'}),201).item;
  item=ok(await command('/stock/items',{code:'hm-al-sus',name:'Al 7075 levha',kind:'raw_material'}),201).item;
  wo1=await workOrder('PRT-901');wo2=await workOrder('PRT-902');
  shared=await newLot('L-S1','20');
  await issueLot(wo1,shared,'5');wo2.issue=await issueLot(wo2,shared,'3');
  wo1.wip=await receiveParts(wo1,'100');wo2.wip=await receiveParts(wo2,'60');
  reader=await userWith('suspect_reader',['quality.suspect-material.read']);
 });

 await t.test('Lot case: permissions, validation, one case per target, lot held, shipping of affected orders blocked; genuine restores',async()=>{
  fails(await open('stock_lot',shared.id,'x',{as:reader.cookie}),'FORBIDDEN',403);
  fails(await get('/quality/suspect-material/options?target_type=stock_lot',reader.cookie),'FORBIDDEN',403);
  fails(await open('stock_lot',shared.id,' '),'INVALID_SUSPICION',400);
  fails(await open('stock_lot','999999'),'TARGET_NOT_FOUND',422);
  assert.deepEqual(ok(await get('/quality/suspect-material/options?target_type=stock_lot&q=L-S1')).items.map(x=>[x.id,x.remaining]),[[shared.id,'12']]);
  // Kayıttan önce onaylanmış sevkiyat da durur.
  const s1=ok(await command('/sales/shipments',{work_order_id:wo1.id,quantity:'40'}),201).item, approved=ok(await command(`/sales/shipments/${s1.id}/actions/approve`,{version:s1.version})).item;
  const draft=ok(await command('/sales/shipments',{work_order_id:wo2.id,quantity:'10'}),201).item;
  const key=randomUUID();
  const [a,b]=await Promise.all([open('stock_lot',shared.id,undefined,{key}),open('stock_lot',shared.id)]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409],JSON.stringify([a.data,b.data]));
  const made=(a.res.status===201?a:b).data;assert.equal((a.res.status===201?b:a).data.error,'SUSPECT_CASE_EXISTS');
  assert.match(made.number,/^SML-\d{4}-\d{4}$/);assert.equal(made.blocked_count,2);
  if(a.res.status===201) assert.equal(ok(await open('stock_lot',shared.id,undefined,{key}),201).id,made.id);
  assert.equal((await lotOf(shared.id)).status,'held');
  fails(await command('/stock/reservations',{work_order_id:wo1.id,lot_id:shared.id,quantity:'1'}),'LOT_NOT_RELEASED',409);
  fails(await ship(approved),'SUSPECT_MATERIAL',409);
  fails(await command(`/sales/shipments/${draft.id}/actions/approve`,{version:draft.version}),'SUSPECT_MATERIAL',409);
  let detail=await caseOf(made.id,reader.cookie);
  assert.deepEqual(detail.work_orders.map(w=>[w.id,w.used_quantity,w.shipping_blocked,w.shipments.map(s=>s.id)]),[[wo1.id,'5',true,[s1.id]],[wo2.id,'3',true,[draft.id]]]);
  assert.deepEqual([detail.lot.status,detail.remaining,detail.hold.status,detail.blocked_count],['held','12','active',2]);
  // Blokaj ekranından karar verilemez; engel "sahte" kararından önce kaldırılamaz.
  fails(await command(`/quality/holds/${detail.hold.id}/actions/decide`,{version:0,decision:'released',note:'x'}),'HOLD_IN_SUSPECT_CASE',409);
  fails(await clear(made.id,0,wo1.id),'SUSPECT_CASE_NOT_COUNTERFEIT',409);
  // Malzemenin tamamı iade edilen iş emri etkilenenlerden düşer.
  ok(await command(`/stock/issues/${wo2.issue}/actions/return`,{quantity:'3',reason:'Kullanılmadı'}));
  assert.deepEqual((await caseOf(made.id)).work_orders.map(w=>w.id),[wo1.id]);
  ok(await command(`/sales/shipments/${draft.id}/actions/approve`,{version:draft.version}));
  fails(await decide(made.id,0,'genuine','x',{as:reader.cookie}),'FORBIDDEN',403);
  fails(await decide(made.id,5,'genuine'),'VERSION_CONFLICT',409);
  ok(await decide(made.id,0,'genuine','Üretici sertifikayı doğruladı'));
  fails(await decide(made.id,1,'counterfeit'),'SUSPECT_CASE_DECIDED',409);
  detail=await caseOf(made.id);
  assert.deepEqual([detail.status,detail.lot.status,detail.hold.status,detail.blocked_count,detail.scrap],['genuine','released','released',0,null]);
  ok(await ship(approved));
 });

 await t.test('Counterfeit lot: remaining stock scrapped, lot rejected, orders stay blocked until quality clears each; notifications',async()=>{
  const made=ok(await open('stock_lot',shared.id,'Bağımsız laboratuvar alaşımı farklı buldu'),201);
  const s=ok(await command('/sales/shipments',{work_order_id:wo1.id,quantity:'20'}),201).item;
  const result=ok(await decide(made.id,0,'counterfeit','Alaşım Al 6061 çıktı'));
  assert.match(result.scrap_number,/^HRD-\d{4}-\d{4}$/);
  const lot=await lotOf(shared.id);
  assert.equal(lot.status,'rejected');
  assert.equal((await rows(`SELECT sum(quantity)::text AS q FROM stock.movements WHERE lot_id=:id`,{id:shared.id}))[0].q,'0.0000');
  let detail=await caseOf(made.id);
  assert.deepEqual([detail.scrap.number,detail.scrap.quantity,detail.scrap.status,detail.remaining,detail.hold.status],[result.scrap_number,'15','segregated','0','rejected']);
  // Hurda kaydı olağan akışta sürer (hurda alanı → imha).
  const scrap=ok(await get('/quality/scrap/'+detail.scrap.id)).item;
  ok(await command(`/quality/scrap/${scrap.id}/actions/quarantine`,{version:scrap.version,location:'Kilitli kafes',staff_id:staff.id}));
  fails(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version}),'SUSPECT_MATERIAL',409);
  fails(await clear(made.id,1,wo2.id),'WORK_ORDER_NOT_AFFECTED',422);
  fails(await clear(made.id,1,wo1.id,'x',{as:reader.cookie}),'FORBIDDEN',403);
  ok(await clear(made.id,1,wo1.id,'Bu malzemeden yapılan parçalar ayrıldı'));
  fails(await clear(made.id,2,wo1.id),'ALREADY_CLEARED',409);
  ok(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version}));
  // Bildirim elle yazılır; ileri tarih olmaz.
  const notice={version:2,party_kind:'customer',party_name:'Test Savunma A.Ş.',notified_on:'2026-12-10',note:'E-posta'};
  fails(await command(`/quality/suspect-material/${made.id}/actions/notify`,{...notice,notified_on:'2099-01-01'}),'NOTIFIED_IN_FUTURE',422);
  ok(await command(`/quality/suspect-material/${made.id}/actions/notify`,notice),201);
  detail=await caseOf(made.id);
  assert.deepEqual(detail.notifications.map(x=>[x.party_kind,x.party_name,x.notified_on]),[['customer','Test Savunma A.Ş.','2026-12-10']]);
  assert.deepEqual([detail.blocked_count,detail.work_orders[0].clearance.by,detail.work_orders[0].shipments.some(x=>x.status==='shipped')],[0,'Kalite Yöneticisi',true]);
  // Sahte çıkan partiye yeniden kayıt açılmaz.
  fails(await open('stock_lot',shared.id),'SUSPECT_CASE_EXISTS',409);
 });

 await t.test('Lot before GKK decision and lot with an existing hold: previous state is kept on genuine; reservation blocks counterfeit',async()=>{
  const waiting=await newLot('L-S2','4',false);
  const first=ok(await open('stock_lot',waiting.id),201);
  assert.equal((await lotOf(waiting.id)).status,'held');
  ok(await decide(first.id,0,'genuine'));
  assert.equal((await lotOf(waiting.id)).status,'quarantine');
  const second=ok(await open('stock_lot',waiting.id),201);
  ok(await decide(second.id,0,'counterfeit'));
  assert.deepEqual((await rows(`SELECT status,decided_by_staff_id::text AS staff FROM stock.lots WHERE id=:id`,{id:waiting.id}))[0],{status:'rejected',staff:staff.id});
  // Önceden konmuş blokaj "gerçek" kararıyla kalkmaz.
  const held=await newLot('L-S3','6'), hold=ok(await command('/quality/holds',{target_type:'stock_lot',target_id:held.id,reason:'Çizik'}),201);
  const third=ok(await open('stock_lot',held.id),201);
  assert.equal((await caseOf(third.id)).hold.id,hold.id);
  ok(await decide(third.id,0,'genuine'));
  assert.equal((await lotOf(held.id)).status,'held');
  ok(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'released',note:'Çizik yüzeysel'}));
  const reservation=ok(await command('/stock/reservations',{work_order_id:wo2.id,lot_id:held.id,quantity:'2'}),201).item;
  const fourth=ok(await open('stock_lot',held.id),201);
  fails(await decide(fourth.id,0,'counterfeit'),'LOT_RESERVED',409);
  assert.equal((await caseOf(fourth.id)).status,'open');
  ok(await command(`/stock/reservations/${reservation.id}/actions/release`,{version:reservation.version,reason:'Şüpheli'}));
  ok(await decide(fourth.id,0,'counterfeit'));
 });

 await t.test('Purchased part: shelf held, order blocked; counterfeit scraps the shelf through UYG and keeps the order blocked until cleared',async()=>{
  assert.ok(ok(await get('/quality/suspect-material/options?target_type=wip_lot&q=PRT-902')).items.some(x=>x.id===wo2.wip.id&&x.remaining==='40'));
  const made=ok(await open('wip_lot',wo2.wip.id,'Üretici markası sahte görünüyor'),201);
  const wip=async()=>(await get('/stock/semi-finished?status=all')).data.items.find(x=>x.id===wo2.wip.id);
  fails(await command(`/stock/semi-finished/${wo2.wip.id}/actions/issue`,{version:(await wip()).version,quantity:'5',issued_on:'2026-12-10',...receiver()}),'QUALITY_HOLD',409);
  const s=ok(await command('/sales/shipments',{work_order_id:wo2.id,quantity:'5'}),201).item;
  fails(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version}),'SUSPECT_MATERIAL',409);
  const result=ok(await decide(made.id,0,'counterfeit','Üretici parçayı tanımadı'));
  assert.match(result.nonconformance_number,/^UYG-/);assert.match(result.scrap_number,/^HRD-/);
  const nc=(await rows(`SELECT status,disposition,quantity::text AS quantity FROM quality.nonconformances WHERE number=:n`,{n:result.nonconformance_number}))[0];
  assert.deepEqual([nc.status,nc.disposition,Number(nc.quantity)],['closed','scrap',40]);
  // Reddedilen 40 sevk edilebilir sayılmaz: verilen 60 − sevkiyata ayrılan 15.
  assert.equal((await get('/sales/shipments/ready')).data.items.find(x=>x.id===wo2.id).available_quantity,'45');
  const left=await wip();assert.deepEqual([left.remaining,left.rejected_quantity,left.hold],['0','40',null]);
  const detail=await caseOf(made.id);
  assert.deepEqual([detail.scrap.quantity,detail.supplier_name,detail.work_orders.map(w=>[w.id,w.used_quantity,w.shipping_blocked])],['40','Parça Ticaret Ltd. Şti.',[[wo2.id,'60',true]]]);
  fails(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version}),'SUSPECT_MATERIAL',409);
  ok(await clear(made.id,1,wo2.id));
  ok(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version}));
  // Rafta kalanı olmayan hazır parça: kilitlenecek adet yok, sevk yine durur.
  const used=ok(await open('wip_lot',wo1.wip.id),201);
  assert.deepEqual([(await caseOf(used.id)).hold,used.blocked_count],[null,1]);
  ok(await decide(used.id,0,'genuine'));
  assert.deepEqual(ok(await get('/quality/suspect-material')).items.length,0);
  assert.equal(ok(await get('/quality/suspect-material?status=all')).items.length,8);
  const actions=(await rows(`SELECT DISTINCT action FROM core.audit_logs WHERE entity_type='quality.suspect_material_cases' ORDER BY action`)).map(x=>x.action);
  assert.deepEqual(actions,['counterfeit','genuine','notified','opened','work-order-cleared'].map(x=>'quality.suspect-material.'+x));
 });
});
