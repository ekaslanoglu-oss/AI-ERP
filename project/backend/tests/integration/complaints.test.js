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
import { buildNotificationsRouter } from '../../src/modules/notifications/index.js';
import { buildSearchRouter } from '../../src/modules/search/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Müşteri şikâyetleri (K-142): kayıt, sorumlu, karar, cevap, kapanış kuralları, DÖF, tekrar eden konu, zil, arama, YGG özeti, yetki, eşzamanlı işlem.
test('Customer complaints: record, owner, verdict, answer, close rules, CAPA, repeats, bell: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Objective-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'complaint-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='objective-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter(deps),stockRouter:buildStockRouter({...deps,secret}),notificationsRouter:buildNotificationsRouter(deps),searchRouter:buildSearchRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('complaint-admin@example.test',adminPassword);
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
 let customer, deburring, shipping, me, operator, quality, reader, owner, outsider, other, year, today, first, shipment;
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
 const ship=(s,options)=>command(`/sales/shipments/${s.id}/actions/ship`,{version:s.version,shipped_on:today,waybill_no:'IRS-1',carrier:null},options);
 const K='/quality/complaints', complaintOf=async(id,as)=>ok(await get(K+'/'+id,as)).item;
 const day=offset=>new Date(Date.parse(today+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
 const body=(extra={})=>({customer_id:customer.id,shipment_id:null,part_id:null,received_on:today,channel:'phone',topic:'surface',description:'Kaplamada leke var',owner_user_id:owner.id,due_date:day(7),...extra});
 const create=(extra,options)=>command(K,body(extra),options), made=async extra=>ok(await create(extra),201).item;
 const act=async(id,name,values={},options)=>command(`${K}/${id}/actions/${name}`,{version:(await complaintOf(id)).version,...values},options);
 const bell=async as=>ok(await get('/notifications/notifications',as)).items.filter(x=>x.type.startsWith('complaint_')).map(x=>[x.type,x.record_id]);

 await t.test('Migration, permissions and setup',async()=>{
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('quality.customer_complaints'));
  me=(await get('/auth/me')).data.user;
  for(const code of ['read','manage']) assert.ok(me.permissions.includes('quality.complaints.'+code),code);
  today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});year=Number(today.slice(0,4));
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id, types=(await get('/settings/operation-types')).data.items;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title('Tesviye operatörü'),user_id:null}),201).item,key:'op'};
  quality={...ok(await command('/users/staff',{full_name:'Kalite Örnek',employee_no:'K-01',job_title_id:title('Kalite mühendisi'),user_id:me.id}),201).item,key:'qc'};
  for(const x of [operator,quality]) {ok(await command(`/users/staff/${x.id}/actions/set-pin`,{pin:'739142'}));ok(await shop('/pin',{staff_id:x.id,pin:'739142',new_pin:PIN[x.key]}));}
  deburring=types.find(x=>x.code==='deburring');shipping=types.find(x=>x.code==='shipping');
  reader=await userWith('complaint_reader',['quality.complaints.read']);
  owner=await userWith('complaint_owner',['quality.complaints.read']);outsider=await userWith('complaint_outsider',['quality.risks.read']);
  other=ok(await command('/sales/customers',{code_prefix:'DGR',party:{legal_name:'Diğer Havacılık A.Ş.',tax_id:'3333333333',addresses:[{kind:'billing',address:'Yol 2',city:'Ankara'}]}}),201).item;
 });

 await t.test('Create: rules, permissions, owner must be able to read complaints, same request once',async()=>{
  fails(await get(K,outsider.cookie),'FORBIDDEN',403);fails(await get(K,null),'SESSION_REQUIRED',401);
  fails(await create({},{as:reader.cookie}),'FORBIDDEN',403);fails(await get(K+'/options',reader.cookie),'FORBIDDEN',403);
  const options=ok(await get(K+'/options'));assert.equal(options.response_days,7);
  assert.deepEqual(options.owners.map(x=>x.full_name),['complaint_owner','complaint_reader','Kalite Yöneticisi']);assert.deepEqual(options.customers.map(x=>x.id).sort(),[customer.id,other.id].sort());
  for(const [patch,code] of [[{channel:'x'},'INVALID_COMPLAINT_CHANNEL'],[{topic:'x'},'INVALID_COMPLAINT_TOPIC'],[{description:' '},'INVALID_COMPLAINT_TEXT'],[{received_on:'2026-02-30'},'INVALID_DATE'],[{due_date:day(-1)},'COMPLAINT_DUE_BEFORE_RECEIVED']])
   fails(await create(patch),code,400);
  fails(await create({received_on:day(1)}),'COMPLAINT_DATE_IN_FUTURE',422);fails(await create({owner_user_id:outsider.id}),'COMPLAINT_OWNER_INVALID',422);
  fails(await create({customer_id:'999999'}),'COMPLAINT_CUSTOMER_INVALID',422);
  const key=randomUUID();first=ok(await create({},{key}),201).item;
  assert.deepEqual(ok(await create({},{key}),201).item,first);assert.equal(first.number,`SKY-${year}-0001`);assert.equal(ok(await get(K)).total,1);
 });

 await t.test('Shipment and part: must belong to the customer; the part comes from the shipment',async()=>{
  const wo=await workOrder('PRT-1','10');await make(wo,'10');const prepared=await prepare(wo,'5');
  fails(await create({shipment_id:prepared.id}),'COMPLAINT_SHIPMENT_INVALID',422);
  shipment=ok(await ship(prepared)).item;
  const links=ok(await get(K+'/links?customer_id='+customer.id));
  assert.deepEqual([links.shipments.map(x=>[x.number,x.part_no,x.quantity]),links.parts.map(x=>x.part_no)],[[[shipment.number,'PRT-1','5']],['PRT-1']]);
  assert.deepEqual(ok(await get(K+'/links?customer_id='+other.id)),{parts:[],shipments:[]});
  fails(await create({customer_id:other.id,shipment_id:shipment.id}),'COMPLAINT_SHIPMENT_INVALID',422);fails(await create({customer_id:other.id,part_id:links.parts[0].id}),'COMPLAINT_PART_INVALID',422);
  await workOrder('PRT-2','1',{release:false});const second=ok(await get(K+'/links?customer_id='+customer.id)).parts.find(x=>x.part_no==='PRT-2');
  fails(await create({shipment_id:shipment.id,part_id:second.id}),'COMPLAINT_PART_MISMATCH',422);
  ok(await act(first.id,'update',body({shipment_id:shipment.id})));
  const item=await complaintOf(first.id);
  assert.deepEqual([item.shipment.number,item.part.part_no,item.customer.name,item.owner.name],[shipment.number,'PRT-1','Test Savunma A.Ş.','complaint_owner']);
  fails(await command(`${K}/${first.id}/actions/update`,{version:0,...body()}),'VERSION_CONFLICT',409);
 });

 await t.test('Bell: owner and managers, only when the answer day is near or passed, gone once answered',async()=>{
  assert.deepEqual(await bell(),[]);
  const move=(received,due)=>rows(`UPDATE quality.customer_complaints SET received_on=CAST(:received AS date),due_date=CAST(:due AS date) WHERE id=:id RETURNING id`,{id:first.id,received:day(received),due:day(due)});
  await move(-3,4);assert.deepEqual(await bell(),[]);await move(-4,3);
  for(const as of [undefined,owner.cookie]) assert.deepEqual(await bell(as),[['complaint_due',first.id]]);
  assert.deepEqual(await bell(reader.cookie),[]);
  await move(-10,-1);assert.deepEqual(await bell(owner.cookie),[['complaint_overdue',first.id]]);assert.equal(ok(await get(K+'?status=late')).total,1);
 });

 await t.test('Verdict, action, answer: by the owner or a manager; close needs all of them; no CAPA before "justified"',async()=>{
  const capa=()=>command('/quality/corrective-actions',{customer_complaint_id:first.id,title:'Kaplama lekesi',owner_user_id:me.id,due_date:null});
  assert.deepEqual([(await complaintOf(first.id,owner.cookie)).can_handle,(await complaintOf(first.id,reader.cookie)).can_handle],[true,false]);
  const mine={as:owner.cookie};
  fails(await act(first.id,'decide',{verdict:'justified',reason:'x'},{as:reader.cookie}),'NOT_COMPLAINT_OWNER',403);
  fails(await act(first.id,'decide',{verdict:'justified',reason:' '},mine),'COMPLAINT_REASON_REQUIRED',400);
  fails(await act(first.id,'close',{},mine),'COMPLAINT_VERDICT_REQUIRED',422);fails(await capa(),'COMPLAINT_NOT_JUSTIFIED',422);
  ok(await act(first.id,'decide',{verdict:'unjustified',reason:'Leke nakliyede oluşmuş'},mine));fails(await capa(),'COMPLAINT_NOT_JUSTIFIED',422);
  ok(await act(first.id,'decide',{verdict:'justified',reason:'Banyo sıcaklığı düşükmüş'},mine));
  fails(await act(first.id,'close',{},mine),'COMPLAINT_ACTION_REQUIRED',422);
  ok(await act(first.id,'record-action',{action_taken:'Beş parça yeniden kaplandı'},mine));fails(await act(first.id,'close',{},mine),'COMPLAINT_ANSWER_REQUIRED',422);
  fails(await act(first.id,'record-answer',{answered_on:day(1),answer:'x'},mine),'COMPLAINT_DATE_IN_FUTURE',422);fails(await act(first.id,'record-answer',{answered_on:day(-11),answer:'x'},mine),'COMPLAINT_ANSWER_BEFORE_RECEIVED',422);
  ok(await act(first.id,'record-answer',{answered_on:today,answer:'Yeni parçalar cuma günü gönderilecek'},mine));assert.deepEqual(await bell(),[]);
  fails(await act(first.id,'cancel',{reason:'x'},mine),'FORBIDDEN',403);
  const results=await Promise.all([capa(),capa()]);assert.deepEqual(results.map(x=>x.res.status).sort(),[201,409]);
  const opened=results.find(x=>x.res.status===201).data.item, action=ok(await get('/quality/corrective-actions/'+opened.id)).item;
  assert.deepEqual([action.source_type,action.customer_complaint.number,action.steps.find(x=>x.code==='D2').content],['customer_complaint',first.number,`Müşteri şikâyeti ${first.number} (${customer.code}): Kaplamada leke var`]);
  assert.equal(ok(await get('/quality/corrective-actions?q='+first.number)).total,1);
  fails(await act(first.id,'decide',{verdict:'unjustified',reason:'x'},mine),'COMPLAINT_HAS_CAPA',409);fails(await act(first.id,'cancel',{reason:'x'}),'COMPLAINT_HAS_CAPA',409);
  const {version}=await complaintOf(first.id), both=await Promise.all([1,2].map(()=>command(`${K}/${first.id}/actions/close`,{version},mine)));
  assert.deepEqual(both.map(x=>x.res.status).sort(),[200,409]);
  const item=await complaintOf(first.id,owner.cookie);
  assert.deepEqual([item.status,item.can_handle,item.verdict.value,item.answer.on,item.capa.number],['closed',false,'justified',today,opened.number]);
  fails(await act(first.id,'record-action',{action_taken:'x'}),'COMPLAINT_ENDED',409);
  assert.deepEqual((await rows(`SELECT action FROM core.audit_logs WHERE entity_type='quality.customer_complaints' AND entity_id=:id ORDER BY id`,{id:first.id})).map(x=>x.action.split('.').at(-1)),
   ['created','updated','decided','decided','action-recorded','answered','closed']);
 });

 await t.test('Second complaint, same customer and topic: CAPA is suggested; another topic, another customer or "other" is not a repeat',async()=>{
  const again=await made(), item=await complaintOf(again.id);
  assert.deepEqual([item.repeated,item.capa_suggested,item.previous.map(x=>x.number)],[true,true,[first.number]]);
  for(const extra of [{topic:'delay'},{customer_id:other.id}]) assert.equal((await complaintOf((await made(extra)).id)).repeated,false);
  await made({topic:'other'});assert.equal((await complaintOf((await made({topic:'other'})).id)).repeated,false);
  ok(await act(again.id,'decide',{verdict:'unjustified',reason:'Bizim parçamız değil'}));assert.equal((await complaintOf(again.id)).capa_suggested,false);
  ok(await act(again.id,'record-answer',{answered_on:today,answer:'Parça bizim değil'}));ok(await act(again.id,'close'));
  // İptal edilen şikâyet tekrar sayılmaz.
  const wrong=await made({topic:'packaging'});ok(await act(wrong.id,'cancel',{reason:'Yanlış müşteri'}));assert.equal((await complaintOf((await made({topic:'packaging'})).id)).repeated,false);
 });

 await t.test('Filters, search and management review figures',async()=>{
  assert.equal(ok(await get(K+'?status=all&q=PRT-1')).total,1);assert.equal(ok(await get(K+'?status=cancelled')).total,1);assert.equal(ok(await get(K+'?status=all&topic=delay')).total,1);
  assert.equal(ok(await get(K+'?status=all&customer_id='+other.id)).total,1);fails(await get(K+'?status=x'),'INVALID_FILTER',400);
  const found=async as=>JSON.stringify(ok(await get('/search/search?q='+first.number,as)));
  assert.match(await found(),/"complaint"/);assert.doesNotMatch(await found(outsider.cookie),/SKY-/);
  const review=ok(await command('/quality/management-reviews',{period_from:day(-30),period_to:today,planned_on:today,agenda:null,participant_staff_ids:[quality.id]}),201).item;
  assert.deepEqual(ok(await get('/quality/management-reviews/'+review.id)).item.figures.complaints,{total:7,justified:1,unjustified:1,answered_late:1,open_now:5,late_now:0});
 });
});
