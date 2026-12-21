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
// Müşteri / denetçi muayenesi (K-122): sipariş kaleminde şart, sevkiyat denetiminde ölçüler, reddedilen adet → UYG.
test('Customer inspection: order line requirement, shipment inspection measurements, rejected pieces open UYG: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Insp-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'insp-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='inspection-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('insp-admin@example.test',adminPassword);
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
 let coating, plating, staff, wo, ops, order, chars;
 const PIN='593718';
 const processes=()=>[{process_type_id:coating.id,stage:'post',standard:'MIL-A-8625 Tip II'}];
 const shippable=async()=>(await get('/sales/shipments/ready')).data.items.find(x=>x.id===wo.id)?.available_quantity??'0';
 const line=async()=>(await get('/sales/orders/'+order.id)).data.item.lines[0];
 async function setRequirement(value) {
  const current=(await get('/sales/orders/'+order.id)).data.item;
  return command(`/sales/orders/${order.id}/lines/${current.lines[0].id}/actions/update`,{version:current.version,lot_no:'LOT-I',material_grade:'AL 7075',
   material_standard:null,material_size:null,processes:processes(),customer_inspection_required:value});
 }
 async function approved(quantity) {
  const created=ok(await command('/sales/shipments',{work_order_id:wo.id,quantity,notes:null}),201).item;
  return ok(await command(`/sales/shipments/${created.id}/actions/approve`,{version:created.version,note:null})).item;
 }
 const inspect=(s,body,options)=>command(`/sales/shipments/${s.id}/actions/inspect`,{version:s.version,inspected_on:'2026-12-21',inspector_name:'TAI Denetçi',note:null,...body},options);

 await t.test('Migration: order line flag, shipment inspection columns, measurement table, UYG source, foundation',async()=>{
  const columns=await rows(`SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='sales' AND table_name IN ('order_lines','shipments') AND column_name IN
   ('customer_inspection_required','presented_quantity','rejected_quantity','nonconformance_id') ORDER BY table_name,column_name`);
  assert.deepEqual(columns.map(c=>c.table_name+'.'+c.column_name),['order_lines.customer_inspection_required','shipments.nonconformance_id','shipments.presented_quantity','shipments.rejected_quantity']);
  assert.equal((await rows(`SELECT to_regclass('sales.shipment_measurements')::text AS t`))[0].t,'sales.shipment_measurements');
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('sales.shipment_measurements'));
  const check=(await rows(`SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname='nonconformances_source_check'`))[0].d;
  assert.ok(check.includes('customer_inspection'));
 });

 await t.test('Setup: coated order, 100 pieces back from coating and issued (shippable), quality staff linked to the account, balloon dimensions',async()=>{
  coating=(await get('/settings/process-types')).data.items.find(x=>x.name==='Kaplama');
  plating=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kaplamacı Metal San. Ltd. Şti.',tax_id:'3333333333'},process_type_ids:[coating.id]}),201).item;
  plating=ok(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'approved',valid_until:null})).item;
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'TAI',party:{legal_name:'Test Havacılık A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-800',description:'Braket',drawing_revision:'A',quantity:'100',unit_price:'5'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-INSP-1'}),201);
  order=(await get('/sales/orders/'+converted.item.id)).data.item;
  assert.equal(order.lines[0].customer_inspection_required,false,'tekliften gelen kalemde şart yok');
  // Taslakta şart işaretlenir; geçersiz değer reddedilir.
  const draftBody=value=>({version:order.version,customer_po:'PO-INSP-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,freight_by:null,payment_terms:null,notes:null,
   lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'100',due_date:null,lot_no:'LOT-I',material_grade:'AL 7075',material_size:null,processes:processes(),
    customer_inspection_required:value}]});
  fails(await command(`/sales/orders/${order.id}/actions/update`,draftBody('evet')),'INVALID_CUSTOMER_INSPECTION',400);
  ok(await command(`/sales/orders/${order.id}/actions/update`,draftBody(true)));
  order=(await get('/sales/orders/'+order.id)).data.item;
  assert.equal(order.lines[0].customer_inspection_required,true);
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  wo=order.lines[0].work_order;
  const plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const blank={machine_group_id:null,machine_id:null,description:null,document_no:null,planned_quantity:null,notes:null,sheet:null,first_piece_waived:false,first_articles_join:false};
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:[{...blank,execution:'external_process',operation_type_id:null,process_type_id:coating.id,process_standard:'MIL-A-8625 Tip II',characteristics:[]}]}));
  const ready=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:ready.version,material_ready:true}));
  ops=(await get(`/production/work-orders/${wo.id}/plan`)).data.item.operations;
  // Balon ölçüleri (test kısayolu: plan ekranı dış proses adımında ölçü almaz): Ø20 ±0,05 ve "çapak yok".
  const me=(await get('/auth/me')).data.user;
  await db.query(`INSERT INTO production.work_order_characteristics(created_by,updated_by,operation_id,sort_order,balloon_no,description,kind,nominal,lower_limit,upper_limit,unit)
   VALUES(:me,:me,:op,1,'1','Çap','variable',20,19.95,20.05,'mm'),(:me,:me,:op,2,'2','Çapak yok','attribute',NULL,NULL,NULL,NULL)`,{replacements:{me:me.id,op:ops[0].id}});
  chars=await rows(`SELECT id::text AS id,balloon_no FROM production.work_order_characteristics WHERE operation_id=CAST(:op AS bigint) ORDER BY sort_order`,{op:ops[0].id});
  const titles=(await get('/users/job-titles')).data.items;
  staff=ok(await command('/users/staff',{full_name:'Kalite Sorumlusu',employee_no:'K-92',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id,user_id:me.id}),201).item;
  ok(await command(`/users/staff/${staff.id}/actions/set-pin`,{pin:'739142'}));
  ok(await command('/production/shop-floor/pin',{staff_id:staff.id,pin:'739142',new_pin:PIN}));
  const dispatch=ok(await command('/external/dispatches',{operation_id:ops[0].id,supplier_id:plating.id,quantity:'100',sent_on:'2026-12-01',expected_return_on:'2026-12-10',waybill_no:'IRS-I',notes:null}),201).item;
  ok(await command(`/external/dispatches/${dispatch.id}/actions/receive`,{version:dispatch.version,quantity:'100',received_on:'2026-12-05',waybill_no:'DON-I',certificate_no:'CERT-I',notes:null}),201);
  const receipt=(await get('/external/receipts?status=pending')).data.items[0];
  ok(await command(`/external/receipts/${receipt.id}/actions/decide-quality`,{version:receipt.version,accepted_quantity:'100',rejected_quantity:'0',note:null}));
  const shelf=ok(await command('/stock/locations',{code:'YM-I',name:'Yarı mamul rafı',capacity:'500'}),201).item;
  const wip=ok(await command(`/stock/semi-finished/receipts/${receipt.id}/actions/store`,{location_id:shelf.id,stored_on:'2026-12-05',notes:null}),201).item;
  const listed=(await get('/stock/semi-finished')).data.items.find(x=>x.id===wip.id);
  ok(await command(`/stock/semi-finished/${wip.id}/actions/issue`,{version:listed.version,quantity:'100',issued_on:'2026-12-06',received_by_staff_id:staff.id,pin:PIN,notes:null}));
  assert.equal(await shippable(),'100');
 });

 await t.test('Required inspection blocks shipping; form shows balloons; invalid input changes nothing; staff account needed for rejected pieces',async()=>{
  let s=await approved('50');
  assert.equal(s.inspection_required,true);
  fails(await command(`/sales/shipments/${s.id}/actions/ship`,{version:s.version,shipped_on:'2026-12-21',waybill_no:null,carrier:null}),'INSPECTION_REQUIRED',409);
  const detail=ok(await get('/sales/shipments/'+s.id)).item;
  assert.deepEqual(detail.inspection_characteristics.map(c=>[c.balloon_no,c.kind,c.lower_limit,c.upper_limit]),[['1','variable','19.9500','20.0500'],['2','attribute',null,null]]);
  assert.deepEqual(detail.inspection_measurements,[]);
  fails(await inspect(s,{result:'accepted',rejected_quantity:'2'}),'REASON_REQUIRED',400);
  fails(await inspect(s,{result:'accepted',rejected_quantity:'51',note:'x'}),'REJECTED_QUANTITY_EXCEEDS',422);
  fails(await inspect(s,{result:'accepted',rejected_quantity:'50',note:'x'}),'ALL_REJECTED_USE_REJECT',422);
  fails(await inspect(s,{result:'accepted',measurements:[{characteristic_id:chars[0].id,piece_no:1,value:'20'},{characteristic_id:chars[0].id,piece_no:1,value:'20.01'}]}),'DUPLICATE_MEASUREMENT',400);
  fails(await inspect(s,{result:'accepted',measurements:[{characteristic_id:chars[0].id,piece_no:1,value:'20',attribute_ok:true}]}),'INVALID_MEASUREMENT',400);
  // Türüne uymayan değer ya da başka iş emrinin ölçüsü: denetim, UYG ve ölçü kaydedilmez.
  fails(await inspect(s,{result:'accepted',rejected_quantity:'2',note:'çapak',measurements:[{characteristic_id:chars[1].id,piece_no:1,value:'1'}]}),'INVALID_CHARACTERISTIC',422);
  fails(await inspect(s,{result:'accepted',measurements:[{characteristic_id:'999999',piece_no:1,value:'20'}]}),'INVALID_CHARACTERISTIC',422);
  assert.deepEqual((await rows(`SELECT (SELECT count(*)::int FROM quality.nonconformances) AS nc,(SELECT count(*)::int FROM sales.shipment_measurements) AS m`))[0],{nc:0,m:0});
  assert.equal(ok(await get('/sales/shipments/'+s.id)).item.status,'approved');
  // Kalite izni olan ama personel kaydı olmayan hesap reddedilen adet giremez; reddedilen yoksa girebilir.
  const inspector=await userWith('insp_only',['quality.inspections.decide']);
  fails(await inspect(s,{result:'accepted',rejected_quantity:'2',note:'çapak'},{as:inspector.cookie}),'STAFF_ACCOUNT_REQUIRED',422);
  const reader=await userWith('ship_reader',['sales.shipments.read']);
  fails(await inspect(s,{result:'accepted'},{as:reader.cookie}),'FORBIDDEN',403);
 });

 await t.test('Accepted with rejected pieces: UYG opens, shipment quantity drops, measurements saved; replay; concurrent second inspection fails; ship',async()=>{
  let s=(await get('/sales/shipments?status=open')).data.items.find(x=>x.status==='approved');
  assert.equal(await shippable(),'50');
  const measurements=[];
  for(let piece=1;piece<=5;piece++) {
   measurements.push({characteristic_id:chars[0].id,piece_no:piece,value:piece===3?'20.0700':'20.0100'});
   measurements.push({characteristic_id:chars[1].id,piece_no:piece,attribute_ok:piece!==5});
  }
  // Aynı denetim iki kez (farklı anahtarla) aynı anda gönderilir: biri kaydedilir, diğeri sürüm / durum çatışması alır (tek UYG).
  const keys=[randomUUID(),randomUUID()], body={result:'accepted',rejected_quantity:'2',note:'2 parçada çap tolerans dışı ve çapak',measurements};
  const results=await Promise.all(keys.map(key=>inspect(s,body,{key})));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[200,409],JSON.stringify(results.map(r=>r.data)));
  const winner=results.findIndex(r=>r.res.status===200), key=keys[winner];
  assert.ok(['VERSION_CONFLICT','SHIPMENT_STATUS_INVALID'].includes(results[1-winner].data.error));
  assert.equal((await rows(`SELECT count(*)::int AS n FROM quality.nonconformances`))[0].n,1);
  const item=results[winner].data.item;
  assert.deepEqual([item.status,Number(item.quantity),Number(item.inspection.presented_quantity),Number(item.inspection.rejected_quantity)],['accepted',48,50,2]);
  assert.match(item.inspection.nonconformance.number,/^UYG-\d{4}-\d{4}$/);
  const replay=await inspect(s,body,{key});
  assert.equal(replay.res.headers.get('idempotency-replayed'),'true');
  const report=(await rows(`SELECT source,quantity::text AS quantity,operation_id::text AS op,description FROM quality.nonconformances WHERE number=:n`,{n:item.inspection.nonconformance.number}))[0];
  assert.deepEqual([report.source,Number(report.quantity),report.op],['customer_inspection',2,ops[0].id]);
  assert.ok(report.description.includes(item.number) && report.description.includes('TAI Denetçi'));
  // Reddedilen adet sağlamdan düşer, sevkiyat adedi de düşer: kalan sevk edilebilir değişmez.
  const step=(await get('/production/shop-floor/operations/'+ops[0].id)).data.item;
  assert.deepEqual([step.good,step.nonconforming],['98','2']);
  assert.equal(await shippable(),'50');
  const detail=ok(await get('/sales/shipments/'+s.id)).item;
  assert.equal(detail.inspection_measurements.length,10);
  assert.deepEqual(detail.inspection_measurements.filter(m=>m.result==='fail').map(m=>[m.balloon_no,m.piece_no]),[['1',3],['2',5]]);
  assert.deepEqual(detail.inspection_characteristics,[]);
  const audit=(await rows(`SELECT after,reason FROM core.audit_logs WHERE action='sales.shipment.inspected' ORDER BY id`));
  assert.equal(audit.length,1);
  assert.deepEqual([audit[0].after.measurements,audit[0].after.failed_measurements,audit[0].after.nonconformance,audit[0].reason],[10,2,item.inspection.nonconformance.number,body.note]);
  s=ok(await command(`/sales/shipments/${s.id}/actions/ship`,{version:item.version,shipped_on:'2026-12-21',waybill_no:'IRS-I1',carrier:null})).item;
  assert.deepEqual([s.status,Number(s.quantity)],['shipped',48]);
 });

 await t.test('Rejected inspection: shipment closes, rejected pieces open UYG, the rest is shippable again',async()=>{
  const s=await approved('20');
  assert.equal(await shippable(),'30');
  fails(await inspect(s,{result:'rejected',rejected_quantity:'21',note:'x'}),'REJECTED_QUANTITY_EXCEEDS',422);
  const item=ok(await inspect(s,{result:'rejected',rejected_quantity:'3',note:'Örneklemde 3 parça çapaklı; parti ayıklanacak'})).item;
  assert.deepEqual([item.status,Number(item.quantity),Number(item.inspection.rejected_quantity)],['rejected',20,3]);
  assert.equal(await shippable(),'47');
  // Reddedilen adet girmeden ret: UYG açılmaz, adedin tamamı serbest.
  const other=await approved('5');
  const plain=ok(await inspect(other,{result:'rejected',note:'Belge eksik'})).item;
  assert.deepEqual([plain.status,plain.inspection.rejected_quantity,plain.inspection.nonconformance],['rejected',null,null]);
  assert.equal(await shippable(),'47');
  assert.equal((await rows(`SELECT count(*)::int AS n FROM quality.nonconformances WHERE source='customer_inspection'`))[0].n,2);
 });

 await t.test('Line without requirement: approved shipment ships directly; requirement change is audited',async()=>{
  fails(await setRequirement('hayır'),'INVALID_CUSTOMER_INSPECTION',400);
  ok(await setRequirement(false));
  assert.equal((await line()).customer_inspection_required,false);
  const changed=(await rows(`SELECT before,after FROM core.audit_logs WHERE action='sales.order-line.updated' ORDER BY id DESC LIMIT 1`))[0];
  assert.deepEqual([changed.before.customer_inspection_required,changed.after.customer_inspection_required],[true,false]);
  const s=await approved('10');
  assert.equal(s.inspection_required,false);
  const shipped=ok(await command(`/sales/shipments/${s.id}/actions/ship`,{version:s.version,shipped_on:'2026-12-21',waybill_no:'IRS-I2',carrier:null})).item;
  assert.deepEqual([shipped.status,shipped.inspection],['shipped',null]);
  assert.equal(await shippable(),'37');
 });
});
