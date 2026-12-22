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
// Yönetim gözden geçirmesi (K-123): plan → yapıldı (rakamlar dondurulur) → kararlar (notla ya da DÖF ile) → kapanış.
test('Management reviews: plan, live and frozen figures, comments, decisions, CAPA from decision, close: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Review-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'mr-admin@example.test',fullName:'Genel Müdür',password:adminPassword});
 const origin='http://localhost:5173',secret='mr-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('mr-admin@example.test',adminPassword);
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
 const reviewOf=async id=>ok(await get('/quality/management-reviews/'+id)).item;
 const act=(id,name,body,options)=>command(`/quality/management-reviews/${id}/actions/${name}`,body,options);
 const istanbul=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
 const period={period_from:istanbul(-30),period_to:istanbul(0)};
 // Dönem içinde yapılmış iç denetim + bulgular (rakamlar için).
 async function performedAudit(kinds) {
  let audit=ok(await command('/quality/audits',{audit_type:'internal',scope:'Rakam denetimi',planned_on:istanbul(-1),auditor_name:'Denetçi'}),201).item;
  audit=ok(await command(`/quality/audits/${audit.id}/actions/perform`,{version:audit.version,performed_on:istanbul(-1)})).item;
  for(const kind of kinds) audit=ok(await command(`/quality/audits/${audit.id}/actions/record-finding`,{version:audit.version,kind,description:kind+' bulgu'}),201).item;
  return audit;
 }
 let me,manager,quality,inactive,reader,recorder,review,other;

 await t.test('Migration: tables, permissions, foundation; CAPA source constraint includes YGG decisions',async()=>{
  me=(await get('/auth/me')).data.user;
  for(const code of ['read','create','record','close']) assert.ok(me.permissions.includes('quality.management-reviews.'+code),code);
  for(const table of ['quality.management_reviews','quality.management_review_participants','quality.management_review_actions'])
   assert.equal((await rows(`SELECT to_regclass(:table)::text AS t`,{table}))[0].t,table);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(['quality.management_reviews','quality.management_review_participants','quality.management_review_actions'].every(x=>foundation.tables.includes(x)));
  assert.deepEqual(ok(await get('/quality/management-reviews')).items,[]);
  await assert.rejects(rows(`INSERT INTO quality.corrective_actions(number,source_type,method,title,owner_user_id) VALUES('X-1','management_review','8d','x',CAST(:me AS bigint)) RETURNING id`,{me:me.id}),
   /corrective_actions_source/);
  const titles=(await get('/users/job-titles')).data.items;
  manager=ok(await command('/users/staff',{full_name:'Ayşe Yönetici',employee_no:'Y-1',job_title_id:titles.find(x=>x.name==='Üretim müdürü').id}),201).item;
  quality=ok(await command('/users/staff',{full_name:'Burak Kalite',employee_no:'Y-2',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id}),201).item;
  inactive=ok(await command('/users/staff',{full_name:'Ayrılan Kişi',employee_no:'Y-3',job_title_id:titles.find(x=>x.name==='Operatör').id}),201).item;
  await rows(`UPDATE system.staff SET active=false WHERE id=CAST(:id AS bigint) RETURNING id`,{id:inactive.id});
  reader=await userWith('review_reader',['quality.management-reviews.read']);
  recorder=await userWith('review_recorder',['quality.management-reviews.read','quality.management-reviews.record']);
 });

 await t.test('Plan: validation, inactive participant, idempotent replay, short response, update, cancel, permissions',async()=>{
  const body={...period,planned_on:istanbul(5),agenda:'Yıllık YGG',participant_staff_ids:[manager.id]};
  fails(await command('/quality/management-reviews',{...body,participant_staff_ids:[]}),'PARTICIPANTS_REQUIRED',400);
  fails(await command('/quality/management-reviews',{...body,period_from:istanbul(1)}),'INVALID_PERIOD',400);
  fails(await command('/quality/management-reviews',{...body,participant_staff_ids:[manager.id,inactive.id]}),'PARTICIPANT_NOT_ACTIVE',422);
  assert.equal((await command('/quality/management-reviews',body,{as:reader})).res.status,403);
  assert.equal((await command('/quality/management-reviews',body,{as:recorder})).res.status,403);
  const key=randomUUID();
  const created=ok(await command('/quality/management-reviews',body,{key}),201);
  assert.deepEqual(ok(await command('/quality/management-reviews',body,{key}),201),created);
  assert.deepEqual(Object.keys(created.item).sort(),['id','number','status','version']);
  assert.match(created.item.number,/^YGG-20[0-9]{2}-0001$/);
  review=await reviewOf(created.item.id);
  assert.deepEqual([review.status,review.period,review.agenda,review.participants.map(p=>p.name),review.actions,review.figures_live],
   ['planned',{from:period.period_from,to:period.period_to},'Yıllık YGG',['Ayşe Yönetici'],[],true]);
  assert.equal(ok(await get('/quality/management-reviews/staff',reader)).items.some(x=>x.id===inactive.id),false);
  fails(await act(review.id,'update',{...body,version:review.version+1}),'VERSION_CONFLICT',409);
  ok(await act(review.id,'update',{...body,version:review.version,participant_staff_ids:[manager.id,quality.id],agenda:null}));
  review=await reviewOf(review.id);
  assert.deepEqual([review.version,review.agenda,review.participants.map(p=>p.name)],[1,null,['Ayşe Yönetici','Burak Kalite']]);
  other=ok(await command('/quality/management-reviews',{...body,planned_on:istanbul(40)}),201).item;
  ok(await act(other.id,'cancel',{version:other.version,reason:'Tarih değişti'}));
  fails(await act(other.id,'hold',{version:other.version+1,held_on:istanbul(0)}),'REVIEW_NOT_PLANNED',409);
  assert.deepEqual(ok(await get('/quality/management-reviews',reader)).items.map(x=>x.id),[review.id]);
  assert.equal(ok(await get('/quality/management-reviews?status=cancelled')).items[0].cancelled.reason,'Tarih değişti');
 });

 let auditInPeriod;
 await t.test('Figures: live while planned (audits, CAPA, zero sales/supplier counts); comments saved before the meeting',async()=>{
  auditInPeriod=await performedAudit(['major','minor','observation']);
  review=await reviewOf(review.id);
  const f=review.figures;
  assert.deepEqual([f.audits.performed,f.audits.by_type,f.audits.findings,f.audits.open_findings_now],[1,{internal:1},{major:1,minor:1,observation:1},3]);
  assert.deepEqual(f.nonconformities,{total:0,quantity:'0',open_now:0,by_source:{},by_disposition:{}});
  assert.deepEqual(f.delivery,{shipped:0,on_time:0,late:0,no_due_date:0,on_time_rate:null});
  assert.deepEqual([f.returns.count,f.customer_inspections.inspected,f.suppliers.evaluated,f.suppliers.average_score],[0,0,0,null]);
  assert.deepEqual([f.corrective_actions.opened,f.previous_actions.open],[0,0]);
  fails(await act(review.id,'save-comments',{version:review.version,comments:{weather:'x'}}),'INVALID_COMMENTS',400);
  ok(await act(review.id,'save-comments',{version:review.version,comments:{audits:'Kalibrasyon bulgusu önemli.',risks:'  '}},{as:recorder}));
  review=await reviewOf(review.id);
  assert.deepEqual(review.comments,{audits:'Kalibrasyon bulgusu önemli.'});
 });

 await t.test('Held: no decisions before, future date refused, figures frozen at that moment, plan locked',async()=>{
  fails(await act(review.id,'add-action',{version:review.version,kind:'other',description:'x',owner_staff_id:manager.id,due_date:istanbul(10)}),'REVIEW_NOT_HELD',409);
  fails(await act(review.id,'hold',{version:review.version,held_on:istanbul(2)}),'HELD_IN_FUTURE',422);
  fails(await act(review.id,'hold',{version:review.version,held_on:istanbul(0),participant_staff_ids:[inactive.id]}),'PARTICIPANT_NOT_ACTIVE',422);
  ok(await act(review.id,'hold',{version:review.version,held_on:istanbul(0),summary:'Sistem etkin.',participant_staff_ids:[manager.id]},{as:recorder}));
  review=await reviewOf(review.id);
  assert.deepEqual([review.status,review.held.on,review.held.summary,review.held.by,review.figures_live,review.participants.length],
   ['held',istanbul(0),'Sistem etkin.','review_recorder',false,1]);
  // Toplantıdan sonra yapılan denetim dondurulmuş rakamı değiştirmez.
  await performedAudit(['major']);
  review=await reviewOf(review.id);
  assert.deepEqual([review.figures.audits.performed,review.figures.audits.findings.major],[1,1]);
  fails(await act(review.id,'update',{...period,version:review.version,planned_on:istanbul(1),participant_staff_ids:[manager.id]}),'REVIEW_NOT_PLANNED',409);
  fails(await act(review.id,'cancel',{version:review.version,reason:'x'}),'REVIEW_NOT_PLANNED',409);
  // Yorumlar kapanana kadar yazılır.
  ok(await act(review.id,'save-comments',{version:review.version,comments:{...review.comments,resources:'CMM kapasitesi yetersiz.'}}));
  review=await reviewOf(review.id);
  assert.deepEqual(Object.keys(review.comments).sort(),['audits','resources']);
 });

 let training,cmm,late;
 await t.test('Decisions: owner must be active staff, concurrent entry, edit, overdue warning, complete with note, close blocked while open',async()=>{
  const add=(body,options)=>act(review.id,'add-action',{version:review.version,...body},options);
  fails(await add({kind:'resource',description:'Yeni CMM',owner_staff_id:inactive.id,due_date:istanbul(60)}),'ACTION_OWNER_NOT_ACTIVE',422);
  fails(await add({kind:'wish',description:'x',owner_staff_id:manager.id,due_date:istanbul(60)}),'INVALID_ACTION_KIND',400);
  ok(await add({kind:'improvement',description:'Operatörlere ölçü eğitimi',owner_staff_id:quality.id,due_date:istanbul(30)},{as:recorder}),201);
  review=await reviewOf(review.id);
  const [a,b]=await Promise.all([
   add({kind:'resource',description:'Yeni CMM alınsın',owner_staff_id:manager.id,due_date:istanbul(90)}),
   add({kind:'resource',description:'Yeni CMM alınsın',owner_staff_id:manager.id,due_date:istanbul(90)})]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  review=await reviewOf(review.id);
  ok(await add({kind:'change',description:'Föy şablonu değişsin',owner_staff_id:manager.id,due_date:istanbul(-3)}),201);
  review=await reviewOf(review.id);
  [training,cmm,late]=review.actions;
  assert.deepEqual(review.actions.map(x=>[x.sequence,x.kind,x.owner.name,x.status,x.overdue]),
   [[1,'improvement','Burak Kalite','open',false],[2,'resource','Ayşe Yönetici','open',false],[3,'change','Ayşe Yönetici','open',true]]);
  assert.deepEqual(review.actions_summary,{total:3,open:3,overdue:1});
  // Bütün YGG'lerin gecikmiş kararları.
  assert.deepEqual(ok(await get('/quality/management-reviews/actions?status=overdue',reader)).items.map(x=>[x.id,x.review.number]),[[late.id,review.number]]);
  assert.equal(ok(await get('/quality/management-reviews/actions')).total,3);
  ok(await act(review.id,'update-action',{version:review.version,action_id:late.id,kind:'change',description:'Föy şablonu ve talimat değişsin',owner_staff_id:quality.id,due_date:istanbul(7)}));
  review=await reviewOf(review.id);
  assert.deepEqual([review.actions[2].description,review.actions[2].owner.name,review.actions[2].overdue],['Föy şablonu ve talimat değişsin','Burak Kalite',false]);
  fails(await act(review.id,'close',{version:review.version,note:null}),'ACTIONS_OPEN',422);
  fails(await act(review.id,'complete-action',{version:review.version,action_id:'999999',note:'x'}),'INVALID_ACTION',422);
  ok(await act(review.id,'complete-action',{version:review.version,action_id:late.id,note:'Şablon yayınlandı'}));
  review=await reviewOf(review.id);
  assert.deepEqual([review.actions[2].status,review.actions[2].done.note],['done','Şablon yayınlandı']);
  fails(await act(review.id,'update-action',{version:review.version,action_id:late.id,kind:'change',description:'x',owner_staff_id:quality.id,due_date:istanbul(7)}),'ACTION_DONE',409);
  assert.equal((await act(review.id,'close',{version:review.version,note:null},{as:recorder})).res.status,403);
 });

 await t.test('Previous decisions appear in the next review; CAPA from decision: one per decision, closing it completes the decision',async()=>{
  const next=ok(await command('/quality/management-reviews',{...period,planned_on:istanbul(3),participant_staff_ids:[manager.id]}),201).item;
  const nextFigures=(await reviewOf(next.id)).figures.previous_actions;
  assert.deepEqual([nextFigures.open,nextFigures.done,nextFigures.items.map(x=>[x.review_number,x.sequence])],[2,1,[[review.number,1],[review.number,2]]]);
  const open=(actionId,title)=>command('/quality/corrective-actions',{management_review_action_id:actionId,title,owner_user_id:me.id});
  fails(await open(late.id,'x'),'ACTION_DONE',409);
  fails(await open('999999','x'),'ACTION_NOT_FOUND',422);
  const [a,b]=await Promise.all([open(training.id,'Ölçü eğitimi'),open(training.id,'Ölçü eğitimi')]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  let capa=(a.res.status===201?a:b).data.item;
  assert.deepEqual([capa.source_type,capa.management_review_action.review.number,capa.management_review_action.sequence,capa.steps.find(s=>s.code==='D2').content],
   ['management_review',review.number,1,'Operatörlere ölçü eğitimi']);
  assert.equal(ok(await get('/quality/corrective-actions?q='+review.number)).items[0].id,capa.id);
  review=await reviewOf(review.id);
  assert.equal(review.actions[0].capa.number,capa.number);
  fails(await act(review.id,'complete-action',{version:review.version,action_id:training.id,note:'x'}),'ACTION_HAS_CAPA',409);
  fails(await act(review.id,'update-action',{version:review.version,action_id:training.id,kind:'other',description:'x',owner_staff_id:quality.id,due_date:istanbul(7)}),'ACTION_HAS_CAPA',409);
  for(const s of capa.steps) capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/save-step`,{version:capa.version,code:s.code,content:s.code+' içeriği',completed:true})).item;
  capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/verify-effectiveness`,{version:capa.version,result:'effective',note:'Eğitim verildi'})).item;
  const before=review.version;
  capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/close`,{version:capa.version,note:null})).item;
  assert.equal(capa.management_review_action.status,'done');
  review=await reviewOf(review.id);
  assert.deepEqual([review.actions[0].status,review.actions[0].done.note,review.version],['done',`DÖF ${capa.number} kapandı.`,before+1]);
  ok(await act(review.id,'complete-action',{version:review.version,action_id:cmm.id,note:'Bütçe onaylandı, sipariş verildi'}));
 });

 await t.test('Close: all decisions done; closed review is read-only; audit trail',async()=>{
  review=await reviewOf(review.id);
  assert.deepEqual(review.actions_summary,{total:3,open:0,overdue:0});
  ok(await act(review.id,'close',{version:review.version,note:'Kararlar tamamlandı'}));
  review=await reviewOf(review.id);
  assert.deepEqual([review.status,review.closed.note,review.figures_live],['closed','Kararlar tamamlandı',false]);
  fails(await act(review.id,'save-comments',{version:review.version,comments:{}}),'REVIEW_NOT_OPEN',409);
  fails(await act(review.id,'add-action',{version:review.version,kind:'other',description:'x',owner_staff_id:manager.id,due_date:istanbul(1)}),'REVIEW_NOT_HELD',409);
  assert.equal(ok(await get('/quality/management-reviews?status=closed')).items[0].id,review.id);
  const trail=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='quality.management_reviews' AND entity_id=:id ORDER BY id`,{id:review.id})).map(x=>x.action);
  assert.deepEqual(trail,['quality.management-review.planned','quality.management-review.updated','quality.management-review.comments-saved','quality.management-review.held',
   'quality.management-review.comments-saved','quality.management-review.action-added','quality.management-review.action-added','quality.management-review.action-added',
   'quality.management-review.action-updated','quality.management-review.action-completed','quality.management-review.action-completed','quality.management-review.action-completed',
   'quality.management-review.closed']);
  // Kalan kalite kaynakları hâlâ 501.
  assert.equal((await get('/quality/suspect-material')).res.status,501);
 });
});
