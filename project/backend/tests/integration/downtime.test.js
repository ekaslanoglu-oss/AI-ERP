// Tezgâh duruşu (Adım 40, K-126; MES'in ilk parçası): tablet duruş komutları, atölye ile ilişki (iş başlatma / yeni ayar, adet kaydı),
// bakım emri bağlantısı (arıza, planlı bakım, üst üste gelen emirler), eşzamanlı istekler, ofis listesi / geçmişe kayıt / düzeltme, tanımlar.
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
import { buildMachinesRouter } from '../../src/modules/machines/index.js';
import { buildMesRouter } from '../../src/modules/mes/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
test('Downtime: tablet commands, shop floor and maintenance interplay, concurrency, office records, definitions: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:16,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Downtime-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'dt-admin@example.test',fullName:'Üretim Müdürü',password:adminPassword});
 const origin='http://localhost:5173',secret='downtime-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),machinesRouter:buildMachinesRouter(deps),mesRouter:buildMesRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('dt-admin@example.test',adminPassword);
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
 let terminal,desk,reader,operator,inspector,finisher,cnc1,cnc2,cnc3,fiveAxis,wo,ops,reasons;
 const PIN={op:'482619',qc:'593718',fn:'614857'};
 const as=(who,extra={})=>({staff_id:who.id,pin:PIN[who.key],...extra});
 // Atölye komutu: varsayılan terminal hesabı; kalite personeli kalite hesabından (K-055).
 const shop=(path,body,options={})=>command('/production/shop-floor'+path,body,{as:body?.staff_id===inspector?.id?desk:terminal,...options});
 const machineList=async(as=terminal)=>ok(await get('/production/shop-floor/machines',as));
 const machineState=async machine=>(await machineList()).items.find(m=>m.id===machine.id);
 const boardOf=async machine=>ok(await get('/production/machine-board')).machines.find(m=>m.id===machine.id);
 const reasonId=code=>reasons.find(r=>r.code===code).id;
 const logs=machine=>rows(`SELECT d.id::text AS id,r.code AS reason,d.source,d.end_source,d.started_at,d.ended_at,d.maintenance_order_id::text AS order_id
  FROM mes.downtime_logs d JOIN system.downtime_reasons r ON r.id=d.reason_id WHERE d.machine_id=CAST(:id AS bigint) ORDER BY d.started_at,d.id`,{id:machine.id});
 // Zaman çizgisi tutarlılığı: tezgâhta en çok bir açık duruş, kapanmış aralıklar sıralı ve üst üste binmiyor.
 async function timelineOk(machine) {
  const list=await logs(machine);
  assert.ok(list.filter(r=>r.ended_at===null).length<=1,'tek açık duruş');
  for(let i=1;i<list.length;i++) assert.ok(list[i-1].ended_at!==null && list[i-1].ended_at<=list[i].started_at,'üst üste binme yok');
  return list;
 }
 const planOf=async id=>(await get(`/production/work-orders/${id}/plan`)).data.item;
 const planBody=(p,changes={})=>({version:p.version,first_article_required:p.first_article_required,measurement_ratio:p.measurement_ratio,
  cam_revision:p.cam_revision,cam_archive:p.cam_archive,design_archive:p.design_archive,planned_start_date:p.planned_start_date,target_date:p.target_date,
  project_manager_id:p.project_manager_id,production_manager_id:p.production_manager_id,quality_manager_id:p.quality_manager_id,planning_engineer_id:p.planning_engineer_id,
  operations:p.operations.map(op=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
   machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,sheet:op.sheet,first_piece_waived:op.first_piece_waived,first_articles_join:op.first_articles_join,
   characteristics:op.characteristics.map(({id:_id,...ch})=>ch)})),...changes});

 await t.test('Migration: table, reason columns and seeds, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['mes.downtime.read','mes.downtime.correct']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_schema||'.'||table_name AS name FROM information_schema.tables WHERE table_schema='mes'`)).map(r=>r.name);
  assert.deepEqual(tables,['mes.downtime_logs']);
  const seeded=await rows(`SELECT code,category,note_required,system_role FROM system.downtime_reasons ORDER BY code`);
  assert.deepEqual(seeded.map(r=>[r.code,r.category,r.note_required,r.system_role]),[['ARIZA','unplanned',false,'breakdown'],['BAKIM','planned',false,'maintenance'],
   ['DIGER','unplanned',true,null],['ISYOK','planned',false,null],['KALITE','unplanned',false,null],['MALZEME','unplanned',false,null],['OPERATOR','unplanned',false,null],
   ['TAKIM','unplanned',false,null],['TEMIZLIK','planned',false,null]]);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('mes.downtime_logs'));
  // Diğer mes kaynakları henüz yok.
  fails(await get('/mes/shifts'),'NOT_FOUND',404);
 });

 await t.test('Setup: accounts, staff with PINs, machines, released work order with a machining step on CNC-301',async()=>{
  terminal=await userWith('dt_terminal',['production.shop-floor.use']);
  desk=await userWith('dt_quality',['quality.inspections.decide']);
  reader=await userWith('dt_reader',['mes.downtime.read']);
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name);
  // Operatör bu testte talaşlı adımı başlatır ve yaşam döngüsü adımını yürütür.
  const operatorTitle=title('Operatör');
  ok(await command(`/users/job-titles/${operatorTitle.id}/actions/update`,{version:operatorTitle.version,name:operatorTitle.name,department:'production',starts_machining:true,works_machining:true,works_manual:true,works_lifecycle:true,active:true}));
  operator={...ok(await command('/users/staff',{full_name:'Operatör Duruş',employee_no:'D-01',job_title_id:operatorTitle.id,user_id:null}),201).item,key:'op'};
  inspector={...ok(await command('/users/staff',{full_name:'Kalite Duruş',employee_no:'D-02',job_title_id:title('Kalite kontrol teknisyeni').id,user_id:null}),201).item,key:'qc'};
  // Tesviye operatörü yalnız elle adımda çalışır (K-062): tezgâh duruşu açamaz.
  finisher={...ok(await command('/users/staff',{full_name:'Tesviyeci Duruş',employee_no:'D-03',job_title_id:title('Tesviye operatörü').id,user_id:null}),201).item,key:'fn'};
  for(const who of [operator,inspector,finisher]) {
   ok(await command(`/users/staff/${who.id}/actions/set-pin`,{pin:'739142'}));
   ok(await shop('/pin',{staff_id:who.id,pin:'739142',new_pin:PIN[who.key]}));
  }
  fiveAxis=(await get('/settings/machine-groups')).data.items.find(x=>x.code==='5X');
  cnc1=ok(await command('/settings/machines',{code:'CNC-301',name:'5 eksen A',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  cnc2=ok(await command('/settings/machines',{code:'CNC-302',name:'5 eksen B',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  cnc3=ok(await command('/settings/machines',{code:'CNC-303',name:'5 eksen C',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'DTM',party:{legal_name:'Duruş Savunma A.Ş.',tax_id:'3333333333',addresses:[{kind:'billing',address:'Örnek Cad. 2',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-700',description:'Flanş',drawing_revision:'A',quantity:'10',unit_price:'40'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-DT-1'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-DT-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'LOT-DT',
    material_grade:'AL 7075',material_size:'Ø40x60',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const template=(await get(`/production/work-orders/${wo.id}/plan-template?source=method&method=in_house`)).data.item;
  const types=(await get('/settings/operation-types')).data.items, typeName=new Map(types.map(x=>[x.id,x.name]));
  const milling=types.find(x=>x.name==='Frezeleme');
  // Talaşlı adım CNC-301'de; ilk parça onayı planda kapalı (yeni ayar ilk parça beklemeden yapılabilsin).
  const operations=[...template.operations.slice(0,2),{execution:'in_house',operation_type_id:milling.id,process_type_id:null,machine_group_id:fiveAxis.id,machine_id:cnc1.id,
   description:'1.OP',document_no:'PRT-700',planned_quantity:'10',notes:null,sheet:{sequence_label:'1. Operasyon',measurement_ratio:'50',sub_operations:[]},characteristics:[],
   first_piece_waived:true,first_articles_join:false},
   ...template.operations.slice(2).map(op=>typeName.get(op.operation_type_id)==='Son kontrol'?{...op,characteristics:[{balloon_no:'1',kind:'attribute',description:'Genel görünüş'}]}:op)];
  let plan=await planOf(wo.id);
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,planBody(plan,{operations})));
  plan=await planOf(wo.id);
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:plan.version,material_ready:true}));
  ops=(await planOf(wo.id)).operations;
  // Hammadde siparişi ve girdi kontrol biter; talaşlı adım başlatılabilir.
  ok(await shop(`/operations/${ops[0].id}/actions/start`,as(operator)));
  ok(await shop(`/operations/${ops[0].id}/actions/complete`,as(operator)));
  ok(await shop(`/operations/${ops[1].id}/actions/start`,as(inspector)));
  ok(await shop(`/operations/${ops[1].id}/actions/record`,as(inspector,{good_quantity:'10'})));
  ok(await shop(`/operations/${ops[1].id}/actions/complete`,as(inspector)));
 });

 await t.test('Tablet list: machines idle, reasons without BAKIM; quality account can read; no permission 403',async()=>{
  const list=await machineList();
  assert.deepEqual(list.items.filter(m=>m.code.startsWith('CNC-3')).map(m=>[m.code,m.status,m.downtime,m.started_operations]),
   [['CNC-301','idle',null,0],['CNC-302','idle',null,0],['CNC-303','idle',null,0]]);
  reasons=list.reasons;
  assert.ok(reasons.some(r=>r.code==='ARIZA'&&r.system_role==='breakdown'));
  assert.ok(!reasons.some(r=>r.code==='BAKIM'));
  assert.equal(reasons[0].category,'unplanned');
  assert.equal((await machineList(desk)).items.length,list.items.length);
  fails(await get('/production/shop-floor/machines',reader),'FORBIDDEN',403);
  fails(await get('/production/shop-floor/machines?machine_group_id=x'),'INVALID_FILTER',400);
 });

 await t.test('Start downtime: validation, account and staff rules, PIN, idempotent replay, one open per machine (also concurrent), board shows stopped',async()=>{
  const path=machine=>`/machines/${machine.id}/actions/start-downtime`;
  fails(await shop(path(cnc2),as(operator,{reason_id:reasonId('DIGER')})),'DOWNTIME_NOTE_REQUIRED',422);
  fails(await shop(path(cnc2),as(operator,{reason_id:reasonId('MALZEME')}),{as:desk}),'SHOP_TERMINAL_REQUIRED',403);
  fails(await shop(path(cnc2),as(finisher,{reason_id:reasonId('MALZEME')})),'STAFF_NOT_AUTHORIZED_FOR_DOWNTIME',422);
  fails(await shop(path(cnc2),{staff_id:operator.id,pin:'000000',reason_id:reasonId('MALZEME')}),'PIN_INVALID',422);
  const bakim=(await rows(`SELECT id::text AS id FROM system.downtime_reasons WHERE code='BAKIM'`))[0].id;
  fails(await shop(path(cnc2),as(operator,{reason_id:bakim})),'SYSTEM_REASON_FROM_MAINTENANCE',422);
  fails(await shop('/machines/999999/actions/start-downtime',as(operator,{reason_id:reasonId('MALZEME')})),'NOT_FOUND',404);
  // Pasif neden seçilemez.
  const temizlik=(await get('/settings/definitions/downtime-reasons')).data.items.find(r=>r.code==='TEMIZLIK');
  ok(await command(`/settings/definitions/downtime-reasons/${temizlik.id}/actions/update`,{version:temizlik.version,code:'TEMIZLIK',name:'Temizlik',category:'planned',note_required:false,active:false}));
  fails(await shop(path(cnc2),as(operator,{reason_id:temizlik.id})),'INVALID_REASON',422);
  const key=randomUUID(), body=as(operator,{reason_id:reasonId('MALZEME'),note:'Ø40 çubuk bekleniyor'});
  const started=ok(await shop(path(cnc2),body,{key}),201);
  assert.deepEqual(ok(await shop(path(cnc2),body,{key}),201),started);
  assert.deepEqual(Object.keys(started.item).sort(),['downtime_id','machine_id','maintenance_order_id','maintenance_order_number']);
  fails(await shop(path(cnc2),as(operator,{reason_id:reasonId('TAKIM')})),'DOWNTIME_ALREADY_OPEN',409);
  // İki tabletten aynı anda: biri kazanır.
  const results=await Promise.all([1,2].map(()=>shop(path(cnc3),as(operator,{reason_id:reasonId('OPERATOR')}))));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[201,409]);
  const state=await machineState(cnc2);
  assert.deepEqual([state.status,state.downtime.reason.code,state.downtime.note],['stopped','MALZEME','Ø40 çubuk bekleniyor']);
  const board=await boardOf(cnc2);
  assert.deepEqual([board.status,board.downtime.reason.code],['stopped','MALZEME']);
  // CNC-303'teki duruş tabletten biter; açık duruş yoksa 409.
  ok(await shop(`/machines/${cnc3.id}/actions/end-downtime`,as(operator)));
  fails(await shop(`/machines/${cnc3.id}/actions/end-downtime`,as(operator)),'NO_OPEN_DOWNTIME',409);
  const [closed]=await timelineOk(cnc3);
  assert.deepEqual([closed.reason,closed.source,closed.end_source],['OPERATOR','shop_floor','shop_floor']);
 });

 await t.test('Shop floor: start on a stopped machine needs confirmation and closes the downtime in the same transaction; entries ignore downtime',async()=>{
  const id=ops[2].id;
  ok(await shop(`/machines/${cnc1.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('ISYOK')})),201);
  fails(await shop(`/operations/${id}/actions/start`,as(operator,{machine_id:cnc1.id})),'MACHINE_DOWNTIME_OPEN',409);
  fails(await shop(`/operations/${id}/actions/start`,as(operator,{machine_id:cnc1.id,end_downtime:'yes'})),'INVALID_END_DOWNTIME',400);
  // Reddedilen başlatma hiçbir şey değiştirmedi: duruş açık, adım planlı.
  assert.equal((await machineState(cnc1)).status,'stopped');
  ok(await shop(`/operations/${id}/actions/start`,as(operator,{machine_id:cnc1.id,end_downtime:true})));
  let list=await timelineOk(cnc1);
  assert.deepEqual(list.map(r=>[r.reason,r.end_source]),[['ISYOK','operation_start']]);
  const startedAudit=(await rows(`SELECT after FROM core.audit_logs WHERE action='production.operation.started' AND entity_id=:id`,{id}))[0].after;
  assert.equal(startedAudit.downtime_closed.id,list[0].id);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE action='mes.downtime.ended' AND entity_id=:id`,{id:list[0].id}))[0].n,1);
  let state=await machineState(cnc1);
  assert.deepEqual([state.status,state.started_operations],['running',1]);
  // Çalışırken duruş: adet kaydı serbest; yeni ayar onaysız 409, onaylı duruşu kapatır.
  ok(await shop(`/machines/${cnc1.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('TAKIM'),note:'Freze ucu kırıldı'})),201);
  assert.equal((await boardOf(cnc1)).status,'stopped');
  ok(await shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:'3'})));
  fails(await shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc1.id,reason:'Yeni takım'})),'MACHINE_DOWNTIME_OPEN',409);
  ok(await shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc1.id,reason:'Yeni takım',end_downtime:true})));
  list=await timelineOk(cnc1);
  assert.deepEqual(list.map(r=>[r.reason,r.end_source]),[['ISYOK','operation_start'],['TAKIM','operation_start']]);
  // Açık duruş yokken onay bayrağı zararsızdır.
  ok(await shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc1.id,reason:'Program düzeltmesi',end_downtime:true})));
  // Adım ayrıntısındaki tezgâh listesi açık duruşu taşır (başlat / ayar formu uyarısı).
  const detail=ok(await get(`/production/shop-floor/operations/${id}`,terminal)).item;
  assert.equal(detail.machines.find(m=>m.id===cnc2.id).downtime.reason.code,'MALZEME');
  assert.equal(detail.machines.find(m=>m.id===cnc1.id).downtime,null);
 });

 await t.test('Concurrency: new setup with confirmation vs tablet end; downtime start vs unconfirmed new setup; no deadlock, no overlap',async()=>{
  const id=ops[2].id;
  for(let round=0;round<3;round++) {
   ok(await shop(`/machines/${cnc1.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('KALITE')})),201);
   const [setup,end]=await Promise.all([shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc1.id,reason:'Bağlama değişti '+round,end_downtime:true})),
    shop(`/machines/${cnc1.id}/actions/end-downtime`,as(operator))]);
   assert.equal(setup.res.status,200,JSON.stringify(setup.data));
   assert.ok([200,409].includes(end.res.status),JSON.stringify(end.data));
   if(end.res.status===409) assert.equal(end.data.error,'NO_OPEN_DOWNTIME');
   const list=await timelineOk(cnc1);
   assert.equal(list.at(-1).ended_at!==null,true);
   assert.equal(list.at(-1).end_source,end.res.status===200?'shop_floor':'operation_start');
  }
  for(let round=0;round<3;round++) {
   const [down,setup]=await Promise.all([shop(`/machines/${cnc1.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('MALZEME')})),
    shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc1.id,reason:'Eşzamanlı ayar '+round}))]);
   assert.equal(down.res.status,201,JSON.stringify(down.data));
   if(setup.res.status!==200) fails(setup,'MACHINE_DOWNTIME_OPEN',409);
   await timelineOk(cnc1);
   ok(await shop(`/machines/${cnc1.id}/actions/end-downtime`,as(operator)));
  }
 });

 await t.test('Breakdown from the tablet: BKM opens, the open downtime hands over without a gap, machine locked; maintenance closes the downtime',async()=>{
  const year=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'}).slice(0,4);
  const reported=ok(await shop(`/machines/${cnc2.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('ARIZA'),note:'Eksen alarmı 2011'})),201).item;
  assert.equal(reported.maintenance_order_number,`BKM-${year}-0001`);
  let list=await timelineOk(cnc2);
  assert.deepEqual(list.map(r=>[r.reason,r.source,r.end_source,r.order_id]),[['MALZEME','shop_floor','maintenance',null],['ARIZA','maintenance',null,reported.maintenance_order_id]]);
  // Kesintisiz devir: önceki duruşun bitişi arıza duruşunun başlangıcıdır.
  assert.equal(list[0].ended_at.getTime(),list[1].started_at.getTime());
  let order=ok(await get('/machines/maintenance-orders/'+reported.maintenance_order_id)).item;
  assert.deepEqual([order.kind,order.status,order.description,order.blocks_machine],['breakdown','open','Eksen alarmı 2011',true]);
  const reportAudit=(await rows(`SELECT after FROM core.audit_logs WHERE action='machines.maintenance-order.breakdown-reported' AND entity_id=:id`,{id:order.id}))[0].after;
  assert.deepEqual([reportAudit.reported_by_staff_name,reportAudit.source],['Operatör Duruş','shop_floor']);
  assert.equal((await machineState(cnc2)).status,'maintenance');
  assert.equal((await boardOf(cnc2)).status,'down');
  fails(await shop(`/machines/${cnc2.id}/actions/end-downtime`,as(operator)),'DOWNTIME_LINKED_TO_MAINTENANCE',409);
  fails(await shop(`/machines/${cnc2.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('ARIZA')})),'DOWNTIME_ALREADY_OPEN',409);
  fails(await shop(`/operations/${ops[2].id}/actions/new-setup`,as(operator,{machine_id:cnc2.id,reason:'Tezgâh değişti',end_downtime:true})),'MACHINE_UNDER_MAINTENANCE',409);
  // Bakım başlar (duruş değişmez) ve tamamlanır (duruş kapanır, tezgâh serbest).
  ok(await command(`/machines/maintenance-orders/${order.id}/actions/start`,{version:order.version}));
  assert.equal((await logs(cnc2)).length,2);
  order=ok(await get('/machines/maintenance-orders/'+order.id)).item;
  ok(await command(`/machines/maintenance-orders/${order.id}/actions/complete`,{version:order.version,work_done:'Enkoder kablosu değişti',duration_minutes:45}));
  list=await timelineOk(cnc2);
  assert.deepEqual(list.map(r=>[r.reason,r.end_source]),[['MALZEME','maintenance'],['ARIZA','maintenance']]);
  assert.equal((await machineState(cnc2)).status,'idle');
 });

 await t.test('Office maintenance: breakdown opens downtime, planned maintenance takes over, breakdown downtime reopens when planned ends, cancel closes',async()=>{
  const breakdown=ok(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc2.id,description:'Soğutma pompası',downtime_reason_id:reasonId('ARIZA')}),201);
  const bakim=(await rows(`SELECT id::text AS id FROM system.downtime_reasons WHERE code='BAKIM'`))[0].id;
  fails(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc3.id,description:'x',downtime_reason_id:bakim}),'INVALID_REASON_CODE',422);
  let list=await timelineOk(cnc2);
  assert.deepEqual(list.slice(2).map(r=>[r.reason,r.source,r.end_source]),[['ARIZA','maintenance',null]]);
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
  const plan=ok(await command('/machines/maintenance-plans',{machine_id:cnc2.id,name:'Yağlama',interval_days:30,next_due_on:today,instructions:null}),201);
  let planned=ok(await command('/machines/maintenance-orders',{kind:'planned',plan_id:plan.id}),201);
  // Başlamamış planlı bakım duruş açmaz.
  assert.equal((await logs(cnc2)).length,3);
  ok(await command(`/machines/maintenance-orders/${planned.id}/actions/start`,{version:planned.version}));
  list=await timelineOk(cnc2);
  assert.deepEqual(list.slice(2).map(r=>[r.reason,r.end_source,r.order_id]),[['ARIZA','maintenance',breakdown.id],['BAKIM',null,planned.id]]);
  planned=ok(await get('/machines/maintenance-orders/'+planned.id)).item;
  ok(await command(`/machines/maintenance-orders/${planned.id}/actions/complete`,{version:planned.version,work_done:'Yağlandı',duration_minutes:20}));
  // Arıza sürüyor: arıza duruşu planlı bakımın bitişinden itibaren yeniden açılır.
  list=await timelineOk(cnc2);
  assert.deepEqual(list.slice(2).map(r=>[r.reason,r.end_source,r.order_id]),[['ARIZA','maintenance',breakdown.id],['BAKIM','maintenance',planned.id],['ARIZA',null,breakdown.id]]);
  assert.equal(list[3].ended_at.getTime(),list[4].started_at.getTime());
  assert.equal((await boardOf(cnc2)).status,'down');
  ok(await command(`/machines/maintenance-orders/${breakdown.id}/actions/cancel`,{version:breakdown.version,reason:'Pompa çalıştı, arıza yok'}));
  list=await timelineOk(cnc2);
  assert.equal(list.at(-1).end_source,'maintenance');
  assert.equal((await machineState(cnc2)).status,'idle');
 });

 let recorded;
 await t.test('Office: list with filters and summary, permissions, record in the past, overlap and future checks',async()=>{
  const all=ok(await get('/mes/downtime?limit=100'));
  assert.equal(all.total,(await rows('SELECT count(*)::int AS n FROM mes.downtime_logs'))[0].n);
  assert.ok(all.summary.by_reason.some(r=>r.code==='ARIZA'));
  const onCnc2=ok(await get(`/mes/downtime?machine_id=${cnc2.id}&open=false`));
  assert.ok(onCnc2.items.every(d=>d.machine.code==='CNC-302'&&!d.open));
  assert.ok(onCnc2.items.some(d=>d.maintenance_order?.number?.startsWith('BKM-')));
  const options=ok(await get('/mes/downtime/options'));
  assert.ok(options.machines.some(m=>m.code==='CNC-301'));
  assert.equal(ok(await get('/mes/downtime',reader)).total,all.total);
  fails(await get('/mes/downtime',terminal),'FORBIDDEN',403);
  fails(await command('/mes/downtime/actions/record',{},{as:reader}),'FORBIDDEN',403);
  const day=offset=>new Date(Date.now()+offset*3600000).toISOString();
  const body={machine_id:cnc1.id,reason_id:reasonId('MALZEME'),started_at:day(-50),ended_at:day(-49),note:'Unutulmuş duruş'};
  fails(await command('/mes/downtime/actions/record',{...body,ended_at:day(-51)}),'INVALID_PERIOD',422);
  fails(await command('/mes/downtime/actions/record',{...body,ended_at:day(2)}),'DOWNTIME_IN_FUTURE',422);
  fails(await command('/mes/downtime/actions/record',{...body,reason_id:reasonId('ARIZA')}),'SYSTEM_REASON_FROM_MAINTENANCE',422);
  fails(await command('/mes/downtime/actions/record',{...body,started_at:'2026-12-20 08:00'}),'INVALID_STARTED_AT',400);
  const key=randomUUID();
  recorded=ok(await command('/mes/downtime/actions/record',body,{key}),201);
  assert.deepEqual(ok(await command('/mes/downtime/actions/record',body,{key}),201),recorded);
  fails(await command('/mes/downtime/actions/record',{...body,started_at:day(-49.5),ended_at:day(-48)}),'DOWNTIME_OVERLAP',409);
  // Aynı anda çakışan iki kayıt: biri kazanır.
  const both=await Promise.all([1,2].map(()=>command('/mes/downtime/actions/record',{...body,started_at:day(-30),ended_at:day(-29)})));
  assert.deepEqual(both.map(r=>r.res.status).sort(),[201,409]);
  await timelineOk(cnc1);
  const item=ok(await get('/mes/downtime/'+recorded.id)).item;
  assert.deepEqual([item.source,item.end_source,item.minutes,item.note,item.open],['office','office',60,'Unutulmuş duruş',false]);
  const window=ok(await get(`/mes/downtime?machine_id=${cnc1.id}&from=${item.started_at.slice(0,10)}&to=${item.started_at.slice(0,10)}`));
  assert.ok(window.items.some(d=>d.id===recorded.id));
 });

 await t.test('Office corrections: version, overlap, reopen, maintenance-linked rows, closing an open downtime from the office',async()=>{
  let item=ok(await get('/mes/downtime/'+recorded.id)).item;
  const body=changes=>({version:item.version,reason_id:item.reason.id,started_at:item.started_at,ended_at:item.ended_at,note:item.note,correction_reason:'Saat düzeltmesi',...changes});
  fails(await command(`/mes/downtime/${recorded.id}/actions/correct`,body({correction_reason:''})),'INVALID_CORRECTION_REASON',400);
  fails(await command(`/mes/downtime/${recorded.id}/actions/correct`,body({ended_at:null})),'DOWNTIME_CANNOT_REOPEN',422);
  const later=new Date(new Date(item.ended_at).getTime()+30*60000).toISOString();
  ok(await command(`/mes/downtime/${recorded.id}/actions/correct`,body({ended_at:later,reason_id:reasonId('KALITE')})));
  fails(await command(`/mes/downtime/${recorded.id}/actions/correct`,body({note:'eski sürüm'})),'VERSION_CONFLICT',409);
  item=ok(await get('/mes/downtime/'+recorded.id)).item;
  assert.deepEqual([item.minutes,item.reason.code,item.version],[90,'KALITE',1]);
  const audit=(await rows(`SELECT reason,before,after FROM core.audit_logs WHERE action='mes.downtime.corrected' AND entity_id=:id`,{id:recorded.id}))[0];
  assert.deepEqual([audit.reason,audit.before.reason,audit.after.reason],['Saat düzeltmesi','MALZEME','KALITE']);
  // Yalnız açıklama değişince sınırdaki komşu duruşla çakışma oluşmaz (zamanlar milisaniyede saklanır).
  const handed=(await get(`/mes/downtime?machine_id=${cnc2.id}&limit=100`)).data.items.find(d=>d.reason.code==='MALZEME'&&d.end_source==='maintenance');
  ok(await command(`/mes/downtime/${handed.id}/actions/correct`,{version:handed.version,reason_id:handed.reason.id,started_at:handed.started_at,ended_at:handed.ended_at,
   note:'Arızaya devredildi',correction_reason:'Açıklama'}));
  // Bakım emrine bağlı duruşun zamanı ve nedeni emirden gelir; açıklaması düzeltilebilir.
  const linked=(await get(`/mes/downtime?machine_id=${cnc2.id}&limit=100`)).data.items.find(d=>d.maintenance_order&&d.reason.code==='ARIZA');
  const linkedBody={version:linked.version,reason_id:linked.reason.id,started_at:linked.started_at,ended_at:linked.ended_at,note:linked.note,correction_reason:'Not'};
  fails(await command(`/mes/downtime/${linked.id}/actions/correct`,{...linkedBody,reason_id:reasonId('MALZEME')}),'DOWNTIME_LINKED_TO_MAINTENANCE',409);
  ok(await command(`/mes/downtime/${linked.id}/actions/correct`,{...linkedBody,note:'Enkoder kablosu'}));
  // Açık duruş ofisten kapatılır.
  ok(await shop(`/machines/${cnc3.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('DIGER'),note:'Elektrik kesintisi'})),201);
  const open=(await get(`/mes/downtime?machine_id=${cnc3.id}&open=true`)).data.items[0];
  const startedAt=new Date(new Date(open.started_at).getTime()-60000).toISOString(), endedAt=new Date().toISOString();
  ok(await command(`/mes/downtime/${open.id}/actions/correct`,{version:open.version,reason_id:open.reason.id,started_at:startedAt,ended_at:endedAt,note:open.note,correction_reason:'Tablet kapatılmamış'}));
  const closed=ok(await get('/mes/downtime/'+open.id)).item;
  assert.deepEqual([closed.open,closed.end_source],[false,'office']);
  assert.equal((await machineState(cnc3)).status,'idle');
  for(const machine of [cnc1,cnc2,cnc3]) await timelineOk(machine);
 });

 await t.test('Definitions: system reasons protected, category and note flag, old client defaults; machine with open downtime cannot be deactivated',async()=>{
  const list=(await get('/settings/definitions/downtime-reasons')).data.items, ariza=list.find(r=>r.code==='ARIZA');
  assert.deepEqual([ariza.system_role,ariza.category],['breakdown','unplanned']);
  const update=(row,changes)=>command(`/settings/definitions/downtime-reasons/${row.id}/actions/update`,{version:row.version,code:row.code,name:row.name,category:row.category,note_required:row.note_required,active:row.active,...changes});
  fails(await update(ariza,{active:false}),'SYSTEM_DEFINITION',422);
  fails(await update(ariza,{code:'ARZ'}),'SYSTEM_DEFINITION',422);
  fails(await update(ariza,{category:'planned'}),'SYSTEM_DEFINITION',422);
  fails(await command(`/settings/definitions/downtime-reasons/${ariza.id}/actions/delete`,{version:ariza.version}),'SYSTEM_DEFINITION',422);
  ok(await update(ariza,{name:'Arıza / alarm'}));
  // Eski istemci kategori ve açıklama bayrağı göndermez: plansız, açıklama zorunlu değil.
  const created=ok(await command('/settings/definitions/downtime-reasons',{code:'PROGRAM',name:'Program bekleme'}),201).item;
  assert.deepEqual([created.category,created.note_required,created.system_role],['unplanned',false,null]);
  const planned=ok(await command('/settings/definitions/downtime-reasons',{code:'TOPLANTI',name:'Toplantı',category:'planned',note_required:true}),201).item;
  assert.deepEqual([planned.category,planned.note_required],['planned',true]);
  fails(await command('/settings/definitions/downtime-reasons',{code:'X1',name:'x',category:'sometimes'}),'INVALID_CATEGORY',400);
  // Kullanılmış neden silinmez, pasife alınır.
  const malzeme=list.find(r=>r.code==='MALZEME');
  fails(await command(`/settings/definitions/downtime-reasons/${malzeme.id}/actions/delete`,{version:malzeme.version}),'DEFINITION_IN_USE',409);
  // Açık duruşlu tezgâh pasife alınmaz; duruş kapanınca alınır.
  ok(await shop(`/machines/${cnc3.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('MALZEME')})),201);
  const machine=(await get('/settings/machines')).data.items.find(m=>m.id===cnc3.id);
  const deactivate=()=>command(`/settings/machines/${cnc3.id}/actions/update`,{version:machine.version,code:machine.code,name:machine.name,kind:machine.kind,machine_group_id:machine.machine_group_id,active:false});
  fails(await deactivate(),'MACHINE_HAS_OPEN_DOWNTIME',409);
  ok(await shop(`/machines/${cnc3.id}/actions/end-downtime`,as(operator)));
  ok(await deactivate());
  fails(await shop(`/machines/${cnc3.id}/actions/start-downtime`,as(operator,{reason_id:reasonId('MALZEME')})),'INVALID_MACHINE',422);
 });

 await t.test('OEE report (K-127): permission, filters, machines, entries on the setup machine, downtime minutes match the logs, totals add up',async()=>{
  const me=(await get('/auth/me')).data.user;
  assert.ok(me.permissions.includes('mes.oee.read'));
  fails(await get('/mes/oee',reader),'FORBIDDEN',403);
  fails(await get('/mes/oee',terminal),'FORBIDDEN',403);
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
  const shift=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
  fails(await get('/mes/oee?to='+shift(today,1)),'INVALID_FILTER',400);
  fails(await get(`/mes/oee?from=${shift(today,-100)}&to=${today}`),'PERIOD_TOO_LONG',400);
  fails(await get('/mes/oee?machine_group_id=x'),'INVALID_FILTER',400);
  const report=ok(await get('/mes/oee'));
  assert.deepEqual(report.period,{from:shift(today,-6),to:today,days:7});
  assert.deepEqual(report.daily.map(d=>d.date),Array.from({length:7},(_,i)=>shift(today,i-6)));
  // CNC-303 pasife alındı: rapora girmez.
  const codes=report.machines.map(m=>m.code);
  assert.ok(codes.includes('CNC-301')&&codes.includes('CNC-302')&&!codes.includes('CNC-303'));
  // CNC-301'deki adet kaydı (3 sağlam) ayarın tezgâhına yazılır; föyde çevrim süresi yok → ideal süreye girmez, ayrıca sayılır.
  const first=report.machines.find(m=>m.code==='CNC-301');
  assert.deepEqual([first.good_quantity,first.nonconforming_quantity,first.missing_cycle_quantity,first.quality],['3','0','3',1]);
  // Duruş dakikaları kayıtlarla aynı (rapor anı ile sorgu anı arasında en çok 1 dk fark).
  const from=new Date(Date.parse(report.period.from+'T00:00:00+03:00')).toISOString();
  for(const machine of [cnc1,cnc2]) {
   // Rapor gibi kırpar: dönem başı ve tezgâhın tanımlandığı an (testte bugün; 50 saat önceye girilen ofis kaydı bu yüzden sayılmaz) → şimdi.
   const [expected]=await rows(`SELECT COALESCE(floor(sum(x.seconds) FILTER (WHERE x.category='unplanned')/60),0)::int AS unplanned,
     COALESCE(floor(sum(x.seconds) FILTER (WHERE x.category='planned')/60),0)::int AS planned
    FROM (SELECT r.category,GREATEST(0,extract(epoch FROM LEAST(COALESCE(d.ended_at,now()),now())-GREATEST(d.started_at,CAST(:from AS timestamptz),m.created_at))) AS seconds
     FROM mes.downtime_logs d JOIN system.downtime_reasons r ON r.id=d.reason_id JOIN system.machines m ON m.id=d.machine_id
     WHERE d.machine_id=CAST(:id AS bigint)) x`,{id:machine.id,from});
   const row=report.machines.find(m=>m.id===machine.id);
   assert.ok(Math.abs(row.unplanned_downtime_minutes-expected.unplanned)<=1,`${machine.code} plansız ${row.unplanned_downtime_minutes} ~ ${expected.unplanned}`);
   assert.ok(Math.abs(row.planned_downtime_minutes-expected.planned)<=1,`${machine.code} planlı ${row.planned_downtime_minutes} ~ ${expected.planned}`);
   assert.ok(row.availability>=0&&row.availability<=1);
  }
  // Planlı / plansız ayrımı yukarıda kayıtlarla eşleşir (testteki BAKIM duruşu birkaç saniye sürdüğü için dakikada 0 görünebilir).
  // Günlük satırlar ve tezgâhlar firma toplamına eşit (yuvarlama payıyla).
  for(const key of ['planned_minutes','unplanned_downtime_minutes','planned_downtime_minutes']) {
   const byDay=report.daily.reduce((sum,d)=>sum+d[key],0), byMachine=report.machines.reduce((sum,m)=>sum+m[key],0);
   assert.ok(Math.abs(byDay-report.totals[key])<=7&&Math.abs(byMachine-report.totals[key])<=report.machines.length,key);
  }
  // Grup süzgeci.
  const group=ok(await get('/mes/oee?machine_group_id='+fiveAxis.id));
  assert.ok(group.machines.every(m=>m.machine_group_id===fiveAxis.id));
  assert.deepEqual(group.groups.map(g=>g.id),[fiveAxis.id]);
  // Yalnız okuma: komut, audit ve idempotency kaydı yok.
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE action LIKE 'mes.oee%'`))[0].n,0);
 });

 await t.test('Audit: every downtime change is recorded; no PIN in audit or idempotency records',async()=>{
  const actions=(await rows(`SELECT action,count(*)::int AS n FROM core.audit_logs WHERE entity_type='mes.downtime_logs' GROUP BY action ORDER BY action`)).map(r=>r.action);
  assert.deepEqual(actions,['mes.downtime.corrected','mes.downtime.ended','mes.downtime.recorded','mes.downtime.started']);
  const started=(await rows('SELECT count(*)::int AS n FROM mes.downtime_logs WHERE source<>\'office\''))[0].n;
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE action='mes.downtime.started'`))[0].n,started);
  const text=JSON.stringify(await rows(`SELECT after FROM core.audit_logs WHERE entity_type='mes.downtime_logs'`));
  for(const pin of Object.values(PIN)) assert.ok(!text.includes(pin));
  const stored=JSON.stringify(await rows(`SELECT response_body FROM core.idempotency_records`).catch(()=>[]));
  for(const pin of Object.values(PIN)) assert.ok(!stored.includes(pin));
 });
});
