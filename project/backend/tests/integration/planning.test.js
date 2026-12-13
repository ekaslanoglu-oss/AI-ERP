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
import { buildMachinesRouter } from '../../src/modules/machines/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Planlama (Adım 25, K-108): çalışma takvimi, tezgâh çizelgesi, elle sıra, bakım düşümü, termin riski, atölyede planlanan tezgâh.
test('Planning: work calendar, machine schedule, manual sequence, maintenance, due-date risk, shop-floor planned machine: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Planning-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'planning-admin@example.test',fullName:'Planlama Sorumlusu',password:adminPassword});
 const origin='http://localhost:5173',secret='planning-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),machinesRouter:buildMachinesRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('planning-admin@example.test',adminPassword);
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
 const planOf=async id=>(await get(`/production/work-orders/${id}/plan`)).data.item;
 const planBody=(p,changes={})=>({version:p.version,first_article_required:p.first_article_required,measurement_ratio:p.measurement_ratio,
  cam_revision:p.cam_revision,cam_archive:p.cam_archive,design_archive:p.design_archive,planned_start_date:p.planned_start_date,target_date:p.target_date,
  project_manager_id:p.project_manager_id,production_manager_id:p.production_manager_id,quality_manager_id:p.quality_manager_id,planning_engineer_id:p.planning_engineer_id,
  operations:p.operations.map(op=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
   machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,sheet:op.sheet,first_piece_waived:op.first_piece_waived,
   first_articles_join:op.first_articles_join,characteristics:op.characteristics.map(({id:_id,...ch})=>ch)})),...changes});
 const schedule=async(as=cookie)=>ok(await get('/production/schedule',as));
 const calendar=async()=>ok(await get('/machines/calendars/default')).item;
 let cnc1,cnc2,lathe,woA,woB,millA,millB,other,today;

 await t.test('Migration: tables, permissions, foundation, default calendar Mon–Fri 08:00–16:00',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['machines.calendars.read','machines.calendars.update','production.schedule.read','production.schedule.update']) assert.ok(me.permissions.includes(code),code);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['system.work_calendars','system.calendar_shifts','system.calendar_exceptions','production.machine_schedules','production.schedule_slots'])
   assert.ok(foundation.tables.includes(table),table);
  const c=await calendar();
  assert.deepEqual([c.name,c.timezone,c.version,c.exceptions],['Firma takvimi','Europe/Istanbul',0,[]]);
  assert.deepEqual(c.shifts,[1,2,3,4,5].map(weekday=>({weekday,start:'08:00',end:'16:00'})));
  today=(await rows(`SELECT to_char(now() AT TIME ZONE 'Europe/Istanbul','YYYY-MM-DD') AS d`))[0].d;
 });

 await t.test('Calendar: weekly shifts (overlap, version, replay), holiday and special day, removal, audit',async()=>{
  let c=await calendar();
  const shifts=[1,2,3,4,5].flatMap(weekday=>[{weekday,start_local:'08:00',end_local:'12:00'},{weekday,start_local:'13:00',end_local:'17:00'}]);
  fails(await command('/machines/calendars/default/actions/update-week',{version:c.version,shifts:[...shifts,{weekday:1,start_local:'11:00',end_local:'14:00'}]}),'SHIFTS_OVERLAP',400);
  const key=randomUUID(), body={version:c.version,shifts};
  const first=ok(await command('/machines/calendars/default/actions/update-week',body,{key}));
  assert.deepEqual(ok(await command('/machines/calendars/default/actions/update-week',body,{key})),first);
  fails(await command('/machines/calendars/default/actions/update-week',body),'VERSION_CONFLICT',409);
  c=await calendar();
  assert.deepEqual([c.version,c.shifts.length,c.shifts[1]],[1,10,{weekday:1,start:'13:00',end:'17:00'}]);
  // Tatil ve yarım gün; aynı güne ikinci kayıt reddedilir.
  const holiday=ok(await command('/machines/calendars/default/actions/add-exception',{version:c.version,day:'2031-01-01',note:'Yılbaşı'}),201);
  fails(await command('/machines/calendars/default/actions/add-exception',{version:holiday.version,day:'2031-01-01',start_local:'08:00',end_local:'12:00'}),'CALENDAR_EXCEPTION_EXISTS',409);
  const half=ok(await command('/machines/calendars/default/actions/add-exception',{version:holiday.version,day:'2031-01-02',start_local:'08:00',end_local:'12:00',note:'Yarım gün'}),201);
  fails(await command('/machines/calendars/default/actions/add-exception',{version:half.version,day:'2031-01-03',start_local:'12:00',end_local:'08:00'}),'INVALID_SHIFT_TIME',400);
  c=await calendar();
  assert.deepEqual(c.exceptions.map(e=>[e.day,e.start,e.end,e.note]),[['2031-01-01',null,null,'Yılbaşı'],['2031-01-02','08:00','12:00','Yarım gün']]);
  ok(await command('/machines/calendars/default/actions/remove-exception',{version:c.version,exception_id:half.exception_id}));
  fails(await command('/machines/calendars/default/actions/remove-exception',{version:c.version+1,exception_id:half.exception_id}),'NOT_FOUND',404);
  c=await calendar();
  assert.deepEqual([c.version,c.exceptions.map(e=>e.day)],[4,['2031-01-01']]);
  const logs=await rows(`SELECT action FROM core.audit_logs WHERE entity_type='system.work_calendars' ORDER BY id`);
  assert.deepEqual(logs.map(l=>l.action),['system.work-calendar.week-updated','system.work-calendar.exception-added','system.work-calendar.exception-added','system.work-calendar.exception-removed']);
 });

 await t.test('Setup: three machines, two released work orders with milling steps (one due today with a long run)',async()=>{
  const groups=(await get('/settings/machine-groups')).data.items, five=groups.find(x=>x.code==='5X'), turning=groups.find(x=>x.code==='TORNA');
  cnc1=ok(await command('/settings/machines',{code:'CNC-201',name:'5 eksen A',kind:'machine',machine_group_id:five.id}),201).item;
  cnc2=ok(await command('/settings/machines',{code:'CNC-202',name:'5 eksen B',kind:'machine',machine_group_id:five.id}),201).item;
  lathe=ok(await command('/settings/machines',{code:'TRN-201',name:'Torna',kind:'machine',machine_group_id:turning.id}),201).item;
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'PLN',party:{legal_name:'Planlama Havacılık A.Ş.',tax_id:'4444444444',addresses:[{kind:'billing',address:'Örnek Cad. 4',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,
   lines:[{part_no:'PLN-1',description:'Gövde',drawing_revision:'A',quantity:'500',unit_price:'10'},{part_no:'PLN-2',description:'Kapak',drawing_revision:'A',quantity:'10',unit_price:'10'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const quote=(await get('/sales/quotes/'+created.id)).data.item;
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-PLN-1',quote_line_ids:quote.lines.map(l=>l.id)}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-PLN-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:order.lines.map(l=>({id:l.id,quote_line_id:l.quote_line_id,quantity:l.part_no==='PLN-1'?'500':'10',
    due_date:l.part_no==='PLN-1'?today:null,lot_no:'LOT-'+l.part_no,material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}))}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const lines=(await get('/sales/orders/'+order.id)).data.item.lines;
  [woA,woB]=[lines.find(l=>l.part_no==='PLN-1').work_order,lines.find(l=>l.part_no==='PLN-2').work_order];
  const types=(await get('/settings/operation-types')).data.items, milling=types.find(x=>x.name==='Frezeleme');
  for(const [wo,machine] of [[woA,cnc1.id],[woB,null]]) {
   const template=(await get(`/production/work-orders/${wo.id}/plan-template?source=method&method=in_house`)).data.item;
   const step={execution:'in_house',operation_type_id:milling.id,process_type_id:null,machine_group_id:five.id,machine_id:machine,description:'1.OP',document_no:null,
    planned_quantity:null,notes:null,sheet:{sequence_label:'1. Operasyon',cycle_minutes:'6',setup_minutes:'30',sub_operations:[]},characteristics:[]};
   const plan=await planOf(wo.id);
   ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,planBody(plan,{operations:[...template.operations.slice(0,2),step,...template.operations.slice(2)]})));
   const saved=await planOf(wo.id);
   ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:saved.version,material_ready:true}));
  }
  millA=(await planOf(woA.id)).operations[2];millB=(await planOf(woB.id)).operations[2];
  other=(await planOf(woB.id)).operations.find(op=>op.execution!=='in_house'||!op.machine_group_id&&!op.machine_id);
  assert.ok(other);
 });

 await t.test('Schedule: automatic placement (plan machine, group machine that finishes first), durations, due-date risk',async()=>{
  const s=await schedule();
  const lane=code=>s.machines.find(m=>m.code===code);
  assert.deepEqual(lane('CNC-201').items.map(i=>[i.operation_id,i.pinned,i.minutes,i.estimated]),[[millA.id,false,3030,true]]);
  // B'nin adımının tezgâhı seçilmemiş: grubunda boş olan CNC-202'ye düşer. Torna farklı grupta.
  assert.deepEqual(lane('CNC-202').items.map(i=>[i.operation_id,i.minutes]),[[millB.id,90]]);
  assert.deepEqual(lane('TRN-201').items,[]);
  // A: 500 × 6 + 30 = 3030 dk, termin bugün → gecikme riski.
  const a=s.work_orders.find(w=>w.id===woA.id), b=s.work_orders.find(w=>w.id===woB.id);
  assert.deepEqual([a.late,a.due_date,b.late],[true,today,false]);
  assert.ok(s.calendar.days.length>0 && s.calendar.days.every(d=>d.minutes>0));
  assert.equal(s.machines.every(m=>m.schedule_version===null),true);
  // Ana Sayfa panosu aynı çizelgeyi verir.
  const board=ok(await get('/production/machine-board'));
  assert.deepEqual(board.machines.map(m=>m.items.length),s.machines.map(m=>m.items.length));
 });

 await t.test('Manual sequence: replay, version lock, compatibility, moving between machines, concurrent saves, clearing',async()=>{
  const url2='/production/schedule/machines/'+cnc2.id+'/actions/save', url1='/production/schedule/machines/'+cnc1.id+'/actions/save';
  fails(await command(url2,{version:null,operation_ids:[millA.id,millA.id]}),'DUPLICATE_OPERATION',400);
  fails(await command('/production/schedule/machines/'+lathe.id+'/actions/save',{version:null,operation_ids:[millA.id]}),'MACHINE_NOT_COMPATIBLE',409);
  fails(await command(url2,{version:null,operation_ids:[other.id]}),other.execution==='in_house'?'MACHINE_NOT_COMPATIBLE':'OPERATION_NOT_SCHEDULABLE',409);
  fails(await command(url2,{version:null,operation_ids:['999999']}),'INVALID_SCHEDULE_OPERATIONS',422);
  // CNC-202: önce B, sonra A (A'nın planı CNC-201; aynı gruptaki tezgâha alınabilir).
  const key=randomUUID(), body={version:null,operation_ids:[millB.id,millA.id]};
  const saved=ok(await command(url2,body,{key}));
  assert.deepEqual(saved,{machine_id:cnc2.id,version:0});
  assert.deepEqual(ok(await command(url2,body,{key})),saved);
  fails(await command(url2,body),'VERSION_CONFLICT',409);
  let s=await schedule();
  assert.deepEqual(s.machines.find(m=>m.code==='CNC-202').items.map(i=>[i.operation_id,i.pinned,i.position]),[[millB.id,true,1],[millA.id,true,2]]);
  assert.deepEqual(s.machines.find(m=>m.code==='CNC-201').items,[]);
  // A CNC-201'e geri alınır: CNC-202 sırasından düşer, CNC-202'nin sürümü artar.
  ok(await command(url1,{version:null,operation_ids:[millA.id]}));
  s=await schedule();
  assert.deepEqual([s.machines.find(m=>m.code==='CNC-202').schedule_version,s.machines.find(m=>m.code==='CNC-202').items.map(i=>i.operation_id)],[1,[millB.id]]);
  fails(await command(url2,{version:0,operation_ids:[]}),'VERSION_CONFLICT',409);
  // Aynı sürümle eşzamanlı iki kayıt: biri kazanır.
  const results=await Promise.all([[millB.id],[]].map(ids=>command(url2,{version:1,operation_ids:ids})));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[200,409]);
  // Boş liste elle sırayı kaldırır: adım otomatik sıraya döner.
  const version=(await schedule()).machines.find(m=>m.code==='CNC-202').schedule_version;
  ok(await command(url2,{version,operation_ids:[]}));
  ok(await command(url2,{version:version+1,operation_ids:[millB.id]}));
  const logs=await rows(`SELECT after FROM core.audit_logs WHERE action='production.schedule.saved' ORDER BY id`);
  assert.deepEqual(logs[0].after,{machine:'CNC-202',sequence:[`${woB.number} / ${millB.step_no}`,`${woA.number} / ${millA.step_no}`],moved_from_other_machines:0});
  assert.equal(logs[1].after.moved_from_other_machines,1);
 });

 await t.test('Maintenance: open breakdown stops the machine in the schedule; cancelled breakdown frees it',async()=>{
  const breakdown=ok(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc1.id,description:'Fener mili sesi'}),201);
  let s=await schedule();
  const lane=s.machines.find(m=>m.code==='CNC-201');
  assert.deepEqual([lane.status,lane.blocks.map(b=>[b.kind,b.label])],['down',[['breakdown',breakdown.number]]]);
  // Elle sıradaki adım tezgâhta kalır; başlangıcı arızanın bittiği andan önce olamaz.
  assert.ok(Date.parse(lane.items[0].start)>=Date.parse(lane.blocks[0].end));
  ok(await command(`/machines/maintenance-orders/${breakdown.id}/actions/cancel`,{version:breakdown.version,reason:'Yanlış tezgâh'}));
  s=await schedule();
  assert.deepEqual(s.machines.find(m=>m.code==='CNC-201').blocks,[]);
 });

 await t.test('Shop floor: planned step shows its scheduled machine and position; scheduled machine is the planned machine for the start check',async()=>{
  const board=ok(await get('/production/shop-floor/work-orders'));
  const stepA=board.items.find(w=>w.id===woA.id).operations.find(op=>op.id===millA.id), stepB=board.items.find(w=>w.id===woB.id).operations.find(op=>op.id===millB.id);
  assert.deepEqual([stepA.schedule.machine_code,stepA.schedule.position,stepA.schedule.pinned],['CNC-201',1,true]);
  assert.deepEqual([stepB.schedule.machine_code,stepB.schedule.position],['CNC-202',1]);
  // B'nin planında tezgâh yok; elle CNC-202'ye konduğu için atölyede planlanan tezgâh CNC-202 (farklı tezgâh gerekçe ister).
  assert.equal(ok(await get('/production/shop-floor/operations/'+millB.id)).item.planned_machine_code,'CNC-202');
  assert.equal(board.items.find(w=>w.id===woB.id).operations.find(op=>op.id===other.id).schedule,null);
 });

 await t.test('Permissions: schedule reader, calendar reader, no access',async()=>{
  const reader=await userWith('plan_reader',['production.schedule.read','machines.calendars.read']);
  assert.equal((await schedule(reader)).machines.length,3);
  assert.equal(ok(await get('/machines/calendars/default',reader)).item.name,'Firma takvimi');
  fails(await command('/production/schedule/machines/'+cnc2.id+'/actions/save',{version:0,operation_ids:[]},{as:reader}),'FORBIDDEN',403);
  fails(await command('/machines/calendars/default/actions/add-exception',{version:4,day:'2031-05-01'},{as:reader}),'FORBIDDEN',403);
  const outsider=await userWith('plan_none',['production.work-orders.read']);
  fails(await get('/production/schedule',outsider),'FORBIDDEN',403);
  fails(await get('/machines/calendars/default',outsider),'FORBIDDEN',403);
  assert.equal((await get('/production/machine-board',outsider)).res.status,200);
 });
});
