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
// FAI raporu (K-107, AS9102; Adım 24). Sevkiyat kapısı ve atölye ölçümleriyle birlikte akış shop-floor.test.js'te.
test('FAI reports: prefill from work order and balloon list, edit, refill, submit, return, approve, cancel, permissions: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Fai-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'fai-admin@example.test',fullName:'Kalite Müdürü',password:adminPassword});
 const origin='http://localhost:5173',secret='fai-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('fai-admin@example.test',adminPassword);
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
 const planOf=async id=>(await get(`/production/work-orders/${id}/plan`)).data.item;
 const planBody=(p,changes={})=>({version:p.version,first_article_required:p.first_article_required,measurement_ratio:p.measurement_ratio,
  cam_revision:p.cam_revision,cam_archive:p.cam_archive,design_archive:p.design_archive,planned_start_date:p.planned_start_date,target_date:p.target_date,
  project_manager_id:p.project_manager_id,production_manager_id:p.production_manager_id,quality_manager_id:p.quality_manager_id,planning_engineer_id:p.planning_engineer_id,
  operations:p.operations.map(op=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
   machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,sheet:op.sheet,first_piece_waived:op.first_piece_waived,
   first_articles_join:op.first_articles_join,characteristics:op.characteristics.map(({id:_id,...ch})=>ch)})),...changes});
 const faiOf=async id=>(await get('/quality/fai-reports/'+id)).data.item;
 const editBody=(f,changes={})=>({version:f.version,fai_type:f.fai_type,reason:f.reason,reason_note:f.reason_note,form1:f.form1,form2:f.form2,form3:f.form3,...changes});
 let flagged,plain,fai,cancelledId;

 await t.test('Migration: table, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['quality.fai-reports.read','quality.fai-reports.create','quality.fai-reports.submit','quality.fai-reports.approve']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema='quality'`)).map(r=>r.name);
  assert.ok(tables.includes('fai_reports'));
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('quality.fai_reports'));
  fails(await get('/quality/inspections'),'NOT_IMPLEMENTED',501);
 });

 await t.test('Setup: order with two work orders (one marked first article) and a balloon list',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'FAI',party:{legal_name:'Uçak Gövde A.Ş.',tax_id:'3333333333',addresses:[{kind:'billing',address:'Örnek Cad. 3',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item;
  const detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,
   lines:[{part_no:'FAI-200',description:'Menteşe',drawing_revision:'C',quantity:'5',unit_price:'10'},{part_no:'FAI-201',description:'Pul',drawing_revision:'A',quantity:'5',unit_price:'1'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const quote=(await get('/sales/quotes/'+created.id)).data.item;
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-FAI-1',quote_line_ids:quote.lines.map(l=>l.id)}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-FAI-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:order.lines.map(l=>({id:l.id,quote_line_id:l.quote_line_id,quantity:'5',due_date:null,lot_no:null,
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}))}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const lines=(await get('/sales/orders/'+order.id)).data.item.lines;
  [flagged,plain]=[lines.find(l=>l.part_no==='FAI-200').work_order,lines.find(l=>l.part_no==='FAI-201').work_order];
  const plan=await planOf(flagged.id);
  ok(await command(`/production/work-orders/${flagged.id}/actions/update-plan`,planBody(plan,{first_article_required:true})));
  // Balon listesi: parçanın revizyonuna (C).
  const revision=ok(await get('/quality/control-plans?q=FAI-200')).items[0];
  const balloon=(no,extra={})=>({balloon_no:no,description:'Ø'+no+' delik',kind:'variable',nominal:'8',lower_limit:'7.98',upper_limit:'8.02',unit:'mm',instrument:'Mikrometre',is_key:false,...extra});
  ok(await command(`/quality/control-plans/part-revisions/${revision.id}/actions/save`,{version:null,notes:null,characteristics:[balloon('1'),balloon('2',{is_key:true}),
   {balloon_no:'3',description:'Çapak yok',kind:'attribute',nominal:null,lower_limit:null,upper_limit:null,unit:null,instrument:null,is_key:false}]}),201);
  const candidates=ok(await get('/quality/fai-reports/candidates')).items;
  assert.deepEqual(candidates.map(c=>c.number),[flagged.number]);
 });

 await t.test('Create: only first-article work orders; reason note rules; replay; one report per work order (also concurrent); prefilled forms',async()=>{
  fails(await command('/quality/fai-reports',{work_order_id:plain.id,fai_type:'full',reason:'new_part'}),'FAI_NOT_REQUIRED',409);
  fails(await command('/quality/fai-reports',{work_order_id:'999999',fai_type:'full',reason:'new_part'}),'INVALID_WORK_ORDER',422);
  fails(await command('/quality/fai-reports',{work_order_id:flagged.id,fai_type:'partial',reason:'process_change'}),'REASON_NOTE_REQUIRED',400);
  // Eşzamanlı iki açılıştan biri kazanır; kaybeden FAI_EXISTS.
  const results=await Promise.all([1,2].map(()=>command('/quality/fai-reports',{work_order_id:flagged.id,fai_type:'full',reason:'new_part'})));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[201,409]);
  assert.equal(results.find(r=>r.res.status===409).data.error,'FAI_EXISTS');
  const first=results.find(r=>r.res.status===201).data;
  assert.match(first.number,/^FAI-\d{4}-0001$/);
  // İptal edilen raporun yerine yenisi açılabilir; aynı anahtarla tekrar istek aynı yanıtı verir.
  let current=await faiOf(first.id);
  fails(await command(`/quality/fai-reports/${current.id}/actions/cancel`,{version:current.version,reason:' '}),'REASON_REQUIRED',400);
  ok(await command(`/quality/fai-reports/${current.id}/actions/cancel`,{version:current.version,reason:'Yanlış neden seçildi'}));
  cancelledId=current.id;
  const key=randomUUID(), body={work_order_id:flagged.id,fai_type:'full',reason:'new_part'};
  const created=ok(await command('/quality/fai-reports',body,{key}),201);
  assert.deepEqual(ok(await command('/quality/fai-reports',body,{key}),201),created);
  assert.deepEqual(Object.keys(created).sort(),['id','number','status','version']);
  fai=await faiOf(created.id);
  assert.deepEqual([fai.status,fai.work_order.number,fai.part_no,fai.summary],['draft',flagged.number,'FAI-200',{characteristics:3,pass:0,fail:0,missing:3}]);
  assert.deepEqual([fai.form1.part_number,fai.form1.part_name,fai.form1.drawing_revision,fai.form1.part_revision,fai.form1.organization_name,fai.form1.purchase_order,fai.form1.detail_or_assembly],
   ['FAI-200','Menteşe','C','C','Örnek Havacılık Ltd. Şti.','PO-FAI-1','detail']);
  assert.deepEqual(fai.form3.map(r=>[r.balloon_no,r.kind,r.nominal,r.lower_limit,r.upper_limit,r.instrument,r.result,r.source]),
   [['1','variable','8','7.98','8.02','Mikrometre',null,'system'],['2','variable','8','7.98','8.02','Mikrometre',null,'system'],['3','attribute',null,null,null,null,null,'system']]);
  assert.deepEqual(fai.form2,{materials:[],processes:[],tests:[]});
  assert.equal(fai.submit_problem,'FAI_RESULT_MISSING');
  assert.deepEqual(ok(await get('/quality/fai-reports/candidates')).items,[]);
 });

 await t.test('Edit and refill: validation, version lock, manual results kept on refill, submit rules',async()=>{
  fails(await command(`/quality/fai-reports/${fai.id}/actions/update`,editBody(fai,{form3:[...fai.form3,fai.form3[0]]})),'DUPLICATE_BALLOON_NO',400);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/update`,editBody(fai,{form1:{...fai.form1,cage_code:'1'}})),'INVALID_FORM1',400);
  const results=[{actual:'8.01',result:'pass'},{actual:'8.05',result:'fail'},{actual:'Uygun',result:'pass'}];
  const form3=fai.form3.map((r,i)=>({...r,...results[i],source:'manual'}));
  const form2={materials:[{name:'Al 7075-T6 çubuk',specification:'AMS 4123',lot_no:'L-77',certificate_no:'MTR-77',supplier:'Metal A.Ş.',source:'manual'}],processes:[],
   tests:[{name:'Sertlik',procedure:'ASTM E18',result:null,certificate_no:null}]};
  ok(await command(`/quality/fai-reports/${fai.id}/actions/update`,editBody(fai,{form1:{...fai.form1,serial_number:'SN-001'},form2,form3})));
  fails(await command(`/quality/fai-reports/${fai.id}/actions/update`,editBody(fai)),'VERSION_CONFLICT',409);
  fai=await faiOf(fai.id);
  assert.deepEqual([fai.summary,fai.form1.serial_number,fai.submit_problem],[{characteristics:3,pass:2,fail:1,missing:0},'SN-001','FAI_NONCONFORMANCE_REQUIRED']);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/submit`,{version:fai.version}),'FAI_NONCONFORMANCE_REQUIRED',422);
  // Sistemden yeniden doldurma: ölçümü olmayan satırlarda elle girilen sonuç kalır; elle malzeme satırı kalır.
  ok(await command(`/quality/fai-reports/${fai.id}/actions/refill`,{version:fai.version}));
  fai=await faiOf(fai.id);
  assert.deepEqual(fai.form3.map(r=>[r.balloon_no,r.actual,r.result,r.source]),[['1','8.01','pass','manual'],['2','8.05','fail','manual'],['3','Uygun','pass','manual']]);
  assert.deepEqual([fai.form2.materials.length,fai.form1.serial_number,fai.form1.part_number],[1,'SN-001','FAI-200']);
  const fixed=fai.form3.map(r=>r.balloon_no==='2'?{...r,nonconformance_no:'UYG-2026-0042'}:r);
  ok(await command(`/quality/fai-reports/${fai.id}/actions/update`,editBody(fai,{form3:fixed})));
  fai=await faiOf(fai.id);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/submit`,{version:fai.version}),'FAI_TEST_RESULT_MISSING',422);
  ok(await command(`/quality/fai-reports/${fai.id}/actions/update`,editBody(fai,{form2:{...fai.form2,tests:[{...fai.form2.tests[0],result:'pass'}]}})));
  fai=await faiOf(fai.id);
  assert.equal(fai.submit_problem,null);
 });

 await t.test('Submit, return with reason, resubmit, approve (same person allowed); approved report is frozen',async()=>{
  ok(await command(`/quality/fai-reports/${fai.id}/actions/submit`,{version:fai.version}));
  fai=await faiOf(fai.id);
  assert.deepEqual([fai.status,fai.submitted_by],['submitted','Kalite Müdürü']);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/update`,editBody(fai)),'FAI_STATUS_INVALID',409);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/refill`,{version:fai.version}),'FAI_STATUS_INVALID',409);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/reject`,{version:fai.version}),'REASON_REQUIRED',400);
  ok(await command(`/quality/fai-reports/${fai.id}/actions/reject`,{version:fai.version,reason:'Seri numarası eksik'}));
  fai=await faiOf(fai.id);
  assert.deepEqual([fai.status,fai.submitted_by,fai.submitted_at],['draft',null,null]);
  ok(await command(`/quality/fai-reports/${fai.id}/actions/submit`,{version:fai.version}));
  fai=await faiOf(fai.id);
  // Eşzamanlı iki onaydan biri kazanır.
  const approvals=await Promise.all([1,2].map(()=>command(`/quality/fai-reports/${fai.id}/actions/approve`,{version:fai.version})));
  assert.deepEqual(approvals.map(r=>r.res.status).sort(),[200,409]);
  fai=await faiOf(fai.id);
  assert.deepEqual([fai.status,fai.approved_by,fai.submitted_by],['approved','Kalite Müdürü','Kalite Müdürü']);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/cancel`,{version:fai.version,reason:'x'}),'FAI_STATUS_INVALID',409);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/reject`,{version:fai.version,reason:'x'}),'FAI_STATUS_INVALID',409);
  fails(await command('/quality/fai-reports',{work_order_id:flagged.id,fai_type:'full',reason:'new_part'}),'FAI_EXISTS',409);
 });

 await t.test('Lists: open first, filters, search',async()=>{
  const all=ok(await get('/quality/fai-reports'));
  assert.deepEqual(all.items.map(f=>f.status),['approved','cancelled']);
  assert.deepEqual(ok(await get('/quality/fai-reports?status=approved')).items.map(f=>f.id),[fai.id]);
  assert.equal(ok(await get('/quality/fai-reports?status=open')).total,0);
  assert.equal(ok(await get(`/quality/fai-reports?q=FAI-200&work_order_id=${flagged.id}`)).total,2);
  fails(await get('/quality/fai-reports?status=done'),'INVALID_FILTER',400);
  fails(await get('/quality/fai-reports/abc'),'NOT_FOUND',404);
 });

 await t.test('Permissions: reader, preparer (no approve), approver (no create), no access',async()=>{
  const reader=await userWith('fai_reader',['quality.fai-reports.read']);
  assert.equal(ok(await get('/quality/fai-reports',reader)).total,2);
  fails(await get('/quality/fai-reports/candidates',reader),'FORBIDDEN',403);
  fails(await command('/quality/fai-reports',{work_order_id:flagged.id,fai_type:'full',reason:'new_part'},{as:reader}),'FORBIDDEN',403);
  const preparer=await userWith('fai_preparer',['quality.fai-reports.read','quality.fai-reports.create','quality.fai-reports.submit']);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/approve`,{version:fai.version},{as:preparer}),'FORBIDDEN',403);
  const approver=await userWith('fai_approver',['quality.fai-reports.read','quality.fai-reports.approve']);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/submit`,{version:fai.version},{as:approver}),'FORBIDDEN',403);
  fails(await command(`/quality/fai-reports/${fai.id}/actions/refill`,{version:fai.version},{as:approver}),'FORBIDDEN',403);
  const outsider=await userWith('fai_none',['users.users.read']);
  fails(await get('/quality/fai-reports',outsider),'FORBIDDEN',403);
 });

 await t.test('Audit: report actions in order',async()=>{
  const actions=(await rows(`SELECT action,reason,after FROM core.audit_logs WHERE entity_type='quality.fai_reports' AND entity_id=:id ORDER BY id`,{id:fai.id}));
  assert.deepEqual(actions.map(a=>a.action),['quality.fai-report.created','quality.fai-report.updated','quality.fai-report.refilled','quality.fai-report.updated',
   'quality.fai-report.updated','quality.fai-report.submitted','quality.fai-report.returned','quality.fai-report.submitted','quality.fai-report.approved']);
  assert.equal(actions.find(a=>a.action==='quality.fai-report.returned').reason,'Seri numarası eksik');
  assert.deepEqual([actions.at(-1).after.status,actions.at(-1).after.fail],['approved',1]);
  const cancelled=(await rows(`SELECT action,reason FROM core.audit_logs WHERE entity_type='quality.fai_reports' AND entity_id=:id ORDER BY id`,{id:cancelledId}));
  assert.deepEqual(cancelled.map(a=>[a.action,a.reason]),[['quality.fai-report.created',null],['quality.fai-report.cancelled','Yanlış neden seçildi']]);
 });
});
