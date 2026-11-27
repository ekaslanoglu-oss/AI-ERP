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
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Balon listesi (K-090): parça revizyonu başına liste, kayıt/sürüm/tekrar istek, yetki ve iş emri planına kopyalama.
test('Balloon lists (control plans): SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Balloon-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'balloon-admin@example.test',fullName:'Balon Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='balloon-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('balloon-admin@example.test',adminPassword);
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
 const planOf=async(id,as=cookie)=>(await get(`/production/work-orders/${id}/plan`,as)).data.item;
 const planBody=(p,changes={})=>({version:p.version,first_article_required:p.first_article_required,measurement_ratio:p.measurement_ratio,
  cam_revision:p.cam_revision,cam_archive:p.cam_archive,design_archive:p.design_archive,planned_start_date:p.planned_start_date,target_date:p.target_date,
  project_manager_id:p.project_manager_id,production_manager_id:p.production_manager_id,quality_manager_id:p.quality_manager_id,planning_engineer_id:p.planning_engineer_id,
  operations:p.operations.map(op=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
   machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,sheet:op.sheet,first_piece_waived:op.first_piece_waived,
   first_articles_join:op.first_articles_join,characteristics:op.characteristics.map(({id:_id,...ch})=>ch)})),...changes});
 // Uydurma balon satırları.
 const row=(no,extra={})=>({balloon_no:no,description:'Ø'+no+' çap',kind:'variable',nominal:'25',lower_limit:'24.95',upper_limit:'25.05',unit:'mm',instrument:'Kumpas',is_key:false,...extra});
 const LIST=[row('1',{is_key:true}),row('2',{nominal:'10.5',lower_limit:'10.4',upper_limit:'10.6'}),{balloon_no:'3',description:'Çapak yok',kind:'attribute',nominal:null,lower_limit:null,
  upper_limit:null,unit:null,instrument:null,is_key:false},row('4A')];
 let revision, wo, viewer, editor, planner;

 await t.test('Migration: tables, permissions and foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['quality.control-plans.read','quality.control-plans.update']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_schema||'.'||table_name AS name FROM information_schema.tables WHERE table_schema='quality'`)).map(r=>r.name);
  for(const name of ['quality.control_plans','quality.characteristics']) assert.ok(tables.includes(name),name);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['quality.control_plans','quality.characteristics']) assert.ok(foundation.tables.includes(table),table);
  const grants=await rows(`SELECT reason FROM core.audit_logs WHERE request_id='migration:20261128000100-control-plans'`);
  // Boş test DB'sinde system_admin migration sırasında yoktur: izinler bootstrap'tan gelir, migration hiçbir şey yazmaz.
  assert.ok(grants.length===0||grants.length===4);
 });

 await t.test('Setup: confirmed order opens the part revision',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'BLN',party:{legal_name:'Balon Havacılık A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 2',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item;
  const detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,
   lines:[{part_no:'BLN-100',description:'Braket',drawing_revision:'B',quantity:'10',unit_price:'10'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const quote=(await get('/sales/quotes/'+created.id)).data.item;
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-BLN-1',quote_line_ids:[quote.lines[0].id]}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-BLN-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:null,
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const list=ok(await get('/quality/control-plans?q=BLN-100'));
  assert.equal(list.items.length,1);
  revision=list.items[0];
  assert.deepEqual([revision.part.part_no,revision.revision,revision.customer.code,revision.has_list,revision.balloon_count,revision.last_work_order],
   ['BLN-100','B','BLN',false,0,wo.number]);
  viewer=await userWith('balloon_viewer',['quality.control-plans.read']);
  editor=await userWith('balloon_editor',['quality.control-plans.read','quality.control-plans.update']);
  planner=await userWith('balloon_planner',['production.work-orders.read']);
 });

 await t.test('Save: first list, replay, version conflict, update and audit',async()=>{
  const empty=ok(await get('/quality/control-plans/part-revisions/'+revision.id)).item;
  assert.deepEqual([empty.plan,empty.characteristics],[null,[]]);
  const key=randomUUID();
  const first=await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:null,notes:'Rev B balon listesi',characteristics:LIST},{as:editor,key});
  const created=ok(first,201).item;
  assert.equal(created.plan.version,0);
  assert.deepEqual(created.characteristics.map(ch=>[ch.balloon_no,ch.kind,ch.nominal,ch.lower_limit,ch.upper_limit,ch.is_key]),
   [['1','variable','25','24.95','25.05',true],['2','variable','10.5','10.4','10.6',false],['3','attribute',null,null,null,false],['4A','variable','25','24.95','25.05',false]]);
  // Aynı anahtarla tekrar istek: aynı yanıt, ikinci liste yazılmaz.
  const replay=await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:null,notes:'Rev B balon listesi',characteristics:LIST},{as:editor,key});
  assert.equal(replay.res.status,201);assert.equal(replay.res.headers.get('idempotency-replayed'),'true');
  assert.equal((await rows('SELECT count(*)::int AS n FROM quality.control_plans'))[0].n,1);
  // Liste varken ilk kayıt (version null) ve eski sürüm reddedilir.
  fails(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:null,notes:null,characteristics:LIST},{as:editor}),'VERSION_CONFLICT',409);
  fails(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:5,notes:null,characteristics:LIST},{as:editor}),'VERSION_CONFLICT',409);
  // Güncelleme: 2 numara düzeltilir, 4A çıkar, 5 eklenir; sıra gönderilen sıradır.
  const next=[LIST[0],row('5'),{...LIST[1],upper_limit:'10.65'},LIST[2]];
  const saved=ok(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:0,notes:null,characteristics:next},{as:editor})).item;
  assert.deepEqual([saved.plan.version,saved.plan.notes,saved.characteristics.map(ch=>ch.balloon_no)],[1,null,['1','5','2','3']]);
  assert.equal(saved.characteristics[2].upper_limit,'10.65');
  const logs=await rows(`SELECT action,before,after FROM core.audit_logs WHERE entity_type='quality.control_plans' ORDER BY id`);
  assert.deepEqual(logs.map(l=>l.action),['quality.control-plan.created','quality.control-plan.updated']);
  assert.equal(logs[0].before,null);
  assert.deepEqual([logs[0].after.part_no,logs[0].after.revision,logs[0].after.balloon_count],['BLN-100','B',4]);
  // Önceki ve yeni listenin tamamı audit'te; is_key maskelenmez.
  assert.deepEqual(logs[1].before.characteristics.map(ch=>ch.balloon_no),['1','2','3','4A']);
  assert.equal(logs[1].before.characteristics[0].is_key,true);
  assert.deepEqual(logs[1].after.characteristics.map(ch=>ch.balloon_no),['1','5','2','3']);
  const list=ok(await get('/quality/control-plans?list=with')).items;
  assert.deepEqual(list.map(x=>[x.part.part_no,x.balloon_count,x.key_count,x.updated_by]),[['BLN-100',4,1,'balloon_editor']]);
  assert.equal(ok(await get('/quality/control-plans?list=without')).items.length,0);
 });

 await t.test('Validation and database constraints',async()=>{
  const current=ok(await get('/quality/control-plans/part-revisions/'+revision.id)).item;
  const save=body=>command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:current.plan.version,notes:null,...body},{as:editor});
  fails(await save({characteristics:[row('1'),row('1')]}),'DUPLICATE_BALLOON_NO',400);
  fails(await save({characteristics:[row('7',{lower_limit:'26'})]}),'INVALID_LIMITS',400);
  fails(await save({characteristics:[{...LIST[2],nominal:'1'}]}),'INVALID_CHARACTERISTIC',400);
  fails(await save({characteristics:[row('1')],part_id:'1'}),'UNKNOWN_FIELD',400);
  fails(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:1,notes:null,characteristics:[]},{as:editor,key:'kisa'}),'IDEMPOTENCY_KEY_INVALID');
  fails(await command('/quality/control-plans/part-revisions/999999/actions/save',{version:null,notes:null,characteristics:[]},{as:editor}),'NOT_FOUND',404);
  fails(await get('/quality/control-plans/part-revisions/abc'),'NOT_FOUND',404);
  fails(await get('/quality/control-plans?list=x'),'INVALID_FILTER',400);
  fails(await get('/quality/control-plans?limit=101'),'INVALID_FILTER',400);
  // DB kısıtları servis kuralıyla aynı: alt > üst ve tekrar eden balon (büyük/küçük harf) reddedilir.
  const [plan]=await rows('SELECT id FROM quality.control_plans LIMIT 1');
  await assert.rejects(db.query(`INSERT INTO quality.characteristics(plan_id,sort_order,balloon_no,kind,nominal,lower_limit,upper_limit) VALUES(:id,90,'X','variable',1,2,1)`,{replacements:{id:plan.id}}));
  await assert.rejects(db.query(`INSERT INTO quality.characteristics(plan_id,sort_order,balloon_no,kind) VALUES(:id,91,'1','attribute')`,{replacements:{id:plan.id}}));
  await assert.rejects(db.query(`INSERT INTO quality.control_plans(part_revision_id) VALUES(:id)`,{replacements:{id:revision.id}}));
  // Hata sonrası liste değişmedi.
  assert.equal(ok(await get('/quality/control-plans/part-revisions/'+revision.id)).item.plan.version,current.plan.version);
 });

 await t.test('Concurrent saves with the same version: one wins, the other gets 409',async()=>{
  const current=ok(await get('/quality/control-plans/part-revisions/'+revision.id)).item;
  const body=list=>({version:current.plan.version,notes:null,characteristics:list});
  const results=await Promise.all([command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,body([row('1')]),{as:editor}),
   command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,body([row('9')]),{as:editor})]);
  assert.deepEqual(results.map(r=>r.res.status).sort(),[200,409]);
  const after=ok(await get('/quality/control-plans/part-revisions/'+revision.id)).item;
  assert.equal(after.plan.version,current.plan.version+1);
  assert.equal(after.characteristics.length,1);
  // Kazananın listesi geri yazılır (sonraki bölümler için).
  ok(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:after.plan.version,notes:null,characteristics:[LIST[0],LIST[1],LIST[2]]},{as:editor}));
 });

 await t.test('Permissions: read only, update and no access',async()=>{
  ok(await get('/quality/control-plans',viewer));
  ok(await get('/quality/control-plans/part-revisions/'+revision.id,viewer));
  const current=ok(await get('/quality/control-plans/part-revisions/'+revision.id)).item;
  fails(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:current.plan.version,notes:null,characteristics:[]},{as:viewer}),'FORBIDDEN',403);
  assert.equal((await get('/quality/control-plans',planner)).res.status,403);
  assert.equal((await get('/quality/control-plans/part-revisions/'+revision.id,planner)).res.status,403);
  assert.equal((await request('/quality/control-plans')).res.status,401);
 });

 await t.test('Work order plan: the revision list is offered, copied into a step and later list changes do not touch it',async()=>{
  // Planlamacı (kalite izni yok) iş emri planında listeyi görür.
  let plan=await planOf(wo.id,planner);
  assert.deepEqual(plan.balloon_list.characteristics.map(ch=>ch.balloon_no),['1','2','3']);
  const listVersion=plan.balloon_list.version;
  // Listeden Son kontrol adımına balon 1 ve 3, Tesviye öncesi kontrol olmadığından yalnız bu adım (is_key iş emri ölçüsünde yok).
  const template=(await get(`/production/work-orders/${wo.id}/plan-template?source=method&method=in_house`)).data.item;
  const types=new Map((await get('/settings/operation-types')).data.items.map(x=>[x.id,x.code]));
  const copy=ch=>{const {is_key:_k,...rest}=ch;return rest;};
  const picked=plan.balloon_list.characteristics.filter(ch=>['1','3'].includes(ch.balloon_no)).map(copy);
  const operations=template.operations.map(op=>types.get(op.operation_type_id)==='final_inspection'?{...op,characteristics:picked}:op);
  plan=await planOf(wo.id);
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,planBody(plan,{operations})));
  plan=await planOf(wo.id);
  const final=plan.operations.find(op=>op.operation_type_code==='final_inspection');
  assert.deepEqual(final.characteristics.map(ch=>[ch.balloon_no,ch.nominal,ch.lower_limit,ch.upper_limit]),[['1','25','24.95','25.05'],['3',null,null,null]]);
  // Liste sonradan düzeltilir: iş emri ölçüsü (kopya) değişmez, plan yeni listeyi gösterir.
  ok(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:listVersion,notes:null,characteristics:[{...LIST[0],nominal:'26',lower_limit:'25.9',upper_limit:'26.1'}]},{as:editor}));
  plan=await planOf(wo.id);
  assert.deepEqual(plan.operations.find(op=>op.operation_type_code==='final_inspection').characteristics.map(ch=>ch.nominal),['25',null]);
  assert.deepEqual(plan.balloon_list.characteristics.map(ch=>[ch.balloon_no,ch.nominal]),[['1','26']]);
  assert.equal(plan.balloon_list.version,listVersion+1);
 });

 await t.test('PDF ballooning (K-091): positions and drawing fingerprint are stored, the plan copy carries no position',async()=>{
  const current=ok(await get('/quality/control-plans/part-revisions/'+revision.id)).item;
  const drawing={name:'BLN-100 rev B.pdf',sha256:'0123456789abcdef'.repeat(4),pages:2};
  const at=(page,x,y)=>({page,x,y,anchor_x:x-0.02,anchor_y:y+0.01});
  const saved=ok(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:current.plan.version,notes:null,drawing,
   characteristics:[{...LIST[0],position:at(1,0.4,0.3)},{...LIST[1],position:at(2,0.123456,0.9)},LIST[2]]},{as:editor})).item;
  assert.deepEqual(saved.plan.drawing,drawing);
  assert.deepEqual(saved.characteristics.map(ch=>ch.position),[at(1,0.4,0.3),{page:2,x:0.12346,y:0.9,anchor_x:0.10346,anchor_y:0.91},null]);
  // Konumlu satır PDF'siz, PDF'in sayfa sayısını aşan konum ve DB'de eksik konum reddedilir.
  const next=saved.plan.version;
  fails(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:next,notes:null,characteristics:[{...LIST[0],position:at(1,0.4,0.3)}]},{as:editor}),'DRAWING_REQUIRED',400);
  fails(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:next,notes:null,drawing,characteristics:[{...LIST[0],position:at(3,0.4,0.3)}]},{as:editor}),'INVALID_POSITION',400);
  const [plan]=await rows('SELECT id FROM quality.control_plans LIMIT 1');
  await assert.rejects(db.query(`INSERT INTO quality.characteristics(plan_id,sort_order,balloon_no,kind,page_no) VALUES(:id,95,'Z','attribute',1)`,{replacements:{id:plan.id}}));
  await assert.rejects(db.query(`UPDATE quality.control_plans SET drawing_sha256=NULL WHERE id=:id`,{replacements:{id:plan.id}}));
  // İş emri planındaki liste konum taşımaz (plan gövdesine kopyalanabilir).
  const wo_plan=await planOf(wo.id,planner);
  assert.ok(wo_plan.balloon_list.characteristics.every(ch=>!('position' in ch)));
  // PDF olmadan kayıt: PDF bilgisi ve konumlar temizlenir.
  const cleared=ok(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:next,notes:null,characteristics:[LIST[0]]},{as:editor})).item;
  assert.deepEqual([cleared.plan.drawing,cleared.characteristics[0].position],[null,null]);
  const [log]=await rows(`SELECT after FROM core.audit_logs WHERE entity_type='quality.control_plans' AND after->>'drawing_name'='BLN-100 rev B.pdf'`);
  assert.equal(log.after.characteristics[0].position.page,1);
 });
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / balon listesi (K-090) entegrasyon testi. Gerçek PostgreSQL (Neon test branch) ve HTTP.
 * Kapsam: migration (tablolar, izinler, foundation.json); onaylı siparişin açtığı parça revizyonu; ilk kayıt, tekrar istek (Idempotency-Key),
 * sürüm çakışması, güncelleme ve audit (önceki/yeni liste); doğrulama ve DB kısıtları; eşzamanlı kayıt; yetki (salt okuma, düzenleme, erişim yok);
 * iş emri planında listenin sunulması (kalite izni olmayan planlamacı), adıma kopyalanması ve listedeki sonraki düzeltmenin iş emrini değiştirmemesi.
 * Veriler uydurmadır.
 */
