// DÖF (CAPA, K-094): UYG raporundan açma, 8D adımları, kanıt, etkinlik kararı (etkin değil → D4), kapanış/iptal, yetki, tekrar istek ve eşzamanlılık.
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
import { buildQualityRouter,buildNonconformanceOperations } from '../../src/modules/quality/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
test('Corrective actions (DÖF / CAPA): SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Capa-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'capa-admin@example.test',fullName:'DÖF Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='capa-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('capa-admin@example.test',adminPassword);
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
 const capaPath=id=>'/quality/corrective-actions/'+id;
 const act=(id,name,body,options)=>command(`${capaPath(id)}/actions/${name}`,body,options);
 const detail=async id=>ok(await get(capaPath(id))).item;
 let admin, ncs=[], viewer, worker, opener;

 await t.test('Migration: tables, permissions, immutability triggers and foundation',async()=>{
  const me=(await get('/auth/me')).data.user;admin=me;
  for(const code of ['read','create','assign','update','verify-effectiveness','close']) assert.ok(me.permissions.includes('quality.corrective-actions.'+code),code);
  const tables=(await rows(`SELECT table_schema||'.'||table_name AS name FROM information_schema.tables WHERE table_schema='quality'`)).map(r=>r.name);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  for(const name of ['quality.corrective_actions','quality.corrective_action_steps','quality.capa_evidence','quality.corrective_action_reviews']) {
   assert.ok(tables.includes(name),name);assert.ok(foundation.tables.includes(name),name);
  }
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
 });

 await t.test('Setup: work order with operations and two nonconformance reports',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'DOF',party:{legal_name:'DÖF Havacılık A.Ş.',tax_id:'3333333333',addresses:[{kind:'billing',address:'Örnek Cad. 3',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item;
  const quoteDetail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:quoteDetail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,
   lines:[{part_no:'DOF-100',description:'Flanş',drawing_revision:'A',quantity:'10',unit_price:'10'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const quote=(await get('/sales/quotes/'+created.id)).data.item;
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-DOF-1',quote_line_ids:[quote.lines[0].id]}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-DOF-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'K-7',
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  // Plan: şablon adımları kaydedilir (UYG bir adıma bağlıdır).
  const plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const template=(await get(`/production/work-orders/${wo.id}/plan-template?source=method&method=in_house`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:plan.first_article_required,measurement_ratio:plan.measurement_ratio,
   cam_revision:plan.cam_revision,cam_archive:plan.cam_archive,design_archive:plan.design_archive,planned_start_date:plan.planned_start_date,target_date:plan.target_date,
   project_manager_id:plan.project_manager_id,production_manager_id:plan.production_manager_id,quality_manager_id:plan.quality_manager_id,planning_engineer_id:plan.planning_engineer_id,
   operations:template.operations}));
  const [op]=await rows(`SELECT id::text AS id FROM production.work_order_operations WHERE work_order_id=CAST(:id AS bigint) ORDER BY step_no LIMIT 1`,{id:wo.id});
  const [title]=await rows(`SELECT id::text AS id FROM system.job_titles WHERE department='quality' ORDER BY id LIMIT 1`);
  const [staff]=await rows(`INSERT INTO system.staff(full_name,job_title_id) VALUES('Kalite Teknisyeni',CAST(:title AS bigint)) RETURNING id::text AS id`,{title:title.id});
  // UYG raporu atölye akışındaki gerçek açma işleviyle (production transaction'ı yerine test transaction'ı).
  const operations=buildNonconformanceOperations(db);
  for(const [quantity,description] of [['2','Ø25 delik tolerans dışı (+0,08)'],['1','Yüzeyde çapak']])
   ncs.push(await db.transaction(tx=>operations.open(tx,{workOrderId:wo.id,operationId:op.id,source:'incoming',quantity,description,staffId:staff.id},{actorId:admin.id,requestId:randomUUID()})));
  viewer=await userWith('capa_viewer',['quality.corrective-actions.read','quality.nonconformances.read']);
  worker=await userWith('capa_worker',['quality.corrective-actions.read','quality.corrective-actions.update']);
  opener=await userWith('capa_opener',['quality.corrective-actions.read','quality.corrective-actions.create','quality.corrective-actions.close']);
 });

 let capa;
 await t.test('Open: from a nonconformance report, replay, one per report, validation',async()=>{
  const key=randomUUID(), body={nonconformance_id:ncs[0].id,title:'Ø25 delik tolerans dışı',owner_user_id:worker.id,due_date:'2031-01-15'};
  const first=await command('/quality/corrective-actions',body,{as:opener.cookie,key});
  capa=ok(first,201).item;
  const year=(await rows(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS y`))[0].y;
  assert.deepEqual([capa.number,capa.status,capa.method,capa.owner.name,capa.due_date,capa.nonconformance.number,capa.nonconformance.part_no,capa.nonconformance.lot_no],
   [`DÖF-${year}-0001`,'open','8d','capa_worker','2031-01-15',ncs[0].number,'DOF-100','K-7']);
  assert.deepEqual(capa.steps.map(s=>[s.code,s.completed]),['D1','D2','D3','D4','D5','D6','D7','D8'].map(c=>[c,false]));
  // D2 raporun tanımıyla başlar.
  assert.equal(capa.steps[1].content,'Ø25 delik tolerans dışı (+0,08)');
  const replay=await command('/quality/corrective-actions',body,{as:opener.cookie,key});
  assert.equal(replay.res.status,201);assert.equal(replay.res.headers.get('idempotency-replayed'),'true');
  fails(await command('/quality/corrective-actions',body,{as:opener.cookie}),'CAPA_EXISTS',409);
  assert.equal((await rows('SELECT count(*)::int AS n FROM quality.corrective_actions'))[0].n,1);
  // UYG raporu ve listesi DÖF'ü gösterir.
  assert.deepEqual(ok(await get('/quality/nonconformances/'+ncs[0].id)).item.corrective_action,{id:capa.id,number:capa.number,status:'open'});
  assert.equal(ok(await get('/quality/nonconformances?status=all')).items.find(n=>n.id===ncs[1].id).corrective_action,null);
  fails(await command('/quality/corrective-actions',{...body,nonconformance_id:'999999'}),'NONCONFORMANCE_NOT_FOUND',422);
  fails(await command('/quality/corrective-actions',{...body,nonconformance_id:ncs[1].id,owner_user_id:'999999'}),'OWNER_NOT_ACTIVE',422);
  fails(await command('/quality/corrective-actions',{...body,nonconformance_id:ncs[1].id,due_date:'2031-02-30'}),'INVALID_DUE_DATE',400);
  fails(await command('/quality/corrective-actions',{...body,nonconformance_id:ncs[1].id,status:'closed'}),'UNKNOWN_FIELD',400);
  // Liste ve "bana atanan" süzgeci.
  const mine=ok(await get('/quality/corrective-actions?owner=me',worker.cookie));
  assert.deepEqual(mine.items.map(x=>[x.number,x.progress.done,x.progress.total,x.overdue]),[[capa.number,0,8,false]]);
  assert.equal(ok(await get('/quality/corrective-actions?owner=me')).items.length,0);
  assert.equal(ok(await get('/quality/corrective-actions?q=DOF-100')).total,1);
  assert.ok(ok(await get('/quality/corrective-actions/owners',viewer.cookie)).items.some(u=>u.id===worker.id));
 });

 await t.test('Concurrent open on the same report: one wins, the other gets 409',async()=>{
  const body=title=>({nonconformance_id:ncs[1].id,title,owner_user_id:worker.id,due_date:null});
  const results=await Promise.all([command('/quality/corrective-actions',body('A')),command('/quality/corrective-actions',body('B'))]);
  assert.deepEqual(results.map(r=>r.res.status).sort(),[201,409]);
  assert.equal(results.find(r=>r.res.status===409).data.error,'CAPA_EXISTS');
  assert.equal((await rows(`SELECT count(*)::int AS n FROM quality.corrective_actions WHERE nonconformance_id=CAST(:id AS bigint)`,{id:ncs[1].id}))[0].n,1);
 });

 await t.test('8D steps, evidence, not effective returns to D4, effective locks, close',async()=>{
  let item=await detail(capa.id);
  const save=(code,content,completed,options={})=>act(capa.id,'save-step',{version:item.version,code,content,completed},{as:worker.cookie,...options});
  // Etkinlik kararı adımlar bitmeden verilemez; kapanış etkin karar olmadan yapılamaz.
  fails(await act(capa.id,'verify-effectiveness',{version:item.version,result:'effective',note:'x'}),'STEPS_INCOMPLETE',422);
  fails(await act(capa.id,'close',{version:item.version,note:null},{as:opener.cookie}),'EFFECTIVENESS_REQUIRED',422);
  fails(await save('D1',null,true),'STEP_CONTENT_REQUIRED',400);
  fails(await save('D9','x',false),'INVALID_STEP',422);
  item=ok(await save('D1','Ekip: Kalite mühendisi (lider), Atölye sorumlusu, CAM',true)).item;
  assert.equal(item.steps[0].completed_by,'capa_worker');
  // Eski sürüm reddedilir.
  fails(await act(capa.id,'save-step',{version:item.version-1,code:'D2',content:'x',completed:false},{as:worker.cookie}),'VERSION_CONFLICT',409);
  for(const code of ['D2','D3','D4','D5','D6','D7']) item=ok(await save(code,code+' içeriği',true)).item;
  // Kanıt notu (adıma bağlı ve genel); dosya alanı kabul edilmez.
  ok(await act(capa.id,'add-evidence',{step_code:'D6',note:'Delik ölçüsü 30 parçada uygun',reference:'CMM raporu R-55'},{as:worker.cookie}),201);
  fails(await act(capa.id,'add-evidence',{step_code:'D9',note:'x'},{as:worker.cookie}),'INVALID_STEP',422);
  fails(await act(capa.id,'add-evidence',{note:'x',file:'a.pdf'},{as:worker.cookie}),'UNKNOWN_FIELD',400);
  item=await detail(capa.id);
  assert.deepEqual(item.evidence.map(e=>[e.step_code,e.reference,e.created_by]),[['D6','CMM raporu R-55','capa_worker']]);
  // Etkin değil: D4'ten itibaren adımlar yeniden açılır, içerik kalır.
  item=ok(await act(capa.id,'verify-effectiveness',{version:item.version,result:'not_effective',note:'Tekrar etti: UYG-2'})).item;
  assert.deepEqual(item.steps.map(s=>s.completed),[true,true,true,false,false,false,false,false]);
  assert.equal(item.steps[3].content,'D4 içeriği');
  assert.deepEqual([item.effectiveness.result,item.reviews.map(r=>[r.result,r.returned_to])],['not_effective',[['not_effective','D4']]]);
  fails(await act(capa.id,'verify-effectiveness',{version:item.version,result:'effective',note:'x'}),'STEPS_INCOMPLETE',422);
  for(const code of ['D4','D5','D6','D7']) item=ok(await save(code,code+' yeniden',true)).item;
  // D8 etkinlik öncesi gerekmez.
  item=ok(await act(capa.id,'verify-effectiveness',{version:item.version,result:'effective',note:'3 ay tekrar yok'})).item;
  assert.deepEqual([item.effectiveness.result,item.reviews.length],['effective',2]);
  fails(await save('D4','değişiklik',true),'STEP_LOCKED',409);
  fails(await act(capa.id,'verify-effectiveness',{version:item.version,result:'effective',note:'x'}),'ALREADY_EFFECTIVE',409);
  // Bütün adımlar (D8 dahil) tamam olmadan kapanmaz.
  fails(await act(capa.id,'close',{version:item.version,note:null},{as:opener.cookie}),'STEPS_INCOMPLETE',422);
  item=ok(await save('D8','Ekibe teşekkür; talimat TL-12 yayınlandı',true)).item;
  // Kapatma izni olmayan kapatamaz; açan (kapatma izniyle) kapatır.
  assert.equal((await act(capa.id,'close',{version:item.version,note:null},{as:worker.cookie})).res.status,403);
  item=ok(await act(capa.id,'close',{version:item.version,note:'Kapandı'},{as:opener.cookie})).item;
  assert.deepEqual([item.status,item.closed.by,item.closed.note],['closed','capa_opener','Kapandı']);
  fails(await save('D8','x',true),'CAPA_NOT_OPEN',409);
  fails(await act(capa.id,'add-evidence',{note:'geç kanıt'},{as:worker.cookie}),'CAPA_NOT_OPEN',409);
  fails(await act(capa.id,'cancel',{version:item.version,reason:'x'},{as:opener.cookie}),'CAPA_NOT_OPEN',409);
  assert.equal(ok(await get('/quality/corrective-actions')).items.some(x=>x.id===capa.id),false);
  assert.equal(ok(await get('/quality/corrective-actions?status=closed')).items[0].id,capa.id);
 });

 await t.test('Assign, cancel and reopen on the same report',async()=>{
  const [{id}]=await rows(`SELECT id::text AS id FROM quality.corrective_actions WHERE nonconformance_id=CAST(:id AS bigint)`,{id:ncs[1].id});
  let item=await detail(id);
  fails(await act(id,'assign',{version:item.version,title:'Çapak',owner_user_id:worker.id,due_date:'2031-03-01'},{as:worker.cookie}),'FORBIDDEN',403);
  item=ok(await act(id,'assign',{version:item.version,title:'Çapak kaçağı',owner_user_id:opener.id,due_date:'2020-01-01'})).item;
  assert.deepEqual([item.title,item.owner.name,item.due_date,item.overdue],['Çapak kaçağı','capa_opener','2020-01-01',true]);
  fails(await act(id,'cancel',{version:item.version,reason:''},{as:opener.cookie}),'INVALID_CANCEL_REASON',400);
  item=ok(await act(id,'cancel',{version:item.version,reason:'Yanlış rapora açıldı'},{as:opener.cookie})).item;
  assert.deepEqual([item.status,item.cancelled.reason],['cancelled','Yanlış rapora açıldı']);
  // İptalden sonra rapora yeni DÖF açılabilir.
  const again=ok(await command('/quality/corrective-actions',{nonconformance_id:ncs[1].id,title:'Çapak',owner_user_id:worker.id,due_date:null}),201).item;
  assert.notEqual(again.id,id);
  assert.equal(ok(await get('/quality/nonconformances/'+ncs[1].id)).item.corrective_action.id,again.id);
 });

 await t.test('Database guards: history is immutable, closing needs an effective decision',async()=>{
  await assert.rejects(db.query(`UPDATE quality.capa_evidence SET note='değişti'`));
  await assert.rejects(db.query(`DELETE FROM quality.corrective_action_reviews`));
  const [open]=await rows(`SELECT id FROM quality.corrective_actions WHERE status='open' LIMIT 1`);
  await assert.rejects(db.query(`UPDATE quality.corrective_actions SET status='closed',closed_at=now(),closed_by=created_by WHERE id=:id`,{replacements:{id:open.id}}));
  await assert.rejects(db.query(`UPDATE quality.corrective_action_steps SET completed_at=now(),completed_by=created_by,content=NULL WHERE action_id=:id`,{replacements:{id:open.id}}));
  await assert.rejects(db.query(`INSERT INTO quality.corrective_actions(number,source_type,method,title,owner_user_id) VALUES('X-1','nonconformance','8d','x',(SELECT min(id) FROM system.users))`));
 });

 await t.test('Permissions: read only, no access, no session',async()=>{
  ok(await get('/quality/corrective-actions?status=all',viewer.cookie));
  ok(await get(capaPath(capa.id),viewer.cookie));
  fails(await command('/quality/corrective-actions',{nonconformance_id:ncs[0].id,title:'x',owner_user_id:worker.id},{as:viewer.cookie}),'FORBIDDEN',403);
  fails(await command('/quality/corrective-actions',{nonconformance_id:ncs[0].id,title:'x',owner_user_id:worker.id},{as:worker.cookie}),'FORBIDDEN',403);
  const [open]=await rows(`SELECT id::text AS id,version FROM quality.corrective_actions WHERE status='open' LIMIT 1`);
  fails(await act(open.id,'save-step',{version:open.version,code:'D1',content:'x',completed:false},{as:viewer.cookie}),'FORBIDDEN',403);
  fails(await act(open.id,'verify-effectiveness',{version:open.version,result:'effective',note:'x'},{as:worker.cookie}),'FORBIDDEN',403);
  const outsider=await userWith('capa_outsider',['quality.nonconformances.read']);
  assert.equal((await get('/quality/corrective-actions',outsider.cookie)).res.status,403);
  assert.equal((await get('/quality/corrective-actions/owners',outsider.cookie)).res.status,403);
  assert.equal((await request('/quality/corrective-actions')).res.status,401);
  fails(await get('/quality/corrective-actions/abc'),'NOT_FOUND',404);
  fails(await get('/quality/corrective-actions?status=x'),'INVALID_FILTER',400);
 });

 await t.test('Audit trail of every command',async()=>{
  const logs=await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='quality.corrective_actions' AND entity_id=:id ORDER BY id`,{id:capa.id});
  const actions=logs.map(l=>l.action);
  assert.equal(actions[0],'quality.corrective-action.opened');
  assert.equal(actions.at(-1),'quality.corrective-action.closed');
  for(const name of ['step-saved','evidence-added','effectiveness-verified']) assert.ok(actions.includes('quality.corrective-action.'+name),name);
  assert.equal(actions.filter(a=>a==='quality.corrective-action.effectiveness-verified').length,2);
  assert.equal(logs[0].after.nonconformance_number,ncs[0].number);
 });
});
