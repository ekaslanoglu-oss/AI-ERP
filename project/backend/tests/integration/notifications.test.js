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
import { buildMachinesRouter } from '../../src/modules/machines/index.js';
import { buildNotificationsRouter } from '../../src/modules/notifications/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Bildirimler (K-134): kaynaklar, izin süzgeci, okundu, durum değişince yeniden okunmamış, giderilince kaybolma.
test('Notifications: live alerts from every module, permission filter, read marks: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Notify-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'notify-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='notify-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter(deps),stockRouter:buildStockRouter({...deps,secret}),machinesRouter:buildMachinesRouter(deps),notificationsRouter:buildNotificationsRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('notify-admin@example.test',adminPassword);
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
 let customer, deburring, shipping, me, operator, quality, today, reader, outsider, depot, wo;
 const PIN={op:'482619',qc:'593718'}, who=(x,extra={})=>({staff_id:x.id,pin:PIN[x.key],...extra});
 const shop=(path,body)=>command('/production/shop-floor'+path,body);
 const operation=async id=>ok(await get('/production/shop-floor/operations/'+id)).item;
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
 async function make(wo,good,extra) {
  ok(await shop(`/operations/${wo.step}/actions/start`,who(operator)));ok(await record(wo,good,extra));
  for(const e of (await operation(wo.step)).entries.filter(x=>x.check_status==='pending')) ok(await shop(`/entries/${e.id}/actions/check`,who(quality)));
 }
 async function prepare(wo,quantity) {
  const s=ok(await command('/sales/shipments',{work_order_id:wo.id,quantity}),201).item;
  return ok(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version})).item;
 }

 const istanbul=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
 const N='/notifications/notifications', list=async(as=cookie)=>ok(await get(N,as)), types=async as=>[...new Set((await list(as)).items.map(x=>x.type))].sort();
 const of=async(type,as)=>(await list(as)).items.filter(x=>x.type===type);
 const read=(keys,options)=>command(N+'/actions/mark-read',{keys},options);

 await t.test('Migration and setup: every source runs on an empty company, nothing to report',async()=>{
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('core.notification_reads'));
  me=(await get('/auth/me')).data.user;
  today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id, types=(await get('/settings/operation-types')).data.items;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title('Tesviye operatörü'),user_id:null}),201).item,key:'op'};
  quality={...ok(await command('/users/staff',{full_name:'Kalite Örnek',employee_no:'K-01',job_title_id:title('Kalite mühendisi'),user_id:me.id}),201).item,key:'qc'};
  for(const x of [operator,quality]) {ok(await command(`/users/staff/${x.id}/actions/set-pin`,{pin:'739142'}));ok(await shop('/pin',{staff_id:x.id,pin:'739142',new_pin:PIN[x.key]}));}
  deburring=types.find(x=>x.code==='deburring');shipping=types.find(x=>x.code==='shipping');

  assert.deepEqual(await list(),{items:[],unread:0,failed:[],truncated:false});
  reader=await userWith('wo_reader',['production.work-orders.read']);outsider=await userWith('outsider',['users.staff.read']);depot=await userWith('depot',['stock.items.read']);
  fails(await get(N,null),'SESSION_REQUIRED',401);
 });

 await t.test('Work order: 8 days ahead silent, within 7 days soon, past due overdue and unread again, only for those who see work orders',async()=>{
  wo=await workOrder('PRT-1','10');
  const due=d=>rows(`UPDATE sales.orders SET due_date=:d WHERE id=:id RETURNING id`,{d,id:wo.order_id});
  await due(istanbul(8));assert.deepEqual((await list()).items,[]);
  // Gün sayısı sistem ayarıdır (K-139): 8 yapılınca aynı iş emri haber verilir; iş emri listesi de aynı sayıyı döner.
  ok(await command('/settings/settings/actions/update',{items:[{key:'work_order_due_days',value:8,version:0}]}));
  assert.equal((await of('work_order_due_soon')).length,1);assert.equal(ok(await get('/production/work-orders')).due_soon_days,8);
  ok(await command('/settings/settings/actions/update',{items:[{key:'work_order_due_days',value:7,version:1}]}));assert.deepEqual((await list()).items,[]);
  await due(istanbul(7));let [soon]=await of('work_order_due_soon',reader.cookie);
  assert.deepEqual([soon.severity,soon.read,soon.date],['warning',false,istanbul(7)]);assert.match(soon.text,/PRT-1 · TST/);
  assert.deepEqual((await list(outsider.cookie)).items,[]);assert.deepEqual((await list(depot.cookie)).items,[]);
  // Okundu kişiye özeldir; aynı istek tekrarlanınca bir şey değişmez; görmediği anahtar kaydedilmez.
  const key=randomUUID();
  for(let i=0;i<2;i++) assert.deepEqual(ok(await read([soon.key,'uydurma:1'],{as:reader.cookie,key})),{read:1});
  assert.equal((await list(reader.cookie)).unread,0);assert.equal((await list()).unread,1);
  assert.deepEqual(ok(await read([soon.key],{as:outsider.cookie})),{read:0});
  assert.deepEqual((await rows(`SELECT key FROM core.notification_reads`)).map(x=>x.key),[soon.key]);
  fails(await read([]),'INVALID_KEYS',400);fails(await request(N+'/actions/mark-read',{method:'POST',body:{keys:['a']},cookie}),'IDEMPOTENCY_KEY_REQUIRED',400);
  await due(istanbul(-1));const [late]=await of('work_order_overdue',reader.cookie);
  assert.deepEqual([late.severity,late.read,(await list(reader.cookie)).unread],['danger',false,1]);
  await due(istanbul(0));assert.equal((await of('work_order_due_soon',reader.cookie))[0].title,'İş emrinin termini bugün');
  // Aynı anda iki sekmeden okundu: ikisi de başarılı, tek kayıt.
  const today=(await of('work_order_due_soon'))[0].key;
  for(const r of await Promise.all([read([today]),read([today])])) ok(r);
  assert.equal((await rows(`SELECT id FROM core.notification_reads WHERE key=:k`,{k:today})).length,1);
  await due('2031-06-01');
 });

 await t.test('Shop floor and quality: pending check, nonconformance and shipment approval appear and clear with the work',async()=>{
  ok(await shop(`/operations/${wo.step}/actions/start`,who(operator)));ok(await record(wo,'8',{nonconforming_quantity:'2',nonconformance_description:'Çap büyük'}));
  const entries=await of('shop_entry');assert.equal(entries.length,1);assert.match(entries[0].text,/PRT-1 .*10 adet/);
  for(const e of (await operation(wo.step)).entries) ok(await shop(`/entries/${e.id}/actions/check`,who(quality)));
  assert.deepEqual(await of('shop_entry'),[]);
  const [n]=await of('nonconformance');assert.equal(n.severity,'danger');assert.match(n.text,/UYG-.*2 adet/);
  const s=ok(await command('/sales/shipments',{work_order_id:wo.id,quantity:'5'}),201).item;
  assert.equal((await of('shipment_approval')).length,1);
  ok(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version}));assert.deepEqual(await of('shipment_approval'),[]);
  assert.deepEqual(await types(reader.cookie),[]);
 });

 await t.test('Stock: critical item, quality decision, new receipt gives a new notification; calibration states',async()=>{
  const item=ok(await command('/stock/items',{code:'HM-1',name:'Al çubuk',kind:'raw_material',min_quantity:'5'}),201).item;
  let [critical]=await of('critical_stock',depot.cookie);assert.match(critical.text,/HM-1 Al çubuk · kullanılabilir 0, en az 5/);
  ok(await read([critical.key],{as:depot.cookie}));assert.equal((await of('critical_stock',depot.cookie))[0].read,true);
  const receive=async(lot_no,quantity)=>{const lot=ok(await command('/stock/lots',{item_id:item.id,lot_no,received_on:today,quantity,certificate_no:'S-1'}),201).item;
   assert.equal((await of('stock_lot',depot.cookie)).length,1);ok(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:lot.version,result:'released',note:null}));assert.deepEqual(await of('stock_lot'),[]);return lot;};
  const lot=await receive('L-1','6');assert.deepEqual(await of('critical_stock'),[]);
  await rows(`UPDATE stock.items SET min_quantity=10 WHERE id=:id RETURNING id`,{id:item.id});
  assert.deepEqual((await of('critical_stock',depot.cookie)).map(x=>[x.read,x.key]),[[false,`critical-stock:${item.id}:${lot.id}`]]);
  let mic=ok(await command('/stock/instruments',{code:'MKR-1',name:'Mikrometre'}),201).item;
  assert.equal((await of('calibration'))[0].title,'Kalibrasyon kaydı yok');assert.deepEqual(await of('calibration',depot.cookie),[]);
  const calibrate=async(from,until)=>{mic=(await get('/stock/instruments/'+mic.id)).data.item;ok(await command(`/stock/instruments/${mic.id}/actions/calibrate`,{version:mic.version,calibrated_on:from,valid_until:until,result:'pass',certificate_no:'K-1'}),201);};
  await calibrate(istanbul(-20),istanbul(-1));assert.deepEqual((await of('calibration')).map(x=>[x.severity,x.title]),[['danger','Kalibrasyon süresi doldu']]);
  await calibrate(istanbul(-2),istanbul(7));assert.equal((await of('calibration'))[0].severity,'warning');
  await calibrate(istanbul(0),istanbul(300));assert.deepEqual(await of('calibration'),[]);
 });

 await t.test('Supplier certificates and process approvals; inactive suppliers are silent',async()=>{
  const coating=(await get('/settings/process-types')).data.items.find(x=>x.name==='Kaplama');
  const supplier=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kaplama Ltd.'},process_type_ids:[coating.id]}),201).item;
  const add=(document_no,valid_until)=>command(`/purchasing/suppliers/${supplier.id}/certificates`,{kind:'as9100',document_no,valid_until});
  for(const [no,days] of [['A-1',-1],['A-2',30],['A-3',31]]) ok(await add(no,istanbul(days)),201);
  assert.deepEqual((await of('supplier_certificate')).map(x=>[x.severity,x.title]),[['danger','Tedarikçi sertifikasının süresi doldu'],['warning','Tedarikçi sertifikasının süresi doluyor']]);
  const approve=async(no,until)=>{const a=ok(await command('/purchasing/supplier-approvals',{supplier_id:supplier.id,process_type_id:coating.id,document_no:no,issuer:null,valid_from:istanbul(-10),valid_until:until,notes:null}),201);
   ok(await command(`/purchasing/supplier-approvals/${a.id}/actions/approve`,{version:a.version}));};
  await approve('N-1',istanbul(10));assert.equal((await of('supplier_approval')).length,1);
  await approve('N-2',istanbul(300));assert.deepEqual(await of('supplier_approval'),[]);
  await rows(`UPDATE purchasing.suppliers SET active=false WHERE id=:id RETURNING id`,{id:supplier.id});assert.deepEqual(await of('supplier_certificate'),[]);
 });

 await t.test('Machine breakdown until repaired; nothing failed along the way',async()=>{
  const group=(await get('/settings/machine-groups')).data.items.find(x=>x.code==='5X');
  const cnc=ok(await command('/settings/machines',{code:'CNC-1',name:'5 eksen',kind:'machine',machine_group_id:group.id}),201).item;
  let order=ok(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc.id,description:'Mil sesi'}),201);
  assert.match((await of('breakdown'))[0].text,/CNC-1 5 eksen · BKM-.*Mil sesi/);
  order=ok(await command(`/machines/maintenance-orders/${order.id}/actions/start`,{version:order.version}));assert.equal((await of('breakdown'))[0].title,'Tezgâh arızalı, onarılıyor');
  ok(await command(`/machines/maintenance-orders/${order.id}/actions/complete`,{version:order.version,work_done:'Rulman',duration_minutes:60}));assert.deepEqual(await of('breakdown'),[]);
  assert.deepEqual((await list()).failed,[]);
 });
});
