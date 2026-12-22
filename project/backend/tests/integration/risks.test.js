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
import { buildQualityRouter } from '../../src/modules/quality/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Risk ve fırsat kaydı (K-124): puan ve seviye, gözden geçirme aralığı, gözden geçirme geçmişi, önlemler, önlemden DÖF, kapanış, YGG özeti.
test('Risks: scoring, review schedule, immutable review history, actions, CAPA from action, close, YGG summary: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Risk-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'risk-admin@example.test',fullName:'Kalite Müdürü',password:adminPassword});
 const origin='http://localhost:5173',secret='risk-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),qualityRouter:buildQualityRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('risk-admin@example.test',adminPassword);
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
 const riskOf=async id=>ok(await get('/quality/risks/'+id)).item;
 const act=(id,name,body,options)=>command(`/quality/risks/${id}/actions/${name}`,body,options);
 const istanbul=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
 // Gün + ay (PostgreSQL make_interval ile aynı: ay sonu taşmaz).
 const plusMonths=async(day,months)=>(await rows(`SELECT (CAST(:day AS date)+make_interval(months=>CAST(:months AS int)))::date::text AS d`,{day,months}))[0].d;
 let me,owner,other,inactive,reader,manager,cmm,supplier,chance;

 await t.test('Migration: tables, permissions, foundation; CAPA source constraint includes risk actions',async()=>{
  me=(await get('/auth/me')).data.user;
  for(const code of ['read','manage','close']) assert.ok(me.permissions.includes('quality.risks.'+code),code);
  for(const table of ['quality.risks','quality.risk_reviews','quality.risk_actions']) assert.equal((await rows(`SELECT to_regclass(:table)::text AS t`,{table}))[0].t,table);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(['quality.risks','quality.risk_reviews','quality.risk_actions'].every(x=>foundation.tables.includes(x)));
  await assert.rejects(rows(`INSERT INTO quality.corrective_actions(number,source_type,method,title,owner_user_id) VALUES('X-1','risk','8d','x',CAST(:me AS bigint)) RETURNING id`,{me:me.id}),
   /corrective_actions_source/);
  const titles=(await get('/users/job-titles')).data.items;
  owner=ok(await command('/users/staff',{full_name:'Burak Kalite',employee_no:'R-1',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id}),201).item;
  other=ok(await command('/users/staff',{full_name:'Ayşe Üretim',employee_no:'R-2',job_title_id:titles.find(x=>x.name==='Üretim müdürü').id}),201).item;
  inactive=ok(await command('/users/staff',{full_name:'Ayrılan Kişi',employee_no:'R-3',job_title_id:titles.find(x=>x.name==='Operatör').id}),201).item;
  await rows(`UPDATE system.staff SET active=false WHERE id=CAST(:id AS bigint) RETURNING id`,{id:inactive.id});
  reader=await userWith('risk_reader',['quality.risks.read']);
  manager=await userWith('risk_manager',['quality.risks.read','quality.risks.manage']);
  assert.deepEqual(ok(await get('/quality/risks')).items,[]);
 });

 await t.test('Create: validation, inactive owner, idempotent replay, short response, level decides the first review date',async()=>{
  const body={kind:'risk',category:'equipment',title:'Tek CMM bozulursa ölçüm durur',description:'Yedek ölçüm imkânı yok.',owner_staff_id:owner.id,likelihood:4,impact:5};
  fails(await command('/quality/risks',{...body,likelihood:6}),'INVALID_SCORE',400);
  fails(await command('/quality/risks',{...body,residual_likelihood:2}),'RESIDUAL_INCOMPLETE',400);
  fails(await command('/quality/risks',{...body,owner_staff_id:inactive.id}),'RISK_OWNER_NOT_ACTIVE',422);
  assert.equal((await command('/quality/risks',body,{as:reader})).res.status,403);
  const key=randomUUID();
  const created=ok(await command('/quality/risks',body,{key,as:manager}),201);
  assert.deepEqual(ok(await command('/quality/risks',body,{key,as:manager}),201),created);
  assert.deepEqual(Object.keys(created.item).sort(),['id','number','review_due','status','version']);
  assert.match(created.item.number,/^RSK-20[0-9]{2}-0001$/);
  cmm=await riskOf(created.item.id);
  // 4 × 5 = 20 → yüksek → 3 ay.
  assert.deepEqual([cmm.initial,cmm.residual,cmm.level,cmm.score,cmm.review.due,cmm.review.overdue,cmm.owner.name],
   [{likelihood:4,impact:5,score:20,level:'high'},null,'high',20,await plusMonths(istanbul(0),3),false,'Burak Kalite']);
  // Önlem sonrası puanla açılan: geçerli seviye önlem sonrası puandan (3 × 3 = 9 → orta → 6 ay).
  supplier=ok(await command('/quality/risks',{kind:'risk',category:'supplier',title:'Tek alüminyum tedarikçisi',owner_staff_id:other.id,likelihood:3,impact:4,
   residual_likelihood:3,residual_impact:3}),201).item;
  supplier=await riskOf(supplier.id);
  assert.deepEqual([supplier.initial.level,supplier.residual.score,supplier.level,supplier.review.due],['medium',9,'medium',await plusMonths(istanbul(0),6)]);
  // Fırsat, düşük puan → 12 ay.
  chance=ok(await command('/quality/risks',{kind:'opportunity',category:'customer',title:'5 eksen tezgâhla yeni müşteri',owner_staff_id:other.id,likelihood:2,impact:3}),201).item;
  chance=await riskOf(chance.id);
  assert.deepEqual([chance.kind,chance.level,chance.review.due],['opportunity','low',await plusMonths(istanbul(0),12)]);
  // Liste: geçerli puana göre sıralı; süzgeçler.
  assert.deepEqual(ok(await get('/quality/risks',reader)).items.map(x=>x.number),[cmm.number,supplier.number,chance.number]);
  assert.deepEqual(ok(await get('/quality/risks?level=high')).items.map(x=>x.id),[cmm.id]);
  assert.deepEqual(ok(await get('/quality/risks?kind=opportunity&category=customer')).items.map(x=>x.id),[chance.id]);
  assert.equal(ok(await get('/quality/risks/staff',reader)).items.some(x=>x.id===inactive.id),false);
 });

 await t.test('Update: info only, version lock; review: future refused, scores and next date change, history is immutable; overdue review warning',async()=>{
  fails(await act(cmm.id,'update',{version:cmm.version,kind:'risk',category:'equipment',title:'x',owner_staff_id:owner.id,likelihood:1}),'UNKNOWN_FIELD',400);
  fails(await act(cmm.id,'update',{version:cmm.version+1,kind:'risk',category:'equipment',title:'x',owner_staff_id:owner.id}),'VERSION_CONFLICT',409);
  ok(await act(cmm.id,'update',{version:cmm.version,kind:'risk',category:'equipment',title:'Tek CMM tezgâhı arızası',description:null,owner_staff_id:other.id}));
  cmm=await riskOf(cmm.id);
  assert.deepEqual([cmm.title,cmm.description,cmm.owner.name,cmm.score],['Tek CMM tezgâhı arızası',null,'Ayşe Üretim',20]);
  const review={version:cmm.version,likelihood:4,impact:5,residual_likelihood:2,residual_impact:3,note:'Yedek CMM için anlaşma yapıldı.'};
  fails(await act(cmm.id,'review',{...review,reviewed_on:istanbul(1)}),'REVIEWED_IN_FUTURE',422);
  assert.equal((await act(cmm.id,'review',{...review,reviewed_on:istanbul(0)},{as:reader})).res.status,403);
  ok(await act(cmm.id,'review',{...review,reviewed_on:istanbul(-10)},{as:manager}));
  cmm=await riskOf(cmm.id);
  // Önlem sonrası 2 × 3 = 6 → düşük → gözden geçirme günü + 12 ay.
  assert.deepEqual([cmm.residual.score,cmm.level,cmm.review.last_on,cmm.review.due,cmm.reviews.length,cmm.reviews[0].note,cmm.reviews[0].created_by],
   [6,'low',istanbul(-10),await plusMonths(istanbul(-10),12),1,'Yedek CMM için anlaşma yapıldı.','risk_manager']);
  await assert.rejects(rows(`UPDATE quality.risk_reviews SET note='x' RETURNING id`),/değiştirilemez/);
  await assert.rejects(rows(`DELETE FROM quality.risk_reviews RETURNING id`),/değiştirilemez/);
  // Gözden geçirme günü geçmiş kayıt uyarı verir.
  await rows(`UPDATE quality.risks SET review_due=CAST(:d AS date) WHERE id=CAST(:id AS bigint) RETURNING id`,{d:istanbul(-1),id:supplier.id});
  supplier=await riskOf(supplier.id);
  assert.equal(supplier.review.overdue,true);
  assert.deepEqual(ok(await get('/quality/risks?attention=review_overdue')).items.map(x=>x.id),[supplier.id]);
  assert.equal(ok(await get('/quality/risks/summary')).summary.review_overdue,1);
 });

 let backup,training,late;
 await t.test('Actions: owner must be active, concurrent entry, edit, overdue, complete with note; close blocked while open',async()=>{
  const add=(body,options)=>act(supplier.id,'add-action',{version:supplier.version,...body},options);
  fails(await add({description:'İkinci tedarikçi',owner_staff_id:inactive.id,due_date:istanbul(30)}),'ACTION_OWNER_NOT_ACTIVE',422);
  ok(await add({description:'İkinci tedarikçiyi onaylı listeye al',owner_staff_id:owner.id,due_date:istanbul(60)},{as:manager}),201);
  supplier=await riskOf(supplier.id);
  const [a,b]=await Promise.all([add({description:'Emniyet stoğu tut',owner_staff_id:other.id,due_date:istanbul(20)}),add({description:'Emniyet stoğu tut',owner_staff_id:other.id,due_date:istanbul(20)})]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  supplier=await riskOf(supplier.id);
  ok(await add({description:'Tedarikçiyle çerçeve sözleşme',owner_staff_id:other.id,due_date:istanbul(-2)}),201);
  supplier=await riskOf(supplier.id);
  [backup,training,late]=supplier.actions;
  assert.deepEqual(supplier.actions.map(x=>[x.sequence,x.owner.name,x.overdue]),[[1,'Burak Kalite',false],[2,'Ayşe Üretim',false],[3,'Ayşe Üretim',true]]);
  assert.deepEqual(supplier.actions_summary,{total:3,open:3,overdue:1});
  assert.deepEqual(ok(await get('/quality/risks?attention=action_overdue')).items.map(x=>x.id),[supplier.id]);
  ok(await act(supplier.id,'update-action',{version:supplier.version,action_id:late.id,description:'Çerçeve sözleşme imzalansın',owner_staff_id:owner.id,due_date:istanbul(10)}));
  supplier=await riskOf(supplier.id);
  assert.deepEqual([supplier.actions[2].description,supplier.actions[2].overdue],['Çerçeve sözleşme imzalansın',false]);
  fails(await act(supplier.id,'close',{version:supplier.version,reason:'x'}),'ACTIONS_OPEN',422);
  ok(await act(supplier.id,'complete-action',{version:supplier.version,action_id:training.id,note:'2 aylık stok rafta'}));
  supplier=await riskOf(supplier.id);
  assert.deepEqual([supplier.actions[1].status,supplier.actions[1].done.note],['done','2 aylık stok rafta']);
  fails(await act(supplier.id,'complete-action',{version:supplier.version,action_id:training.id,note:'x'}),'ACTION_DONE',409);
  assert.equal((await act(supplier.id,'close',{version:supplier.version,reason:'x'},{as:manager})).res.status,403);
 });

 await t.test('CAPA from action: one per action, closing it completes the action; YGG figures include the risk summary',async()=>{
  const open=(actionId,title)=>command('/quality/corrective-actions',{risk_action_id:actionId,title,owner_user_id:me.id});
  fails(await open(training.id,'x'),'ACTION_DONE',409);
  fails(await open('999999','x'),'ACTION_NOT_FOUND',422);
  const [a,b]=await Promise.all([open(backup.id,'İkinci tedarikçi onayı'),open(backup.id,'İkinci tedarikçi onayı')]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  let capa=(a.res.status===201?a:b).data.item;
  assert.deepEqual([capa.source_type,capa.risk_action.risk.number,capa.risk_action.sequence,capa.steps.find(s=>s.code==='D2').content],
   ['risk',supplier.number,1,'İkinci tedarikçiyi onaylı listeye al']);
  assert.equal(ok(await get('/quality/corrective-actions?q='+supplier.number)).items[0].id,capa.id);
  supplier=await riskOf(supplier.id);
  fails(await act(supplier.id,'complete-action',{version:supplier.version,action_id:backup.id,note:'x'}),'ACTION_HAS_CAPA',409);
  for(const s of capa.steps) capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/save-step`,{version:capa.version,code:s.code,content:s.code+' içeriği',completed:true})).item;
  capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/verify-effectiveness`,{version:capa.version,result:'effective',note:'Tedarikçi onaylandı'})).item;
  const before=supplier.version;
  capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/close`,{version:capa.version,note:null})).item;
  assert.equal(capa.risk_action.status,'done');
  supplier=await riskOf(supplier.id);
  assert.deepEqual([supplier.actions[0].status,supplier.actions[0].done.note,supplier.version],['done',`DÖF ${capa.number} kapandı.`,before+1]);
  // YGG rakamlarında risk özeti (etkin kayıtlar; fırsat ayrı sayılır).
  const review=ok(await command('/quality/management-reviews',{period_from:istanbul(-30),period_to:istanbul(0),planned_on:istanbul(3),participant_staff_ids:[owner.id]}),201).item;
  const figures=ok(await get('/quality/management-reviews/'+review.id)).item.figures.risks;
  assert.deepEqual(figures,{active:3,high:0,medium:1,low:1,opportunities:1,review_overdue:1,actions_open:1,actions_overdue:0});
 });

 await t.test('Close: reason required, all actions done; closed risk is read-only; audit trail',async()=>{
  supplier=await riskOf(supplier.id);
  ok(await act(supplier.id,'complete-action',{version:supplier.version,action_id:late.id,note:'Sözleşme imzalandı'}));
  supplier=await riskOf(supplier.id);
  fails(await act(supplier.id,'close',{version:supplier.version,reason:' '}),'INVALID_CLOSE_REASON',400);
  ok(await act(supplier.id,'close',{version:supplier.version,reason:'İkinci tedarikçi onaylandı, risk kalmadı'}));
  supplier=await riskOf(supplier.id);
  assert.deepEqual([supplier.status,supplier.closed.reason,supplier.review.overdue],['closed','İkinci tedarikçi onaylandı, risk kalmadı',false]);
  fails(await act(supplier.id,'review',{version:supplier.version,reviewed_on:istanbul(0),likelihood:1,impact:1,note:'x'}),'RISK_CLOSED',409);
  assert.deepEqual(ok(await get('/quality/risks')).items.map(x=>x.id),[cmm.id,chance.id]);
  assert.equal(ok(await get('/quality/risks?status=closed')).items[0].id,supplier.id);
  assert.equal(ok(await get('/quality/risks/summary')).summary.active,2);
  const trail=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='quality.risks' AND entity_id=:id ORDER BY id`,{id:supplier.id})).map(x=>x.action);
  assert.deepEqual(trail,['quality.risk.created','quality.risk.action-added','quality.risk.action-added','quality.risk.action-added','quality.risk.action-updated',
   'quality.risk.action-completed','quality.risk.action-completed','quality.risk.action-completed','quality.risk.closed']);
  assert.equal((await get('/quality/suspect-material')).res.status,501);
 });
});
