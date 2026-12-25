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
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Kalite hedefleri (K-133): sevkiyatta hesap, tutmayan hedefe açıklama, DÖF, elle sonuç, YGG özeti, yetki ve tekrar istek.
test('Quality objectives: recalculated on shipment, explanation, CAPA, manual results, YGG summary: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Objective-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'objective-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='objective-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter(deps),stockRouter:buildStockRouter({...deps,secret})}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('objective-admin@example.test',adminPassword);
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
 let customer, deburring, shipping, me, operator, quality, reader, explainer, year, today, onTime, defect, returnRate, supplierScore, survey;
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
 const O='/quality/objectives', objectiveOf=async id=>ok(await get(O+'/'+id)).item;
 const act=async(id,name,body={},options)=>command(`${O}/${id}/actions/${name}`,{version:(await objectiveOf(id)).version,...body},options);
 const create=(metric,target,extra={},options)=>command(O,{period_year:year,metric,title:metric,target,owner_staff_id:quality.id,notes:null,...extra},options);
 const last=async id=>{const o=await objectiveOf(id);return [o.result.outcome,o.result.value,o.checks[0].numerator,o.checks[0].denominator];};

 await t.test('Migration, permissions and setup',async()=>{
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['quality.objectives','quality.objective_checks','quality.objective_misses']) assert.ok(foundation.tables.includes(table));
  me=(await get('/auth/me')).data.user;
  for(const code of ['read','manage','explain']) assert.ok(me.permissions.includes('quality.objectives.'+code),code);
  today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});year=Number(today.slice(0,4));
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id, types=(await get('/settings/operation-types')).data.items;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title('Tesviye operatörü'),user_id:null}),201).item,key:'op'};
  quality={...ok(await command('/users/staff',{full_name:'Kalite Örnek',employee_no:'K-01',job_title_id:title('Kalite mühendisi'),user_id:me.id}),201).item,key:'qc'};
  for(const x of [operator,quality]) {ok(await command(`/users/staff/${x.id}/actions/set-pin`,{pin:'739142'}));ok(await shop('/pin',{staff_id:x.id,pin:'739142',new_pin:PIN[x.key]}));}
  deburring=types.find(x=>x.code==='deburring');shipping=types.find(x=>x.code==='shipping');
  reader=await userWith('objective_reader',['quality.objectives.read']);
  explainer=await userWith('objective_explainer',['quality.objectives.read','quality.objectives.explain']);
 });

 await t.test('Create: validation, permissions, one objective per calculated metric and year, no data is neither met nor missed',async()=>{
  fails(await create('on_time_delivery','95',{},{as:reader.cookie}),'FORBIDDEN',403);
  fails(await create('on_time_delivery','101'),'INVALID_TARGET',400);fails(await create('unknown','5'),'INVALID_METRIC',400);fails(await create('manual','5',{unit:'puan'}),'INVALID_DIRECTION',400);
  const key=randomUUID();
  onTime=ok(await create('on_time_delivery','95',{},{key}),201).item;
  assert.equal(ok(await create('on_time_delivery','95',{},{key}),201).item.id,onTime.id);
  assert.equal(onTime.number,`HDF-${year}-0001`);
  fails(await create('on_time_delivery','90'),'OBJECTIVE_EXISTS',409);
  defect=ok(await create('defect_rate','5'),201).item;returnRate=ok(await create('return_rate','1.5'),201).item;supplierScore=ok(await create('supplier_score','80'),201).item;
  const o=await objectiveOf(onTime.id);
  assert.deepEqual([o.direction,o.unit,o.target,o.result,o.explanation_waiting,o.misses.length],['min','%','95',{outcome:'no_data',value:null,on:today},false,0]);
  // Geçen yılın hedefi bu yılın sevkiyatından etkilenmez.
  ok(await create('on_time_delivery','95',{period_year:year-1}),201);
 });

 let first,second;
 await t.test('Shipment recalculates: on time, defects (each part counted once), returns; a replayed ship command adds nothing',async()=>{
  const wo=await workOrder('PRT-1','10');
  await make(wo,'8',{nonconforming_quantity:'2',nonconformance_description:'Çap büyük'});
  first=await prepare(wo,'5');const key=randomUUID();
  const checks=(await objectiveOf(onTime.id)).checks.length, version=(await objectiveOf(onTime.id)).version;
  ok(await ship(first,{key}));ok(await ship(first,{key}));
  const o=await objectiveOf(onTime.id);
  assert.equal(o.checks.length,checks+1);assert.equal(o.version,version);
  assert.deepEqual([o.checks[0].source,o.checks[0].shipment.id,o.checks[0].created_by],['shipment',first.id,'Kalite Yöneticisi']);
  assert.deepEqual(await last(onTime.id),['met','100','1','1']);
  assert.deepEqual(await last(defect.id),['missed','20','2','10']);
  assert.deepEqual(await last(returnRate.id),['met','0','0','5']);
  assert.deepEqual((await last(supplierScore.id))[0],'no_data');
  assert.equal(ok(await get(O+'?year='+(year-1))).items[0].result.outcome,'no_data');
  // İkinci iş emri termininden sonra gider.
  const late=await workOrder('PRT-2','10');await make(late,'10');
  await rows(`UPDATE sales.orders SET due_date=CAST(:d AS date)-1 WHERE id=:id RETURNING id`,{d:today,id:late.order_id});
  second=await prepare(late,'10');ok(await ship(second));
  assert.deepEqual(await last(onTime.id),['missed','50','1','2']);
  assert.deepEqual(await last(defect.id),['missed','10','2','20']);
 });

 await t.test('Missed objective: one ongoing record, dashboard list, explanation required, CAPA only after it, recovery ends it',async()=>{
  let d=await objectiveOf(defect.id);
  assert.deepEqual([d.misses.length,d.explanation_waiting,d.misses[0].first.value,d.misses[0].recovered_on],[1,true,'20',null]);
  assert.deepEqual(ok(await get(O+'?attention=explanation')).items.map(x=>x.id).sort(),[onTime.id,defect.id].sort());
  const miss=d.misses[0], text={miss_id:miss.id,cause:'Takım aşınması',plan:'Takım ömrü takip edilecek'};
  const owner=ok(await get('/quality/corrective-actions/owners')).items[0];
  const capa=()=>command('/quality/corrective-actions',{objective_miss_id:miss.id,title:'Hatalı parça',owner_user_id:owner.id,due_date:null});
  fails(await capa(),'EXPLANATION_REQUIRED',422);fails(await act(defect.id,'close',{note:'Yıl bitti'}),'EXPLANATION_REQUIRED',422);
  fails(await act(defect.id,'explain',text,{as:reader.cookie}),'FORBIDDEN',403);
  fails(await act(defect.id,'explain',{...text,plan:' '}),'INVALID_PLAN',400);
  fails(await act(onTime.id,'explain',text),'MISS_NOT_FOUND',422);
  ok(await act(defect.id,'explain',text,{as:explainer.cookie}));
  const opened=ok(await capa(),201).item;fails(await capa(),'CAPA_EXISTS',409);
  const detail=ok(await get('/quality/corrective-actions/'+opened.id)).item;
  assert.deepEqual([detail.source_type,detail.objective_miss.objective.number],['objective',defect.number]);
  assert.match(detail.steps.find(s=>s.code==='D2').content,/Takım aşınması/);
  d=await objectiveOf(defect.id);
  assert.deepEqual([d.explanation_waiting,d.misses[0].explanation.by,d.misses[0].capa.number],[false,'objective_explainer',opened.number]);
  // Hedef değer değişince son durum yeni hedefe göre yazılır; tutunca dönem biter, yeniden tutmazsa yeni açıklama istenir.
  const change=async target=>ok(await act(defect.id,'update',{title:'Hatalı parça',target,owner_staff_id:quality.id,notes:null}));
  await change('12');d=await objectiveOf(defect.id);
  assert.deepEqual([d.result.outcome,d.misses.length,d.misses[0].recovered_on],['met',1,today]);
  await change('5');d=await objectiveOf(defect.id);
  assert.deepEqual([d.misses.length,d.explanation_waiting],[2,true]);
  await assert.rejects(rows(`UPDATE quality.objective_checks SET note='x' RETURNING id`),/değiştirilemez/);
 });

 await t.test('Customer return and supplier score: recalculate on request; version conflict; concurrent shipments',async()=>{
  ok(await command('/sales/returns',{shipment_id:first.id,quantity:'3',reason:'Çizik',customer_reference:null}),201);
  ok(await act(returnRate.id,'recalculate'));
  assert.deepEqual(await last(returnRate.id),['missed','20','3','15']);
  // Yılın yalnız tamamlanan değerlendirmeleri sayılır: (90 + 65) / 2.
  for(const [name,score,grade,y,done] of [['Metal A.Ş.',90,'A',year,true],['Kaplama Ltd.',65,'B',year,true],['Taslak Ltd.',10,'C',year,false],['Eski Ltd.',20,'C',year-1,true]]) {
   const supplier=ok(await command('/purchasing/suppliers',{party:{legal_name:name}}),201).item;
   await rows(`INSERT INTO purchasing.supplier_evaluations(supplier_id,period_year,status,price_score,communication_score,criteria,score,grade,completed_at,completed_by)
    VALUES(:id,:y,:status,3,3,'{}',:score,:grade,CASE WHEN :done THEN now() END,CASE WHEN :done THEN CAST(:me AS bigint) END) RETURNING id`,{id:supplier.id,y,status:done?'completed':'draft',score,grade,done,me:me.id});
  }
  ok(await act(supplierScore.id,'recalculate'));assert.deepEqual(await last(supplierScore.id),['missed','77.5','155','2']);
  fails(await command(`${O}/${returnRate.id}/actions/recalculate`,{version:0}),'VERSION_CONFLICT',409);
  fails(await act(returnRate.id,'record-result',{value:'1',measured_on:today,note:null}),'RESULT_IS_CALCULATED',422);
  const a=await workOrder('PRT-3','4'), b=await workOrder('PRT-4','4');await make(a,'4');await make(b,'4');
  const [x,y]=[await prepare(a,'4'),await prepare(b,'4')];
  for(const r of await Promise.all([ship(x),ship(y)])) ok(r);
  assert.deepEqual(await last(onTime.id),['missed','75','3','4']);
  assert.equal((await objectiveOf(onTime.id)).misses.length,1);
 });

 await t.test('Manual objective: result entry rules; YGG figures; close and cancel',async()=>{
  survey=ok(await create('manual','80',{title:'Müşteri anketi',direction:'min',unit:'puan'}),201).item;
  assert.equal((await objectiveOf(survey.id)).result.outcome,'no_data');
  fails(await act(survey.id,'recalculate'),'RESULT_IS_MANUAL',422);
  fails(await act(survey.id,'record-result',{value:'85',measured_on:(year+1)+'-12-31',note:null}),'MEASURED_IN_FUTURE',422);
  ok(await act(survey.id,'record-result',{value:'85.5',measured_on:today,note:'12 müşteri'}));
  fails(await act(survey.id,'record-result',{value:'70',measured_on:year-1+'-01-01',note:null}),'MEASURED_BEFORE_LAST',422);
  assert.deepEqual(await last(survey.id),['met','85.5',null,null]);
  const review=ok(await command('/quality/management-reviews',{period_from:year+'-01-01',period_to:today,planned_on:today,agenda:null,participant_staff_ids:[quality.id]}),201).item;
  const f=ok(await get('/quality/management-reviews/'+review.id)).item.figures.objectives;
  assert.deepEqual([f.total,f.met,f.missed,f.no_data],[5,1,4,0]);
  assert.deepEqual(f.items.find(i=>i.number===onTime.number),{number:onTime.number,year,title:'on_time_delivery',direction:'min',target:'95',unit:'%',value:'75',outcome:'missed'});
  ok(await act(survey.id,'close',{note:'Yıl bitti'}));fails(await act(survey.id,'close',{note:'Yıl bitti'}),'OBJECTIVE_ENDED',409);
  // İptal edilen ölçünün yerine yenisi açılabilir; iptal edilen hedef sevkiyatta hesaplanmaz.
  ok(await act(returnRate.id,'cancel',{note:'Yanlış hedef'}));ok(await create('return_rate','25'),201);
  assert.equal(ok(await get(O+'?status=all&limit=100')).total,7);
  assert.ok((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE entity_type='quality.objectives'`))[0].n>=12);
 });
});
