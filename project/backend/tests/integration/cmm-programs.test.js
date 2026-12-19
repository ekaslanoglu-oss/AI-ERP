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
import { buildMachinesRouter } from '../../src/modules/machines/index.js';
import { url,resetTestDatabase } from './test-db.js';
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// CMM programları (K-119): kayıt, yeni revizyonla eskisinin geçersiz olması, düzeltme, geçersiz yapma; programsız revizyonda CMM adımı atölyede başlamaz; takip tablosu.
test('CMM programs: register, supersede, obsolete, shop floor gate, tracking: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Cmm-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'cmm-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='cmm-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),machinesRouter:buildMachinesRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('cmm-admin@example.test',adminPassword);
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
 const planBody=(p,changes={})=>({version:p.version,first_article_required:p.first_article_required,measurement_ratio:p.measurement_ratio,
  cam_revision:p.cam_revision,cam_archive:p.cam_archive,design_archive:p.design_archive,planned_start_date:p.planned_start_date,target_date:p.target_date,
  project_manager_id:p.project_manager_id,production_manager_id:p.production_manager_id,quality_manager_id:p.quality_manager_id,planning_engineer_id:p.planning_engineer_id,
  operations:p.operations.map(op=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
   machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,sheet:op.sheet,first_piece_waived:op.first_piece_waived,first_articles_join:op.first_articles_join,
   characteristics:op.characteristics.map(({id:_id,...ch})=>ch)})),...changes});
 let desk,reader,inspector,programmer,wo,plan,revisionId,first,second;
 const PIN='593718';

 await t.test('Migration: table, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['read','manage']) assert.ok(me.permissions.includes('quality.cmm-programs.'+code),code);
  assert.equal((await rows(`SELECT to_regclass('quality.cmm_programs')::text AS t`))[0].t,'quality.cmm_programs');
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('quality.cmm_programs'));
  desk=await userWith('quality_desk',['quality.inspections.decide']);
  reader=await userWith('cmm_reader',['quality.cmm-programs.read']);
 });

 await t.test('Setup: order with a CMM step, released; inspector with PIN',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'CMM',party:{legal_name:'CMM Savunma A.Ş.',tax_id:'3333333333',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-CMM',description:'Gövde',drawing_revision:'C',quantity:'4',unit_price:'100'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-CMM-1'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-CMM-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'4',due_date:null,lot_no:'LOT-CMM',
    material_grade:null,material_size:null,processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const template=(await get(`/production/work-orders/${wo.id}/plan-template?source=method&method=in_house`)).data.item;
  const types=(await get('/settings/operation-types')).data.items, typeName=new Map(types.map(x=>[x.id,x.name]));
  const cmm=types.find(x=>x.name==='CMM ölçüm');
  const operations=[{execution:'in_house',operation_type_id:cmm.id,process_type_id:null,machine_group_id:null,machine_id:null,description:'CMM',document_no:null,planned_quantity:'4',
   notes:null,sheet:null,characteristics:[]},...template.operations.filter(op=>['Paketleme','Sevkiyat'].includes(typeName.get(op.operation_type_id)))];
  plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,planBody(plan,{operations})));
  plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:plan.version,material_ready:true}));
  plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  revisionId=plan.part_revision.id;
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id;
  inspector=ok(await command('/users/staff',{full_name:'Kalite Deneme',employee_no:'K-01',job_title_id:title('Kalite kontrol teknisyeni'),user_id:null}),201).item;
  programmer=ok(await command('/users/staff',{full_name:'CMM Programcısı',employee_no:'K-02',job_title_id:title('Kalite mühendisi'),user_id:null}),201).item;
  ok(await command(`/users/staff/${inspector.id}/actions/set-pin`,{pin:'739142'}));
  ok(await command('/production/shop-floor/pin',{staff_id:inspector.id,pin:'739142',new_pin:PIN},{as:desk}));
  // Takip tablosu: CMM adımı var, program yok.
  const row=ok(await get('/production/tracking')).items.find(x=>x.id===wo.id);
  assert.equal(row.cmm_programming.state,'missing');
 });

 await t.test('Shop floor: CMM step does not start without a program',async()=>{
  fails(await command(`/production/shop-floor/operations/${plan.operations[0].id}/actions/start`,{staff_id:inspector.id,pin:PIN},{as:desk}),'CMM_PROGRAM_MISSING',409);
 });

 await t.test('Register: validation, replay, options; new revision supersedes the old one; same revision refused',async()=>{
  const options=ok(await get('/quality/cmm-programs/options?q=PRT-CMM'));
  assert.deepEqual(options.part_revisions.map(x=>[x.id,x.part_no,x.revision,x.active_programs]),[[revisionId,'PRT-CMM','C',0]]);
  assert.ok(options.staff.some(x=>x.id===programmer.id));
  const body={part_revision_id:revisionId,program_name:'PRT-CMM_OP1',program_revision:'A',software:'Calypso',location:'CMM PC D:\\Programlar\\PRT-CMM',programmer_staff_id:programmer.id,notes:null};
  fails(await command('/quality/cmm-programs',{...body,part_revision_id:'999999'}),'PART_REVISION_NOT_FOUND',422);
  fails(await command('/quality/cmm-programs',{...body,location:''}),'INVALID_PROGRAM_LOCATION',400);
  assert.equal((await command('/quality/cmm-programs',body,{as:reader})).res.status,403);
  const key=randomUUID();
  const created=ok(await command('/quality/cmm-programs',body,{key}),201);
  assert.deepEqual(ok(await command('/quality/cmm-programs',body,{key}),201),created);
  first=created.item;
  assert.deepEqual([first.status,first.programmer.name,first.part_revision.part.part_no],['active','CMM Programcısı','PRT-CMM']);
  fails(await command('/quality/cmm-programs',{...body,program_name:'prt-cmm_op1',program_revision:'a'}),'PROGRAM_REVISION_EXISTS',409);
  second=ok(await command('/quality/cmm-programs',{...body,program_revision:'B',location:'CMM PC D:\\Programlar\\PRT-CMM\\B'}),201).item;
  first=ok(await get('/quality/cmm-programs/'+first.id)).item;
  assert.deepEqual([first.status,first.obsolete.superseded_by.id,first.obsolete.reason],['obsolete',second.id,'Yeni revizyon B kaydedildi.']);
  // Eski program değiştirilemez; liste varsayılan olarak yalnız geçerlileri gösterir.
  fails(await command(`/quality/cmm-programs/${first.id}/actions/update`,{version:first.version,location:'x',programmer_staff_id:programmer.id}),'PROGRAM_OBSOLETE',409);
  assert.deepEqual(ok(await get('/quality/cmm-programs',reader)).items.map(x=>x.id),[second.id]);
  assert.equal(ok(await get('/quality/cmm-programs?status=all')).total,2);
 });

 await t.test('Shop floor starts with a program; tracking shows it; update and obsolete',async()=>{
  ok(await command(`/production/shop-floor/operations/${plan.operations[0].id}/actions/start`,{staff_id:inspector.id,pin:PIN},{as:desk}));
  let row=ok(await get('/production/tracking')).items.find(x=>x.id===wo.id);
  assert.deepEqual([row.cmm_programming.state,row.cmm_programming.names],['done',['PRT-CMM_OP1 rev. B']]);
  fails(await command(`/quality/cmm-programs/${second.id}/actions/update`,{version:second.version+1,location:'x',programmer_staff_id:programmer.id}),'VERSION_CONFLICT',409);
  second=ok(await command(`/quality/cmm-programs/${second.id}/actions/update`,{version:second.version,software:'PC-DMIS',location:'Sunucu \\\\cmm\\PRT-CMM',programmer_staff_id:programmer.id,notes:'Bağlama aparatı A-3'})).item;
  assert.deepEqual([second.software,second.notes,second.version],['PC-DMIS','Bağlama aparatı A-3',1]);
  fails(await command(`/quality/cmm-programs/${second.id}/actions/obsolete`,{version:second.version,reason:''}),'INVALID_OBSOLETE_REASON',400);
  second=ok(await command(`/quality/cmm-programs/${second.id}/actions/obsolete`,{version:second.version,reason:'Parça revizyonu değişti'})).item;
  assert.deepEqual([second.status,second.obsolete.reason,second.obsolete.superseded_by],['obsolete','Parça revizyonu değişti',null]);
  row=ok(await get('/production/tracking')).items.find(x=>x.id===wo.id);
  assert.equal(row.cmm_programming.state,'missing');
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='quality.cmm_programs' ORDER BY id`)).map(x=>x.action);
  assert.deepEqual(actions,['quality.cmm-program.created','quality.cmm-program.superseded','quality.cmm-program.created','quality.cmm-program.updated','quality.cmm-program.obsoleted']);
 });
});
