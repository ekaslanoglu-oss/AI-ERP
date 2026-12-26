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
// Sistem ayarları (K-139): yedi ayarın etkisi, izin, sınır, sürüm çakışması, tekrar istek, audit.
test('App settings: every limit takes effect, permission, bounds, conflicts, replay: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Settings-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'settings-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='settings-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('settings-admin@example.test',adminPassword);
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
 const istanbul=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
 const S='/settings/settings', U=S+'/actions/update';
 const current=async key=>ok(await get(S)).items.find(x=>x.key===key);
 const set=async(key,value)=>ok(await command(U,{items:[{key,value,version:(await current(key)).version}]}));
 const DEFAULTS={work_order_due_days:7,maintenance_due_days:7,calibration_due_days:7,supplier_document_days:30,skill_due_days:30,training_due_days:30,training_evaluation_days:30,audit_due_days:30,complaint_response_days:7,complaint_due_days:3,critical_measure_interval:5,staff_pin_attempts:5};
 const alerts=async type=>ok(await get('/notifications/notifications')).items.filter(x=>x.type===type).length;

 await t.test('Migration, defaults and permissions',async()=>{
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('core.settings'));
  const {items}=ok(await get(S));
  assert.deepEqual(Object.fromEntries(items.map(x=>[x.key,x.value])),DEFAULTS);
  assert.ok(items.every(x=>x.version===0&&x.updated_at===null&&x.min<=x.default&&x.default<=x.max));
  const reader=await userWith('settings_reader',['settings.settings.read']),other=await userWith('settings_other',['users.staff.read']);
  const body={items:[{key:'skill_due_days',value:10,version:0}]};
  ok(await get(S,reader.cookie));fails(await command(U,body,{as:reader.cookie}),'FORBIDDEN',403);
  fails(await get(S,other.cookie),'FORBIDDEN',403);fails(await get(S,null),'SESSION_REQUIRED',401);
  assert.equal((await rows('SELECT count(*)::int AS n FROM core.settings'))[0].n,0);
 });

 await t.test('Input bounds: unknown key, repeated key, out of range, not a whole number; nothing is saved',async()=>{
  const item=(patch={})=>({key:'work_order_due_days',value:10,version:0,...patch});
  for(const items of [[],[item({key:'toString'})],[item({key:'yok'})],[item(),item()],'x']) fails(await command(U,{items}),'INVALID_SETTINGS',400);
  for(const value of [0,91,7.5,'10',null]) fails(await command(U,{items:[item({value})]}),'INVALID_SETTING_VALUE',400);
  for(const value of [2,9]) fails(await command(U,{items:[item({key:'staff_pin_attempts',value})]}),'INVALID_SETTING_VALUE',400);
  fails(await request(U,{method:'POST',body:{items:[item()]},cookie}),'IDEMPOTENCY_KEY_REQUIRED',400);
  // Biri geçersizse hiçbiri yazılmaz (sürüm çakışması da bütün isteği geri alır).
  fails(await command(U,{items:[item(),item({key:'skill_due_days',version:3})]}),'VERSION_CONFLICT',409);
  assert.equal((await rows('SELECT count(*)::int AS n FROM core.settings'))[0].n,0);
 });

 await t.test('Save: audit before/after, same request once, stale version and simultaneous saves rejected, unchanged value writes nothing',async()=>{
  const key=randomUUID(),body={items:[{key:'audit_due_days',value:45,version:0}]};
  const first=ok(await command(U,body,{key})),again=await command(U,body,{key});
  assert.deepEqual(ok(again),first);assert.equal(again.res.headers.get('idempotency-replayed'),'true');
  const saved=await current('audit_due_days');assert.deepEqual([saved.value,saved.version,saved.updated_by],[45,1,'Kalite Yöneticisi']);
  const audit=()=>rows(`SELECT entity_id,before,after FROM core.audit_logs WHERE action='settings.setting.updated' ORDER BY id`);
  assert.deepEqual(await audit(),[{entity_id:'audit_due_days',before:{value:30},after:{value:45}}]);
  fails(await command(U,body),'VERSION_CONFLICT',409);
  ok(await command(U,{items:[{key:'audit_due_days',value:45,version:1}]}));assert.equal((await audit()).length,1);
  for(const [version,name] of [[0,'skill_due_days'],[1,'audit_due_days']]) {
   const results=await Promise.all([20,21].map(value=>command(U,{items:[{key:name,value,version}]})));
   assert.deepEqual(results.map(x=>x.res.status).sort(),[200,409]);assert.equal(results.find(x=>x.res.status===409).data.error,'VERSION_CONFLICT');
  }
  await set('audit_due_days',30);await set('skill_due_days',30);
 });

 await t.test('Maintenance, calibration, supplier documents, skills and audits follow their own setting',async()=>{
  const group=ok(await command('/settings/machine-groups',{code:'TST',name:'Test grubu'}),201).item;
  const machine=ok(await command('/settings/machines',{code:'CNC-1',name:'Tezgâh',kind:'machine',machine_group_id:group.id}),201).item;
  const job=(await get('/users/job-titles')).data.items[0],staff=ok(await command('/users/staff',{full_name:'Deneme Kişi',job_title_id:job.id}),201).item;
  // Bakım: 12 gün sonra.
  ok(await command('/machines/maintenance-plans',{machine_id:machine.id,name:'Yağ',interval_days:30,next_due_on:istanbul(12),instructions:null}),201);
  const plans=async()=>[ok(await get('/machines/maintenance-plans')).items[0].due_state,ok(await get('/machines/maintenance-plans?due=due_soon')).items.length,
   ok(await get('/machines/status')).items[0].due_state];
  assert.deepEqual(await plans(),['ok',0,'ok']);await set('maintenance_due_days',12);assert.deepEqual(await plans(),['due_soon',1,'due_soon']);
  // Kalibrasyon: 12 gün sonra; bakım ayarı bunu etkilemez.
  let mic=ok(await command('/stock/instruments',{code:'MKR-1',name:'Mikrometre'}),201).item;
  mic=ok(await command(`/stock/instruments/${mic.id}/actions/calibrate`,{version:mic.version,calibrated_on:istanbul(-1),valid_until:istanbul(12),result:'pass',certificate_no:'K-1'}),201).item;
  const calibration=async()=>[ok(await get('/stock/instruments/'+mic.id)).item.calibration_state,ok(await get('/stock/instruments?state=due')).items.length,await alerts('calibration')];
  assert.deepEqual(await calibration(),['valid',0,0]);await set('calibration_due_days',12);assert.deepEqual(await calibration(),['due_soon',1,1]);
  // Tedarikçi belgesi ve proses onayı: 40 gün sonra.
  const coating=(await get('/settings/process-types')).data.items.find(x=>x.name==='Kaplama');
  const supplier=ok(await command('/purchasing/suppliers',{party:{legal_name:'Örnek Kaplama Ltd.'},process_type_ids:[coating.id]}),201).item;
  ok(await command(`/purchasing/suppliers/${supplier.id}/certificates`,{kind:'as9100',document_no:'C-1',valid_until:istanbul(40)}),201);
  const approval=ok(await command('/purchasing/supplier-approvals',{supplier_id:supplier.id,process_type_id:coating.id,document_no:'N-1',issuer:'PRI',valid_from:istanbul(-1),valid_until:istanbul(40),notes:null}),201);
  ok(await command(`/purchasing/supplier-approvals/${approval.id}/actions/approve`,{version:approval.version}));
  const documents=async()=>{const card=ok(await get('/purchasing/suppliers/'+supplier.id)).item,[row]=ok(await get('/purchasing/suppliers')).items;
   return [card.certificates[0].state,card.process_types[0].approval.state,row.certificate_summary.expiring,row.process_types[0].approval.state,
    ok(await get('/purchasing/supplier-approvals')).items[0].state,ok(await get('/purchasing/supplier-approvals/'+approval.id)).item.state,await alerts('supplier_certificate'),await alerts('supplier_approval')];};
  assert.deepEqual(await documents(),['valid','approved',0,'approved','valid','valid',0,0]);
  await set('supplier_document_days',40);assert.deepEqual(await documents(),['expiring','expiring',1,'expiring','expiring','expiring',1,1]);
  // Yetkinlik: 40 gün sonra.
  ok(await command('/users/skills',{staff_id:staff.id,machine_group_id:group.id,level:'qualified',valid_until:istanbul(40)}),201);
  const skills=async()=>[ok(await get('/users/skills')).items[0].state,ok(await get('/users/skills?state=expiring')).items.length];
  assert.deepEqual(await skills(),['valid',0]);await set('skill_due_days',40);assert.deepEqual(await skills(),['expiring',1]);
  // Denetim: 40 gün sonra.
  ok(await command('/quality/audits',{audit_type:'internal',organization:null,department:'quality',scope:'Kayıtlar',clauses:null,planned_on:istanbul(40),auditor_staff_id:staff.id,auditor_name:null}),201);
  const attention=async()=>ok(await get('/quality/audits?status=attention')).total;
  assert.equal(await attention(),0);await set('audit_due_days',40);assert.equal(await attention(),1);
  await set('audit_due_days',39);assert.equal(await attention(),0);
 });
});
