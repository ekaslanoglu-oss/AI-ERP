// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
// Katı karşılaştırmalı doğrulama fonksiyonları.
import assert from 'node:assert/strict';
// Benzersiz Idempotency-Key üretimi.
import { randomUUID } from 'node:crypto';
// Gerçek test DB bağlantısı.
import { Sequelize } from 'sequelize';
// Ortak bağlantı ayarları.
import settings from '../../config/values.cjs';
// Model kayıt fonksiyonu.
import { initModels } from '../../src/models/index.js';
// Test edilecek uygulama fabrikası.
import { createApp } from '../../src/app.js';
// Auth ve diğer router'lar.
import { buildAuthRouter,bootstrapAdmin,buildAuthenticator,requestGuard,requirePermission } from '../../src/modules/auth/index.js';
import { buildAuditRouter } from '../../src/modules/audit/index.js';
import { buildUsersRouter } from '../../src/modules/users/index.js';
import { buildSettingsRouter } from '../../src/modules/settings/index.js';
import { buildAccountingRouter } from '../../src/modules/accounting/index.js';
import { buildSalesRouter } from '../../src/modules/sales/index.js';
import { buildProductionRouter } from '../../src/modules/production/index.js';
// Test DB adresi ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Ana test: tanımlar, personel, iş emri planı, üretime açma ve FRM-10 verisi.
test('Work order planning, definitions and staff: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Routing-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'routing-admin@example.test',fullName:'Planlama Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='routing-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('routing-admin@example.test',adminPassword);
 const command=(path,body,{as=cookie,key=randomUUID()}={})=>request(path,{method:'POST',body,cookie:as,key});
 const get=(path,as=cookie)=>request(path,{cookie:as});
 const ok=(result,status=200)=>{assert.equal(result.res.status,status,JSON.stringify(result.data));return result.data;};
 // Yardımcılar: sipariş kurulumu.
 let customer, quote, heat, coating, wo1, wo2, wo3, cnc, kmp, fiveAxis, milling, faProduction, staffA, staffB, plan1;
 const orderFor=async(po,{lot=null}={})=>{
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:po,quote_line_ids:[quote.lines[0].id]}),201);
  const order=(await get('/sales/orders/'+converted.item.id)).data.item, line=order.lines[0];
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:po,order_date:order.order_date,due_date:'2031-03-01',delivery_place:null,freight_by:null,
   payment_terms:null,notes:null,lines:[{id:line.id,quote_line_id:line.quote_line_id,quantity:line.quantity,due_date:null,lot_no:lot,material_grade:'AL 7075',material_size:'6x100x105',
    processes:[{process_type_id:heat.id,stage:'pre',standard:'AMS 2770'},{process_type_id:coating.id,stage:'post'}]}]}));
  const saved=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:saved.version}));
  return (await get('/sales/orders/'+order.id)).data.item;
 };
 const planOf=async(id,as=cookie)=>(await get(`/production/work-orders/${id}/plan`,as)).data.item;
 const planBody=(plan,changes={})=>({version:plan.version,first_article_required:plan.first_article_required,measurement_ratio:plan.measurement_ratio,
  cam_revision:plan.cam_revision,cam_archive:plan.cam_archive,design_archive:plan.design_archive,planned_start_date:plan.planned_start_date,target_date:plan.target_date,
  project_manager_id:plan.project_manager_id,production_manager_id:plan.production_manager_id,quality_manager_id:plan.quality_manager_id,planning_engineer_id:plan.planning_engineer_id,
  operations:plan.operations.map(op=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
   machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,process_standard:op.process_standard,sheet:op.sheet})),...changes});

 await t.test('Migration adds definitions, seeds and eight permissions',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['production.work-orders.update','production.work-orders.release','settings.machines.read','settings.machines.update','settings.operation-types.read',
   'settings.operation-types.update','users.staff.read','users.staff.update']) assert.ok(me.permissions.includes(code),code);
  assert.deepEqual((await get('/settings/machine-groups')).data.items.map(x=>x.code),['3X','4X','5X','TORNA']);
  const types=(await get('/settings/operation-types')).data.items;
  assert.equal(types.length,27);assert.ok(types.find(x=>x.code==='first_article_production').requires_machine_group);
  // Yapılış işaretleri (K-058): fason siparişi yalnız fason; talaşlı ve elle türler ikisi; sipariş/sevk ve kontrol yalnız içeride.
  const flags=name=>{const x=types.find(type=>type.name===name);return [x.in_house_allowed,x.subcontract_allowed];};
  assert.deepEqual([flags('Fason sipariş'),flags('Frezeleme'),flags('Tesviye'),flags('Son kontrol'),flags('Sevkiyat')],[[false,true],[true,true],[true,true],[true,false],[true,false]]);
  // Ölçü alınır (K-073): talaşlı ve kontrol türleri evet, Görsel kontrol ve elle/sipariş türleri hayır.
  const measurable=name=>types.find(type=>type.name===name).measurable;
  assert.deepEqual(['Frezeleme','Son kontrol','CMM ölçüm','Görsel kontrol','Tesviye','Sevkiyat'].map(measurable),[true,true,true,false,false,false]);
  assert.equal((await get('/users/job-titles')).data.items.length,11);
 });

 await t.test('Definitions: machines, operation types, job titles and staff with uniqueness and audit',async()=>{
  fiveAxis=(await get('/settings/machine-groups')).data.items.find(x=>x.code==='5X');
  cnc=ok(await command('/settings/machines',{code:'cnc-002',name:'Örnek 5 eksen',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  assert.equal(cnc.code,'CNC-002');assert.equal(cnc.machine_group_name,'5 eksen');
  assert.equal((await command('/settings/machines',{code:'CNC-002',name:null,kind:'machine',machine_group_id:fiveAxis.id})).data.error,'DUPLICATE_CODE');
  // Tezgâh grupsuz açılamaz (plandaki Tezgâh kutusu makineleri grubun altında listeler).
  assert.equal((await command('/settings/machines',{code:'CNC-009',name:null,kind:'machine',machine_group_id:null})).data.error,'MACHINE_GROUP_REQUIRED_FOR_MACHINE');
  assert.equal((await command('/settings/machines',{code:'KMP-05',name:'Kumpas',kind:'measuring',machine_group_id:fiveAxis.id})).data.error,'INVALID_MACHINE_GROUP');
  kmp=ok(await command('/settings/machines',{code:'KMP-05',name:'Kumpas',kind:'measuring',machine_group_id:null}),201).item;
  const types=(await get('/settings/operation-types')).data.items;
  milling=types.find(x=>x.name==='Frezeleme');faProduction=types.find(x=>x.code==='first_article_production');
  const final=types.find(x=>x.code==='final_inspection');
  assert.equal((await command(`/settings/operation-types/${final.id}/actions/update`,{version:final.version,name:'Son kontrol',category:'manual',requires_machine_group:false,in_house_allowed:true,subcontract_allowed:false,measurable:true,active:true})).data.error,'READ_ONLY_FIELD');
  assert.equal((await command(`/settings/operation-types/${final.id}/actions/update`,{version:final.version,name:'Son kontrol',category:'inspection',requires_machine_group:false,in_house_allowed:false,subcontract_allowed:false,measurable:true,active:true})).data.error,'EXECUTION_REQUIRED');
  ok(await command(`/settings/operation-types/${final.id}/actions/update`,{version:final.version,name:'Son kontrol (CMM)',category:'inspection',requires_machine_group:false,in_house_allowed:true,subcontract_allowed:false,measurable:true,active:true}));
  assert.equal((await command('/settings/operation-types',{name:'frezeleme',category:'machining',requires_machine_group:true,in_house_allowed:true,subcontract_allowed:true,measurable:true})).data.error,'DUPLICATE_NAME');
  const titles=(await get('/users/job-titles')).data.items;
  const productionManager=titles.find(x=>x.name==='Üretim müdürü'), qualityManager=titles.find(x=>x.name==='Kalite müdürü');
  staffA=ok(await command('/users/staff',{full_name:'Ali Örnek',employee_no:'S-001',job_title_id:productionManager.id,user_id:null}),201).item;
  staffB=ok(await command('/users/staff',{full_name:'Ayşe Deneme',employee_no:null,job_title_id:qualityManager.id,user_id:null}),201).item;
  assert.equal(staffA.job_title_name,'Üretim müdürü');
  assert.equal((await command('/users/staff',{full_name:'Başka',employee_no:'S-001',job_title_id:productionManager.id,user_id:null})).data.error,'DUPLICATE_EMPLOYEE_NO');
  const me=(await get('/auth/me')).data.user;
  ok(await command(`/users/staff/${staffB.id}/actions/update`,{version:staffB.version,full_name:'Ayşe Deneme',employee_no:null,job_title_id:qualityManager.id,user_id:me.id,active:true}));
  assert.equal((await command('/users/staff',{full_name:'Üçüncü',employee_no:null,job_title_id:qualityManager.id,user_id:me.id})).data.error,'USER_ALREADY_LINKED');
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE action LIKE 'settings.machine%' OR action LIKE 'users.staff%' OR action LIKE 'settings.operation-type%' ORDER BY id`)).map(r=>r.action);
  assert.deepEqual(actions,['settings.machine.created','settings.machine.created','settings.operation-type.updated','users.staff.created','users.staff.created','users.staff.updated']);
 });

 await t.test('Setup: profile defaults from staff, accepted quote and confirmed orders',async()=>{
  const processTypes=(await get('/settings/process-types')).data.items;
  heat=processTypes.find(x=>x.name==='Isıl işlem');coating=processTypes.find(x=>x.name==='Kaplama');
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',default_production_manager_id:staffA.id,default_quality_manager_id:staffB.id,
   bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const profile=(await get('/settings/company-profile')).data.item;
  assert.deepEqual([profile.wo_form_code,profile.wo_form_published_on,profile.default_production_manager_id],['FRM-10','2023-05-22',staffA.id]);
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'1111111111',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item;
  const detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-100',description:'Kapak',drawing_revision:'R00',quantity:'500',unit_price:'10'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  quote=(await get('/sales/quotes/'+created.id)).data.item;
  const first=await orderFor('PO-A'), second=await orderFor('PO-B',{lot:'LS009'}), third=await orderFor('PO-C',{lot:'LS010'});
  [wo1,wo2,wo3]=[first,second,third].map(order=>order.lines[0].work_order);
 });

 await t.test('Method template: lifecycle steps, first article and the order line external processes in place',async()=>{
  const template=(await get(`/production/work-orders/${wo1.id}/plan-template?source=method&method=in_house&first_article=true`)).data.item;
  const types=new Map((await get('/settings/operation-types')).data.items.map(x=>[x.id,x.name]));
  const names=template.operations.map(op=>op.execution==='external_process'?(op.process_type_id===heat.id?'Isıl işlem':'Kaplama'):types.get(op.operation_type_id));
  assert.deepEqual(names,['Hammadde siparişi','Hammadde girdi kontrol','İlk ürün üretimi','İlk ürün kontrolü','Isıl işlem','Tesviye','Kaplama','Son kontrol (CMM)','Paketleme','Sevkiyat']);
  // K-070: siparişte yazılan standart dış proses adımına gelir (kaplamada standart yazılmamış).
  assert.deepEqual(template.operations.filter(op=>op.execution==='external_process').map(op=>op.process_standard),['AMS 2770',null]);
  const purchase=(await get(`/production/work-orders/${wo3.id}/plan-template?source=method&method=purchase`)).data.item;
  assert.deepEqual(purchase.operations.map(op=>types.get(op.operation_type_id)),['Parça siparişi','Girdi kontrol','Son kontrol (CMM)','Paketleme','Sevkiyat']);
  // K-069: hazır alım şablonunun baş adımları Hazır alım yapılışıyla gelir.
  assert.deepEqual(purchase.operations.map(op=>op.execution),['purchase','purchase','in_house','in_house','in_house']);
  assert.equal((await get(`/production/work-orders/${wo1.id}/plan-template?source=method&method=other`)).data.error,'INVALID_FILTER');
  // Şablonu ve iki frezeleme operasyonunu (föylü) kaydet.
  plan1=await planOf(wo1.id);
  // K-069: kapakta imalat yöntemi yok.
  assert.deepEqual([plan1.status,'method' in plan1,plan1.operations.length,plan1.line.lot_no],['planned',false,0,null]);
  const operations=[...template.operations.slice(0,5),
   {execution:'in_house',operation_type_id:milling.id,process_type_id:null,machine_group_id:null,machine_id:cnc.id,description:'1.OP',document_no:'PRT-100',planned_quantity:'500',notes:null,
    sheet:{sequence_label:'1. Operasyon',vise_no:'MNG-02',cycle_minutes:'5',setup_minutes:'120',raw_material_size:'6x100x105',measurement_ratio:'20',sub_operations:['Mengene bağlama','Kaba boşaltma','Finiş']}},
   ...template.operations.slice(5)];
  const body=planBody(plan1,{first_article_required:true,measurement_ratio:'100',cam_revision:'C1',target_date:'2027-02-20',
   production_manager_id:staffA.id,quality_manager_id:staffB.id,operations});
  // Hazır alım adımında talaşlı işlem, kontrolde föy, makine–grup uyuşmazlığı, ondalık sayı (float) reddedilir; kapakta yöntem alanı yok (K-069).
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...body,operations:operations.map((op,i)=>i===5?{...op,execution:'purchase',sheet:null}:op)})).data.error,'PURCHASE_STEP_NOT_ALLOWED');
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...body,method:'in_house'})).data.error,'UNKNOWN_FIELD');
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...body,operations:operations.map((op,i)=>i===1?{...op,sheet:{notes:'x'}}:op)})).data.error,'SHEET_NOT_ALLOWED');
  const torna=(await get('/settings/machine-groups')).data.items.find(x=>x.code==='TORNA');
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...body,operations:operations.map((op,i)=>i===5?{...op,machine_group_id:torna.id}:op)})).data.error,'MACHINE_GROUP_MISMATCH');
  // Grup seçiliyse grupsuz makine/ekipman da seçilemez (ör. 3 eksen seçilince yalnız 3 eksen tezgâhları).
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...body,operations:operations.map((op,i)=>i===5?{...op,machine_group_id:fiveAxis.id,machine_id:kmp.id}:op)})).data.error,'MACHINE_GROUP_MISMATCH');
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...body,measurement_ratio:100})).data.error,'INVALID_MEASUREMENT_RATIO');
  // K-058: yalnız içeride işaretli tür (girdi kontrol) fason yapılışla, yalnız fason işaretli tür (fason sipariş) içeride yapılışla kaydedilemez; frezeleme fason olabilir.
  const subOrder=(await get('/settings/operation-types')).data.items.find(x=>x.code==='subcontract_order');
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...body,operations:operations.map((op,i)=>i===1?{...op,execution:'subcontract'}:op)})).data.error,'OPERATION_EXECUTION_NOT_ALLOWED');
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...body,operations:operations.map((op,i)=>i===1?{...op,operation_type_id:subOrder.id}:op)})).data.error,'OPERATION_EXECUTION_NOT_ALLOWED');
  const fasonTemplate=(await get(`/production/work-orders/${wo1.id}/plan-template?source=method&method=subcontract`)).data.item;
  assert.deepEqual(fasonTemplate.operations.slice(0,2).map(op=>op.execution),['subcontract','in_house']);
  const key=randomUUID(), saved=ok(await command(`/production/work-orders/${wo1.id}/actions/update-plan`,body,{key}));
  const replay=await command(`/production/work-orders/${wo1.id}/actions/update-plan`,body,{key});
  assert.equal(replay.res.headers.get('idempotency-replayed'),'true');assert.deepEqual(replay.data,saved);
  plan1=await planOf(wo1.id);
  assert.deepEqual([plan1.first_article_required,plan1.measurement_ratio,plan1.operations.length],[true,'100.00',11]);
  assert.deepEqual(plan1.operations[5].sheet.sub_operations,['Mengene bağlama','Kaba boşaltma','Finiş']);
  assert.equal(plan1.operations[5].sheet.setup_minutes,'120');
  // Değişiklik yoksa sürüm artmaz.
  const same=ok(await command(`/production/work-orders/${wo1.id}/actions/update-plan`,planBody(plan1)));
  assert.equal(same.item.version,plan1.version);
 });

 await t.test('Release requires lot no, machine group and material declaration (no method, K-069); concurrent releases have one winner',async()=>{
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/release`,{version:plan1.version})).data.error,'MATERIAL_READY_REQUIRED');
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/release`,{version:plan1.version,material_ready:true})).data.error,'LOT_NO_REQUIRED');
  const order=(await get('/sales/orders/'+plan1.order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/lines/${order.lines[0].id}/actions/update`,{version:order.version,lot_no:'LS008',material_grade:'AL 7075',material_size:'6x100x105',
   processes:order.lines[0].processes.map(p=>({process_type_id:p.process_type_id,stage:p.stage,standard:p.standard,notes:p.notes}))}));
  // İlk ürün üretimi ve frezeleme tezgâh grubu ister.
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/release`,{version:plan1.version,material_ready:true})).data.error,'MACHINE_GROUP_REQUIRED');
  ok(await command(`/production/work-orders/${wo1.id}/actions/update-plan`,planBody(plan1,{operations:planBody(plan1).operations.map(op=>[milling.id,faProduction.id].includes(op.operation_type_id)?{...op,machine_group_id:fiveAxis.id}:op)})));
  plan1=await planOf(wo1.id);
  // K-070: plan siparişteki dış prosesleri adıyla gösterir; dış proses adımında uygulanacak standart üretime açmadan önce zorunlu, başka adımda yazılamaz.
  assert.deepEqual(plan1.line.processes.map(p=>[p.name,p.stage,p.standard]),[['Isıl işlem','pre','AMS 2770'],['Kaplama','post',null]]);
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/release`,{version:plan1.version,material_ready:true})).data.error,'PROCESS_STANDARD_REQUIRED');
  const withStandards=planBody(plan1).operations.map(op=>op.process_type_id===heat.id?{...op,process_standard:'AMS 2770'}:op.process_type_id===coating.id?{...op,process_standard:'MIL-A-8625 Tip II'}:op);
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,planBody(plan1,{operations:withStandards.map((op,i)=>i===0?{...op,process_standard:'X'}:op)}))).data.error,'INVALID_PROCESS_STANDARD');
  ok(await command(`/production/work-orders/${wo1.id}/actions/update-plan`,planBody(plan1,{operations:withStandards})));
  plan1=await planOf(wo1.id);
  assert.deepEqual(plan1.operations.filter(op=>op.execution==='external_process').map(op=>op.process_standard),['AMS 2770','MIL-A-8625 Tip II']);
  const results=await Promise.all([1,2].map(()=>command(`/production/work-orders/${wo1.id}/actions/release`,{version:plan1.version,material_ready:true})));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[200,409]);
  plan1=await planOf(wo1.id);
  assert.equal(plan1.status,'released');assert.ok(plan1.released_at);assert.ok(plan1.material_ready_confirmed_at);
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/release`,{version:plan1.version,material_ready:true})).data.error,'WORK_ORDER_NOT_PLANNED');
  // Üretimdeki planda değişiklik gerekçe ister.
  const change=planBody(plan1,{cam_revision:'C2'});
  assert.equal((await command(`/production/work-orders/${wo1.id}/actions/update-plan`,change)).data.error,'REASON_REQUIRED');
  ok(await command(`/production/work-orders/${wo1.id}/actions/update-plan`,{...change,reason:'CAM programı güncellendi'}));
  const [entry]=await rows(`SELECT reason,before,after FROM core.audit_logs WHERE action='production.work-order.plan-updated' ORDER BY id DESC LIMIT 1`);
  assert.equal(entry.reason,'CAM programı güncellendi');assert.deepEqual([entry.before.cam_revision,entry.after.cam_revision],['C1','C2']);
 });

 await t.test('Previous work order template copies the plan; purchase work order releases without machines',async()=>{
  const history=ok(await get('/production/work-orders/'+wo2.id+'/route-history?limit=10'));
  assert.ok(history.items.some(w=>w.id===wo1.id&&w.steps===11));
  assert.ok(!history.items.some(w=>w.id===wo2.id));
  const pick='/production/work-orders/'+wo2.id+'/plan-template?source=previous&source_id=';
  assert.equal(ok(await get(pick+wo1.id)).item.source_id,wo1.id);
  assert.equal((await get(pick+wo2.id)).res.status,404);
  const previous=(await get(`/production/work-orders/${wo2.id}/plan-template?source=previous`)).data.item;
  assert.equal(previous.work_order_number,wo1.number);assert.equal('method' in previous,false);
  assert.equal(previous.operations.length,11);assert.equal(previous.operations[5].sheet.vise_no,'MNG-02');
  // Pasif makine şablonda boşalır.
  ok(await command(`/settings/machines/${cnc.id}/actions/update`,{version:cnc.version,code:'CNC-002',name:'Örnek 5 eksen',kind:'machine',machine_group_id:fiveAxis.id,active:false}));
  const again=(await get(`/production/work-orders/${wo2.id}/plan-template?source=previous`)).data.item;
  assert.equal(again.operations[5].machine_id,null);
  // Hazır alım adımlı iş emri: yöntem seçilmeden, tezgâhsız üretime açılır (K-069); method sütunu yazılmaz.
  const plan3=await planOf(wo3.id);
  const purchase=(await get(`/production/work-orders/${wo3.id}/plan-template?source=method&method=purchase`)).data.item;
  ok(await command(`/production/work-orders/${wo3.id}/actions/update-plan`,planBody(plan3,{operations:purchase.operations})));
  let saved=await planOf(wo3.id);
  assert.deepEqual(saved.operations.slice(0,2).map(op=>op.execution),['purchase','purchase']);
  // K-070: siparişteki dış prosesler (ısıl işlem, kaplama) işlem sırasında yoksa üretime açılmaz.
  assert.equal((await command(`/production/work-orders/${wo3.id}/actions/release`,{version:saved.version,material_ready:true})).data.error,'ORDER_PROCESS_MISSING');
  const external=(id,standard)=>({execution:'external_process',operation_type_id:null,process_type_id:id,machine_group_id:null,machine_id:null,description:null,document_no:null,
   planned_quantity:null,notes:null,process_standard:standard,sheet:null});
  const ops=planBody(saved).operations;
  ok(await command(`/production/work-orders/${wo3.id}/actions/update-plan`,planBody(saved,{operations:[...ops.slice(0,2),external(heat.id,'AMS 2770'),...ops.slice(2,3),external(coating.id,'MIL-A-8625 Tip II'),...ops.slice(3)]})));
  saved=await planOf(wo3.id);
  ok(await command(`/production/work-orders/${wo3.id}/actions/release`,{version:saved.version,material_ready:true}));
  assert.deepEqual((await rows(`SELECT status,method FROM production.work_orders WHERE id=${Number(wo3.id)}`))[0],{status:'released',method:null});
 });

 await t.test('FRM-10 document, list summary, permissions and cancelling a released work order',async()=>{
  const doc=(await get(`/production/work-orders/${wo1.id}/document`)).data.item;
  assert.deepEqual([doc.form.code,doc.form.revision,doc.cover.work_order_number,doc.cover.first_article,doc.cover.lot_no,doc.cover.production_manager,doc.cover.quality_manager],
   ['FRM-10','00',wo1.number,true,'LS008','Ali Örnek','Ayşe Deneme']);
  assert.equal(doc.operations.length,11);
  // Talaşlı föy: ilk ürün üretimi ve frezeleme (iki talaşlı adım).
  assert.deepEqual(doc.sheets.map(s=>s.sequence_label),['1. Operasyon','1. Operasyon']);
  assert.equal(doc.sheets[1].raw_material_size,'6x100x105');
  assert.ok(!JSON.stringify(doc).includes('unit_price'));
  const group=(await get('/production/work-orders')).data.items.find(g=>g.order.customer_po==='PO-A');
  assert.equal(group.work_orders[0].status,'released');
  assert.equal(group.work_orders[0].routing_summary,'İlk ürün üretimi → Isıl işlem → Frezeleme → Tesviye → Kaplama');
  // Yalnız okuma izni: plan ve form okunur; düzenleme, üretime açma ve tanımlar 403.
  const role=ok(await command('/users/roles',{code:'viewer',name:'İzleyici'}),201).item;
  ok(await command(`/users/roles/${role.id}/actions/assign-permissions`,{version:role.version,permission_codes:['production.work-orders.read']}));
  ok(await command('/users/users',{email:'viewer@example.test',full_name:'İzleyici',role_codes:['viewer'],temporary_password:'Gecici-parola-2026!'}),201);
  const first=await login('viewer@example.test','Gecici-parola-2026!');
  ok(await request('/auth/password/change',{method:'POST',body:{current_password:'Gecici-parola-2026!',new_password:'Kisisel-parola-2026!'},cookie:first}));
  const viewer=await login('viewer@example.test','Kisisel-parola-2026!');
  assert.equal((await get(`/production/work-orders/${wo1.id}/plan`,viewer)).res.status,200);
  assert.equal((await get('/production/work-orders/plan-options',viewer)).res.status,200);
  assert.equal((await command(`/production/work-orders/${wo2.id}/actions/update-plan`,planBody(await planOf(wo2.id)),{as:viewer})).res.status,403);
  assert.equal((await command(`/production/work-orders/${wo2.id}/actions/release`,{version:0,material_ready:true},{as:viewer})).res.status,403);
  assert.equal((await get('/settings/machines',viewer)).res.status,403);
  assert.equal((await get('/users/staff',viewer)).res.status,403);
  // Üretimdeki iş emri, kalem iptaliyle gerekçeli iptal edilir.
  const order=(await get('/sales/orders/'+plan1.order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/lines/${order.lines[0].id}/actions/cancel`,{version:order.version,reason:'Müşteri iptali'}));
  assert.equal((await planOf(wo1.id)).status,'cancelled');
 });

 await t.test('Definitions: an unused record is deleted with audit; used and system records are refused',async()=>{
  // Kullanılmamış makine silinir; değerleri audit'te kalır.
  const spare=ok(await command('/settings/machines',{code:'TMP-01',name:'Geçici',kind:'other',machine_group_id:null}),201).item;
  assert.equal((await command(`/settings/machines/${spare.id}/actions/delete`,{version:spare.version+1})).data.error,'VERSION_CONFLICT');
  const key=randomUUID(), removed=await command(`/settings/machines/${spare.id}/actions/delete`,{version:spare.version},{key});
  assert.deepEqual([removed.res.status,removed.data.deleted,removed.data.id],[200,true,spare.id]);
  // Aynı anahtarla tekrar: ikinci kez silmez, aynı yanıt.
  const replay=await command(`/settings/machines/${spare.id}/actions/delete`,{version:spare.version},{key});
  assert.equal(replay.res.headers.get('idempotency-replayed'),'true');
  assert.ok(!(await get('/settings/machines')).data.items.some(x=>x.id===spare.id));
  assert.equal((await command(`/settings/machines/${spare.id}/actions/delete`,{version:spare.version})).res.status,404);
  const [log]=await rows(`SELECT before FROM core.audit_logs WHERE action='settings.machine.deleted' AND entity_id=:id`,{id:spare.id});
  assert.deepEqual([log.before.code,log.before.name,log.before.active],['TMP-01','Geçici',true]);
  // Kullanılmış kayıtlar: makinesi olan tezgâh grubu, personeli olan görev, iş emrinde geçen personel ve makine.
  assert.equal((await command(`/settings/machine-groups/${fiveAxis.id}/actions/delete`,{version:fiveAxis.version})).data.error,'DEFINITION_IN_USE');
  const title=(await get('/users/job-titles')).data.items.find(x=>x.name==='Üretim müdürü');
  const used=await command(`/users/job-titles/${title.id}/actions/delete`,{version:title.version});
  assert.deepEqual([used.res.status,used.data.error],[409,'DEFINITION_IN_USE']);
  const person=(await get('/users/staff')).data.items.find(x=>x.id===staffA.id);
  assert.equal((await command(`/users/staff/${person.id}/actions/delete`,{version:person.version})).data.error,'DEFINITION_IN_USE');
  assert.ok((await get('/users/staff')).data.items.some(x=>x.id===staffA.id));
  // Sistem işlem türü silinmez; kullanılmamış özel tür silinir.
  const types=(await get('/settings/operation-types')).data.items, system=types.find(x=>x.code==='final_inspection');
  const refused=await command(`/settings/operation-types/${system.id}/actions/delete`,{version:system.version});
  assert.deepEqual([refused.res.status,refused.data.error],[422,'SYSTEM_DEFINITION']);
  const custom=ok(await command('/settings/operation-types',{name:'Geçici işlem',category:'manual',requires_machine_group:false,in_house_allowed:true,subcontract_allowed:false,measurable:false}),201).item;
  ok(await command(`/settings/operation-types/${custom.id}/actions/delete`,{version:custom.version}));
  // Dış proses türü: kullanılmamış silinir, sipariş kaleminde geçen silinmez.
  const processes=(await get('/settings/process-types')).data.items;
  const fresh=ok(await command('/settings/process-types',{name:'Geçici proses',default_stage:'post'}),201).item;
  ok(await command(`/settings/process-types/${fresh.id}/actions/delete`,{version:fresh.version}));
  const [usedProcess]=await rows('SELECT process_type_id::text AS id FROM sales.order_line_processes LIMIT 1');
  const inUse=processes.find(x=>x.id===usedProcess.id);
  assert.equal((await command(`/settings/process-types/${inUse.id}/actions/delete`,{version:inUse.version})).data.error,'DEFINITION_IN_USE');
  // Yalnız okuma izni olan hesap silemez.
  const viewer=await login('viewer@example.test','Kisisel-parola-2026!');
  assert.equal((await command(`/settings/machines/${cnc.id}/actions/delete`,{version:0},{as:viewer})).res.status,403);
 });
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / iş emri hazırlığı entegrasyon testi (Adım 10). Gerçek PostgreSQL (Neon test branch) ve HTTP.
 * Kapsam: tanım listeleri (makine, işlem türü, görev, personel; tekillik, salt-okunur sistem alanı, audit); firma profilinde iş emri formu
 * ve varsayılan sorumlular; yöntem şablonları (yaşam döngüsü adımları, ilk ürün, siparişteki dış prosesler); plan doğrulaması (hazır alım,
 * föy, makine–grup, ondalık), tekrar istek; üretime açma kapıları (malzeme beyanı, kafile, tezgâh grubu), eşzamanlı açma, üretimde
 * gerekçe; önceki iş emrinden kopyalama; FRM-10 verisi; yetki ve üretimdeki iş emrinin iptali. Veriler uydurmadır.
 */
