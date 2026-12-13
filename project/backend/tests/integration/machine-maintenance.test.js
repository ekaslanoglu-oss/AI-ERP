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
import { buildMachinesRouter,addDays } from '../../src/modules/machines/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Tezgâh bakımı (K-106; admasol-erp-mes aktarımı Adım 23). Atölyedeki tezgâh kilidi shop-floor.test.js'te.
test('Maintenance: plans, breakdown and planned orders, lifecycle, machine status, permissions: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Maintenance-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'mnt-admin@example.test',fullName:'Bakım Sorumlusu',password:adminPassword});
 const origin='http://localhost:5173',secret='maintenance-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),machinesRouter:buildMachinesRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('mnt-admin@example.test',adminPassword);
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
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'}), year=today.slice(0,4);
 const planOf=async id=>(await get('/machines/maintenance-plans/'+id)).data.item;
 const orderOf=async id=>(await get('/machines/maintenance-orders/'+id)).data.item;
 const statusOf=async machine=>(await get('/machines/status')).data.items.find(m=>m.id===machine.id);
 let cnc1,cnc2,retired,oilPlan,breakdown,planned;

 await t.test('Migration: tables, permissions, foundation; calendars still planned',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['machines.maintenance-plans.read','machines.maintenance-plans.create','machines.maintenance-plans.update','machines.maintenance-orders.read',
   'machines.maintenance-orders.create','machines.maintenance-orders.start','machines.maintenance-orders.complete','machines.maintenance-orders.approve']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema='system'`)).map(r=>r.name);
  for(const name of ['maintenance_plans','maintenance_orders']) assert.ok(tables.includes(name),name);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['system.maintenance_plans','system.maintenance_orders']) assert.ok(foundation.tables.includes(table),table);
  fails(await get('/machines/calendars'),'NOT_IMPLEMENTED',501);
  fails(await get('/machines/unknown'),'NOT_FOUND',404);
 });

 await t.test('Setup: machines (one inactive)',async()=>{
  const fiveAxis=(await get('/settings/machine-groups')).data.items.find(x=>x.code==='5X');
  cnc1=ok(await command('/settings/machines',{code:'CNC-201',name:'5 eksen A',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  cnc2=ok(await command('/settings/machines',{code:'CNC-202',name:'5 eksen B',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  retired=ok(await command('/settings/machines',{code:'CNC-OLD',name:'Eski tezgâh',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  ok(await command(`/settings/machines/${retired.id}/actions/update`,{version:retired.version,code:'CNC-OLD',name:'Eski tezgâh',kind:'machine',machine_group_id:fiveAxis.id,active:false}));
  const status=ok(await get('/machines/status'));
  assert.equal(status.today,today);
  assert.deepEqual(status.items.filter(m=>m.code.startsWith('CNC-')).map(m=>[m.code,m.available,m.next_due_on]),[['CNC-201',true,null],['CNC-202',true,null]]);
 });

 await t.test('Plans: validation, inactive machine, idempotent replay, unique name per machine (also concurrent), due filters, update with version',async()=>{
  const body={machine_id:cnc1.id,name:'Yağ değişimi',interval_days:30,next_due_on:addDays(today,-2),instructions:'Hidrolik yağı ISO VG 46'};
  fails(await command('/machines/maintenance-plans',{...body,interval_days:0}),'INVALID_INTERVAL_DAYS',400);
  fails(await command('/machines/maintenance-plans',{...body,machine_id:retired.id}),'INVALID_MACHINE',422);
  fails(await command('/machines/maintenance-plans',{...body,machine_id:'999999'}),'INVALID_MACHINE',422);
  const key=randomUUID();
  const created=ok(await command('/machines/maintenance-plans',body,{key}),201);
  assert.deepEqual(ok(await command('/machines/maintenance-plans',body,{key}),201),created);
  assert.deepEqual(created,{id:created.id,version:0,next_due_on:addDays(today,-2),active:true});
  fails(await command('/machines/maintenance-plans',{...body,name:'YAĞ DEĞİŞİMİ'}),'PLAN_NAME_TAKEN',409);
  // Aynı ad başka tezgâhta serbest; eşzamanlı iki açılıştan biri kazanır.
  const results=await Promise.all([1,2].map(()=>command('/machines/maintenance-plans',{...body,machine_id:cnc2.id,next_due_on:addDays(today,20)})));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[201,409]);
  ok(await command('/machines/maintenance-plans',{machine_id:cnc2.id,name:'Kayış kontrolü',interval_days:90,next_due_on:addDays(today,5)}),201);
  oilPlan=await planOf(created.id);
  assert.deepEqual([oilPlan.machine.code,oilPlan.due_state,oilPlan.open_order,oilPlan.orders],['CNC-201','overdue',null,[]]);
  const overdue=ok(await get('/machines/maintenance-plans?due=overdue'));
  assert.deepEqual(overdue.items.map(p=>[p.machine.code,p.name]),[['CNC-201','Yağ değişimi']]);
  const soon=ok(await get('/machines/maintenance-plans?due=due_soon'));
  assert.deepEqual(soon.items.map(p=>[p.machine.code,p.name,p.due_state]),[['CNC-201','Yağ değişimi','overdue'],['CNC-202','Kayış kontrolü','due_soon']]);
  fails(await get('/machines/maintenance-plans?due=later'),'INVALID_FILTER',400);
  // Güncelleme: verilmeyen alan değişmez; eski sürüm 409.
  ok(await command(`/machines/maintenance-plans/${oilPlan.id}/actions/update`,{version:oilPlan.version,interval_days:45}));
  fails(await command(`/machines/maintenance-plans/${oilPlan.id}/actions/update`,{version:oilPlan.version,interval_days:60}),'VERSION_CONFLICT',409);
  oilPlan=await planOf(oilPlan.id);
  assert.deepEqual([oilPlan.interval_days,oilPlan.name,oilPlan.instructions,oilPlan.version],[45,'Yağ değişimi','Hidrolik yağı ISO VG 46',1]);
  assert.equal((await statusOf(cnc1)).due_state,'overdue');
 });

 await t.test('Breakdown: stops the machine at once; start, complete with work and minutes, approve; invalid transitions; concurrent start',async()=>{
  fails(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc1.id}),'INVALID_DESCRIPTION',400);
  fails(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:retired.id,description:'x'}),'INVALID_MACHINE',422);
  const key=randomUUID(), body={kind:'breakdown',machine_id:cnc1.id,description:'İş mili titreşim yapıyor'};
  const created=ok(await command('/machines/maintenance-orders',body,{key}),201);
  assert.deepEqual(ok(await command('/machines/maintenance-orders',body,{key}),201),created);
  assert.deepEqual(created,{id:created.id,number:`BKM-${year}-0001`,status:'open',version:0});
  breakdown=await orderOf(created.id);
  assert.deepEqual([breakdown.kind,breakdown.blocks_machine,breakdown.opened_by,breakdown.plan,breakdown.due_on],['breakdown',true,'Bakım Sorumlusu',null,null]);
  let status=await statusOf(cnc1);
  assert.deepEqual([status.available,status.blocking_order.number,status.active_orders],[false,`BKM-${year}-0001`,1]);
  assert.equal((await statusOf(cnc2)).available,true);
  // Açıkken onay ve tamamlama yok.
  fails(await command(`/machines/maintenance-orders/${breakdown.id}/actions/approve`,{version:0}),'INVALID_MAINTENANCE_STATUS',409);
  fails(await command(`/machines/maintenance-orders/${breakdown.id}/actions/complete`,{version:0,work_done:'x',duration_minutes:5}),'INVALID_MAINTENANCE_STATUS',409);
  // Eşzamanlı başlatma: biri kazanır.
  const starts=await Promise.all([1,2].map(()=>command(`/machines/maintenance-orders/${breakdown.id}/actions/start`,{version:0})));
  assert.deepEqual(starts.map(r=>r.res.status).sort(),[200,409]);
  breakdown=await orderOf(breakdown.id);
  assert.deepEqual([breakdown.status,breakdown.started_by,breakdown.blocks_machine],['in_progress','Bakım Sorumlusu',true]);
  fails(await command(`/machines/maintenance-orders/${breakdown.id}/actions/complete`,{version:breakdown.version,work_done:'Rulman değişti',duration_minutes:0}),'INVALID_DURATION',400);
  ok(await command(`/machines/maintenance-orders/${breakdown.id}/actions/complete`,{version:breakdown.version,work_done:'İş mili rulmanı değişti',duration_minutes:150}));
  breakdown=await orderOf(breakdown.id);
  assert.deepEqual([breakdown.status,breakdown.work_done,breakdown.duration_minutes,breakdown.blocks_machine],['completed','İş mili rulmanı değişti',150,false]);
  status=await statusOf(cnc1);
  assert.deepEqual([status.available,status.awaiting_approval],[true,1]);
  // Tamamlanan iptal edilemez; onay.
  fails(await command(`/machines/maintenance-orders/${breakdown.id}/actions/cancel`,{version:breakdown.version,reason:'Yanlış'}),'INVALID_MAINTENANCE_STATUS',409);
  ok(await command(`/machines/maintenance-orders/${breakdown.id}/actions/approve`,{version:breakdown.version}));
  breakdown=await orderOf(breakdown.id);
  assert.deepEqual([breakdown.status,breakdown.approved_by],['approved','Bakım Sorumlusu']);
  assert.equal((await statusOf(cnc1)).awaiting_approval,0);
 });

 await t.test('Planned order: from plan (machine and due date from plan), one open order per plan (also concurrent), blocks only when started, completion reschedules the plan',async()=>{
  fails(await command('/machines/maintenance-orders',{kind:'planned',plan_id:oilPlan.id,machine_id:cnc2.id}),'MACHINE_FROM_PLAN',400);
  fails(await command('/machines/maintenance-orders',{kind:'planned',plan_id:'999999'}),'INVALID_PLAN',422);
  const results=await Promise.all([1,2].map(()=>command('/machines/maintenance-orders',{kind:'planned',plan_id:oilPlan.id})));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[201,409]);
  assert.equal(results.find(r=>r.res.status===409).data.error,'PLAN_HAS_OPEN_ORDER');
  planned=await orderOf(results.find(r=>r.res.status===201).data.id);
  assert.deepEqual([planned.kind,planned.machine.code,planned.plan.name,planned.due_on,planned.description,planned.blocks_machine],
   ['planned','CNC-201','Yağ değişimi',addDays(today,-2),'Yağ değişimi',false]);
  fails(await command('/machines/maintenance-orders',{kind:'planned',plan_id:oilPlan.id}),'PLAN_HAS_OPEN_ORDER',409);
  oilPlan=await planOf(oilPlan.id);
  assert.deepEqual(oilPlan.open_order,{id:planned.id,number:planned.number,status:'open'});
  // Açık emri olan plan pasife alınamaz.
  fails(await command(`/machines/maintenance-plans/${oilPlan.id}/actions/update`,{version:oilPlan.version,active:false}),'PLAN_HAS_OPEN_ORDER',409);
  // Açık planlı bakım tezgâhı durdurmaz; başlayınca durdurur.
  assert.equal((await statusOf(cnc1)).available,true);
  ok(await command(`/machines/maintenance-orders/${planned.id}/actions/start`,{version:planned.version}));
  assert.equal((await statusOf(cnc1)).blocking_order.number,planned.number);
  planned=await orderOf(planned.id);
  ok(await command(`/machines/maintenance-orders/${planned.id}/actions/complete`,{version:planned.version,work_done:'Yağ ve filtre değişti',duration_minutes:40}));
  // Sıradaki tarih: tamamlanma günü + 45 gün (gecikmiş tarih değil).
  oilPlan=await planOf(oilPlan.id);
  assert.deepEqual([oilPlan.next_due_on,oilPlan.due_state,oilPlan.open_order,oilPlan.orders.map(o=>[o.number,o.status])],
   [addDays(today,45),'ok',null,[[planned.number,'completed']]]);
  assert.equal((await statusOf(cnc1)).available,true);
  // Yeni emir açılabilir; iptal gerekçe ister, plan tarihini değiştirmez.
  const next=ok(await command('/machines/maintenance-orders',{kind:'planned',plan_id:oilPlan.id,description:'Erken yağ kontrolü'}),201);
  fails(await command(`/machines/maintenance-orders/${next.id}/actions/cancel`,{version:next.version,reason:' '}),'REASON_REQUIRED',400);
  ok(await command(`/machines/maintenance-orders/${next.id}/actions/cancel`,{version:next.version,reason:'Bir sonraki periyotta yapılacak'}));
  const cancelled=await orderOf(next.id);
  assert.deepEqual([cancelled.status,cancelled.cancel_reason,cancelled.description],['cancelled','Bir sonraki periyotta yapılacak','Erken yağ kontrolü']);
  assert.equal((await planOf(oilPlan.id)).next_due_on,addDays(today,45));
  // Pasif plandan emir açılmaz.
  oilPlan=await planOf(oilPlan.id);
  ok(await command(`/machines/maintenance-plans/${oilPlan.id}/actions/update`,{version:oilPlan.version,active:false}));
  fails(await command('/machines/maintenance-orders',{kind:'planned',plan_id:oilPlan.id}),'PLAN_INACTIVE',422);
  assert.equal((await planOf(oilPlan.id)).due_state,null);
 });

 await t.test('Lists: filters and order (machine-stopping orders first)',async()=>{
  const open=ok(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc2.id,description:'Soğutma sıvısı pompası çalışmıyor'}),201);
  const all=ok(await get('/machines/maintenance-orders'));
  assert.equal(all.total,4);
  assert.equal(all.items[0].id,open.id);
  assert.deepEqual(ok(await get('/machines/maintenance-orders?status=active')).items.map(o=>o.id),[open.id]);
  assert.equal(ok(await get(`/machines/maintenance-orders?machine_id=${cnc1.id}&kind=planned`)).total,2);
  assert.equal(ok(await get(`/machines/maintenance-orders?plan_id=${oilPlan.id}&status=cancelled`)).total,1);
  fails(await get('/machines/maintenance-orders?status=done'),'INVALID_FILTER',400);
  fails(await get('/machines/maintenance-orders/abc'),'NOT_FOUND',404);
 });

 await t.test('Permissions: reader, technician (start/complete but not approve), no access',async()=>{
  const reader=await userWith('mnt_reader',['machines.maintenance-orders.read','machines.maintenance-plans.read']);
  assert.equal(ok(await get('/machines/maintenance-orders',reader)).total,4);
  ok(await get('/machines/status',reader));
  fails(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc1.id,description:'x'},{as:reader}),'FORBIDDEN',403);
  fails(await command('/machines/maintenance-plans',{machine_id:cnc1.id,name:'Z',interval_days:7,next_due_on:today},{as:reader}),'FORBIDDEN',403);
  const technician=await userWith('mnt_tech',['machines.maintenance-orders.read','machines.maintenance-orders.start','machines.maintenance-orders.complete']);
  const open=ok(await get('/machines/maintenance-orders?status=active')).items[0];
  ok(await command(`/machines/maintenance-orders/${open.id}/actions/start`,{version:open.version},{as:technician}));
  let current=await orderOf(open.id);
  ok(await command(`/machines/maintenance-orders/${open.id}/actions/complete`,{version:current.version,work_done:'Pompa değişti',duration_minutes:60},{as:technician}));
  current=await orderOf(open.id);
  assert.equal(current.completed_by,'mnt_tech');
  fails(await command(`/machines/maintenance-orders/${open.id}/actions/approve`,{version:current.version},{as:technician}),'FORBIDDEN',403);
  fails(await command(`/machines/maintenance-orders/${open.id}/actions/cancel`,{version:current.version,reason:'x'},{as:technician}),'FORBIDDEN',403);
  fails(await get('/machines/maintenance-plans',technician),'FORBIDDEN',403);
  const outsider=await userWith('mnt_none',['users.users.read']);
  fails(await get('/machines/status',outsider),'FORBIDDEN',403);
  fails(await get('/machines/maintenance-orders',outsider),'FORBIDDEN',403);
 });

 await t.test('Audit: order and plan actions in order; machine still deletable only when unused',async()=>{
  const actions=(await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='system.maintenance_orders' AND entity_id=:id ORDER BY id`,{id:breakdown.id}));
  assert.deepEqual(actions.map(a=>a.action),['machines.maintenance-order.breakdown-reported','machines.maintenance-order.started','machines.maintenance-order.completed','machines.maintenance-order.approved']);
  assert.deepEqual([actions[0].after.machine,actions[0].after.blocks_machine,actions[2].after.duration_minutes],['CNC-201',true,150]);
  const planActions=(await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='system.maintenance_plans' AND entity_id=:id ORDER BY id`,{id:oilPlan.id})).map(a=>a.action);
  assert.deepEqual(planActions,['machines.maintenance-plan.created','machines.maintenance-plan.updated','machines.maintenance-plan.rescheduled','machines.maintenance-plan.updated']);
  // Bakım kaydı olan tezgâh silinmez (K-056): pasife alınmalı.
  const machine=(await get('/settings/machines')).data.items.find(m=>m.id===cnc1.id);
  fails(await command(`/settings/machines/${cnc1.id}/actions/delete`,{version:machine.version}),'DEFINITION_IN_USE',409);
 });
});
