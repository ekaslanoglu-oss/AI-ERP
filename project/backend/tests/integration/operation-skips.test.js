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
import { buildNotificationsRouter } from '../../src/modules/notifications/index.js';
import { buildStockRouter } from '../../src/modules/stock/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Adım atlama (K-136): istek, bekleme, onay / ret / geri alma, adet akışı, izin, eşzamanlılık, plan ve bildirim bağlantısı.
test('Operation skip (K-136): SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Skip-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'skip-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='skip-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter(deps),stockRouter:buildStockRouter({...deps,secret}),notificationsRouter:buildNotificationsRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('skip-admin@example.test',adminPassword);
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
 let second, customer, deburring, shipping, item, shelf, me, operator, quality, A, B, C;
 const PIN={op:'482619',qc:'593718'}, who=(x,extra={})=>({staff_id:x.id,pin:PIN[x.key],...extra});
 const shop=(path,body)=>command('/production/shop-floor'+path,body);
 const operation=async id=>ok(await get('/production/shop-floor/operations/'+id)).item;
 const FG='/stock/finished-goods';
 // Tesviye + sevkiyat adımlı, üretime açılmış iş emri.
 async function workOrder(partNo,quantity,{revision='A',release=true,steps=null,manager=null}={}) {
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
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:manager,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:(steps??[{operation_type_id:deburring.id},{operation_type_id:shipping.id}]).map(x=>({...base,...x}))}));
  if(release) ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:(await planOf()).version,material_ready:true}));
  return {...wo,order_id:order.id,planOf,ops:(await planOf()).operations};
 }
 const record=(wo,good,extra={})=>shop(`/operations/${wo.ops[0].id}/actions/record`,who(operator,{good_quantity:good,...extra}));
 const start=wo=>shop(`/operations/${wo.ops[0].id}/actions/start`,who(operator));
 async function finish(wo) {
  for(const e of (await operation(wo.ops[0].id)).entries.filter(x=>x.check_status==='pending')) ok(await shop(`/entries/${e.id}/actions/check`,who(quality)));
  return ok(await shop(`/operations/${wo.ops[0].id}/actions/complete`,who(operator)));
 }
 const shippable=async wo=>(ok(await get('/sales/shipments/ready')).items.find(x=>x.id===wo.id)?.available_quantity)??'0';
 const surplus=async wo=>(ok(await get(FG+'/surplus')).items.find(x=>x.work_order.id===wo.id)?.surplus)??'0';
 const store=(wo,quantity,options)=>command(FG,{work_order_id:wo.id,quantity,location_id:shelf.id,stored_on:'2026-12-20',notes:null},options);
 const ask=(lot,wo,quantity,options)=>command(FG+'/requests',{lot_id:lot.id,work_order_id:wo.id,quantity,notes:null},options);
 const decide=(id,body,options)=>command(`${FG}/requests/${id}/actions/decide`,{version:0,...body},options);
 const lotOf=async id=>ok(await get(FG+'?status=all&limit=100')).items.find(x=>x.id===id);
 async function prepare(wo,quantity) {
  const s=ok(await command('/sales/shipments',{work_order_id:wo.id,quantity}),201).item;
  return ok(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version})).item;
 }
 const ship=s=>command(`/sales/shipments/${s.id}/actions/ship`,{version:s.version,shipped_on:'2026-12-21',waybill_no:'IRS-1',carrier:null});
 const status=async wo=>(await rows(`SELECT status,completed_quantity::text AS q FROM production.work_orders WHERE id=:id`,{id:wo.id}))[0];
 let lot;

 await t.test('Migration and setup',async()=>{
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['production.operation_skip_requests']) assert.ok(foundation.tables.includes(table));
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  me=(await get('/auth/me')).data.user;
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id, types=(await get('/settings/operation-types')).data.items;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title('Tesviye operatörü'),user_id:null}),201).item,key:'op'};
  quality={...ok(await command('/users/staff',{full_name:'Kalite Örnek',employee_no:'K-01',job_title_id:title('Kalite mühendisi'),user_id:me.id}),201).item,key:'qc'};
  for(const x of [operator,quality]) {ok(await command(`/users/staff/${x.id}/actions/set-pin`,{pin:'739142'}));ok(await shop('/pin',{staff_id:x.id,pin:'739142',new_pin:PIN[x.key]}));}
  deburring=types.find(x=>x.code==='deburring');shipping=types.find(x=>x.code==='shipping');
  shelf=ok(await command('/stock/locations',{code:'BU-01',name:'Bitmiş ürün rafı',capacity:'100'}),201).item;
  item=ok(await command('/stock/items',{code:'hm-al-1',name:'Al 7075 çubuk',kind:'raw_material'}),201).item;
  second=ok(await command('/settings/operation-types',{name:'Yıkama',category:'manual',requires_machine_group:false,in_house_allowed:true,subcontract_allowed:false,measurable:false}),201).item;
 });

 const three=()=>[{operation_type_id:deburring.id},{operation_type_id:second.id},{operation_type_id:shipping.id}];
 const at=(wo,i,action,extra={},options)=>command(`/production/shop-floor/operations/${wo.ops[i].id}/actions/${action}`,who(operator,extra),options);
 const pending=async(wo,as)=>ok(await get('/production/skip-requests?work_order_id='+wo.id,as)).items;
 const rule=(r,decision,options,note=null)=>command(`/production/skip-requests/${r.id}/actions/decide`,{version:r.version,decision,note},options);
 const alerts=async as=>ok(await get('/notifications/notifications',as)).items.filter(x=>x.type==='operation_skip');
 let manager;

 await t.test('Request: reason, order of steps, allowed kinds, one open request; the step waits',async()=>{
  A=await workOrder('PRT-1','10',{steps:three()});
  manager=await userWith('proje_yoneticisi',['production.work-orders.read','production.operations.approve-skip']);
  fails(await at(A,1,'request-skip',{reason:'Gerek yok'}),'PREVIOUS_STEP_NOT_STARTED',409);
  ok(await at(A,0,'start'));ok(await at(A,0,'record',{good_quantity:'8'}));
  fails(await at(A,0,'request-skip',{reason:'x'}),'OPERATION_ALREADY_STARTED',409);
  fails(await at(A,1,'request-skip',{reason:'  '}),'REASON_REQUIRED',400);
  fails(await at(A,1,'request-skip',{reason:'x',pin:'111111'}),'PIN_INVALID');
  const both=await Promise.all([at(A,1,'request-skip',{reason:'Parça temiz çıktı'}),at(A,1,'request-skip',{reason:'Parça temiz çıktı'})]);
  assert.deepEqual(both.map(r=>r.res.status).sort(),[200,409]);
  const step=await operation(A.ops[1].id);
  assert.deepEqual([step.status,step.skip_request.status,step.skip_request.reason,step.skip_request.requested_by_name],['planned','pending','Parça temiz çıktı','Operatör Örnek']);
  fails(await at(A,1,'start'),'SKIP_REQUEST_PENDING',409);
  const plan=await A.planOf(), {operations}=plan;
  assert.equal(operations.length,3);
 });

 await t.test('Bell and list: only the approver is notified; the alert opens the work order',async()=>{
  const reader=(await userWith('okuyucu',['production.work-orders.read'])).cookie, stranger=(await userWith('yabanci',['sales.customers.read'])).cookie;
  const [alert]=await alerts(manager.cookie);
  assert.deepEqual([alert.record_id,alert.text.includes('Parça temiz çıktı')],[A.id,true]);
  assert.equal((await alerts(reader)).length,0);
  const [request]=await pending(A,reader);
  assert.equal(request.may_decide,false);fails(await rule(request,'approved',{as:reader}),'NOT_PROJECT_MANAGER',403);fails(await rule(request,'approved',{as:stranger}),'FORBIDDEN',403);
  fails(await get('/production/skip-requests',stranger),'FORBIDDEN',403);
  fails(await at(A,1,'request-skip',{reason:'x'},{as:manager.cookie}),'FORBIDDEN',403);
 });

 await t.test('Reject needs a note and lets the step be done; withdraw does the same',async()=>{
  const [request]=await pending(A);
  fails(await rule(request,'rejected',{as:manager.cookie}),'REASON_REQUIRED',400);
  fails(await rule({...request,version:5},'approved',{as:manager.cookie}),'VERSION_CONFLICT',409);
  ok(await rule(request,'rejected',{as:manager.cookie},'Müşteri istiyor'));
  fails(await rule(request,'approved',{as:manager.cookie}),'SKIP_REQUEST_CLOSED',409);
  const step=await operation(A.ops[1].id);
  assert.deepEqual([step.skip_request.status,step.skip_request.decision_note,step.skip_request.decided_by_name],['rejected','Müşteri istiyor','proje_yoneticisi']);
  assert.equal((await alerts(manager.cookie)).length,0);
  ok(await at(A,1,'request-skip',{reason:'Tekrar istek'}));
  const [again]=await pending(A), withdraw=()=>command(`/production/shop-floor/skip-requests/${again.id}/actions/withdraw`,who(operator));
  ok(await withdraw());fails(await withdraw(),'SKIP_REQUEST_CLOSED',409);
 });

 await t.test('Approve: pieces pass straight to the next step; replay is safe; skipped step cannot start; order completes',async()=>{
  ok(await at(A,1,'request-skip',{reason:'Parça temiz çıktı'}));
  const [request]=await pending(A), key=randomUUID();
  ok(await rule(request,'approved',{as:manager.cookie,key}));
  ok(await rule(request,'approved',{as:manager.cookie,key}));
  const step=await operation(A.ops[1].id), next=await operation(A.ops[2].id);
  assert.deepEqual([step.status,step.skipped,step.quantity_step,step.skip_allowed],['completed',true,false,false]);
  assert.equal(next.available,'8');assert.equal(await shippable(A),'8');
  fails(await at(A,1,'start'),'OPERATION_ALREADY_STARTED',409);
  const tracking=ok(await get('/production/tracking?q='+A.number)).items[0];
  assert.ok(tracking);
  const printed=ok(await get(`/production/work-orders/${A.id}/document`)).item.operations[1];
  assert.match(printed.notes,/ATLANDI: Parça temiz çıktı · Onaylayan: proje_yoneticisi/);assert.equal(printed.started_at,undefined);
  ok(await at(A,0,'record',{good_quantity:'2'}));await finish(A);
  ok(await ship(await prepare(A,'10')));
  assert.deepEqual(await status(A),{status:'completed',q:'10.0000'});
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE action LIKE 'production.operation.skip%' ORDER BY id`)).map(x=>x.action.split('.').at(-1));
  assert.deepEqual(actions,['skip-requested','skip-rejected','skip-requested','skip-withdrawn','skip-requested','skipped','skip-approved']);
 });

 await t.test('First step skipped: next step takes the lot; order can still be cancelled; only production step, inspection and shipping cannot be skipped',async()=>{
  B=await workOrder('PRT-2','6',{steps:three()});
  ok(await at(B,0,'request-skip',{reason:'Çapak yok'}));ok(await rule((await pending(B))[0],'approved'));
  assert.equal((await operation(B.ops[1].id)).available,'6');
  fails(await at(B,1,'request-skip',{reason:'x'}),'LAST_PRODUCTION_STEP',409);
  const order=ok(await get('/sales/orders/'+B.order_id)).item;
  ok(await command(`/sales/orders/${B.order_id}/actions/cancel`,{version:order.version,reason:'Vazgeçildi'}));
  const types=ok(await get('/settings/operation-types')).items, inspection=types.find(x=>x.code==='final_inspection');
  C=await workOrder('PRT-3','4',{steps:[{operation_type_id:inspection.id},{operation_type_id:deburring.id},{operation_type_id:shipping.id}]});
  fails(await at(C,0,'request-skip',{reason:'x'}),'STEP_NOT_SKIPPABLE',409);
  fails(await at(C,2,'request-skip',{reason:'x'}),'STEP_NOT_SKIPPABLE',409);
 });

 await t.test('Project manager chosen on the work order decides without the extra permission; the bell goes only to them',async()=>{
  const boss=await userWith('secilen_yonetici',['production.work-orders.read']), other=await userWith('baska_yonetici',['production.work-orders.read']);
  const title=(await get('/users/job-titles')).data.items.find(x=>x.name==='Proje yöneticisi').id;
  const person=async(name,no,user_id)=>ok(await command('/users/staff',{full_name:name,employee_no:no,job_title_id:title,user_id}),201).item;
  const chosen=await person('Seçilen Yönetici','Y-1',boss.id), noAccount=await person('Hesapsız Yönetici','Y-2',null);await person('Başka Yönetici','Y-3',other.id);
  const mine=await workOrder('PRT-5','5',{steps:three(),manager:chosen.id}), theirs=await workOrder('PRT-6','5',{steps:three(),manager:noAccount.id});
  for(const wo of [mine,theirs]) ok(await at(wo,0,'request-skip',{reason:'Neden'}));
  assert.deepEqual((await alerts(boss.cookie)).map(x=>x.record_id),[mine.id]);assert.equal((await alerts(other.cookie)).length,0);
  assert.deepEqual((await alerts(manager.cookie)).map(x=>x.record_id),[theirs.id]);
  const [request]=await pending(mine,boss.cookie), [foreign]=await pending(theirs,boss.cookie);
  assert.deepEqual([request.may_decide,request.project_manager_name,foreign.may_decide,foreign.project_manager_has_account],[true,'Seçilen Yönetici',false,false]);
  fails(await rule(request,'approved',{as:other.cookie}),'NOT_PROJECT_MANAGER',403);
  fails(await rule(foreign,'approved',{as:boss.cookie}),'NOT_PROJECT_MANAGER',403);
  ok(await rule(request,'approved',{as:boss.cookie}));ok(await rule(foreign,'approved',{as:manager.cookie}));
  assert.equal(ok(await get(`/production/work-orders/${mine.id}/document`)).item.cover.project_manager,'Seçilen Yönetici');
 });

 await t.test('Plan change waits for the decision; a decided request survives the replan',async()=>{
  const wo=await workOrder('PRT-4','5',{steps:three()});
  ok(await at(wo,0,'request-skip',{reason:'Neden'}));
  const change=async()=>{const p=await wo.planOf(), cover=Object.fromEntries(['first_article_required','measurement_ratio','cam_revision','cam_archive','design_archive','planned_start_date','target_date','project_manager_id','production_manager_id','quality_manager_id','planning_engineer_id'].map(k=>[k,p[k]??(k==='first_article_required'?false:null)]));
   const pick=op=>Object.fromEntries(['execution','machine_group_id','machine_id','process_type_id','operation_type_id','description','document_no','planned_quantity','notes','sheet','first_piece_waived','first_articles_join'].map(k=>[k,op[k]]));
   return command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:p.version,...cover,reason:'Not eklendi',operations:p.operations.map((op,i)=>({...pick(op),characteristics:[],notes:i===1?'Dikkat':op.notes}))});};
  fails(await change(),'SKIP_REQUEST_PENDING',409);
  ok(await rule((await pending(wo))[0],'rejected',{},'Yapılacak'));
  ok(await change());
  assert.deepEqual(await rows(`SELECT status,operation_id,step_no FROM production.operation_skip_requests WHERE work_order_id=:id`,{id:wo.id}),[{status:'rejected',operation_id:null,step_no:1}]);
 });
});
