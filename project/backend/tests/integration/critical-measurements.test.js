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
import { buildQualityRouter } from '../../src/modules/quality/index.js';
import { buildMachinesRouter } from '../../src/modules/machines/index.js';
// Test DB adresi ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Kritik ölçü (K-145): işaret ve sıklık listeden iş emrine geçer; eksik ölçümle sağlam adet kaydedilmez.
test('Critical characteristics: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Shopfloor-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'kc-admin@example.test',fullName:'Atölye Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='shop-floor-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('kc-admin@example.test',adminPassword);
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
 let terminal, desk, operator, inspector, engineer, wo, plan, ops, revision;
 const PIN={op:'482619',qc:'593718',qe:'614857'};
 // Terminal komutları (ortak hesap): personel + PIN.
 const as=(who,extra={})=>({staff_id:who.id,pin:PIN[who.key],...extra});
 // Kalite kararı uçları ve kalite personelinin işlemleri kalite hesabından (desk), diğerleri atölye terminalinden gider (K-055).
 const QUALITY_PATH=/measure-first-piece$|decide-first-piece$|\/actions\/check$|\/actions\/disposition$|\/actions\/close-rework$/;
 const shop=(path,body,options={})=>command('/production/shop-floor'+path,body,
  {as:QUALITY_PATH.test(path)||[inspector?.id,engineer?.id].includes(body?.staff_id)?desk:terminal,...options});
 const operation=async id=>(await get('/production/shop-floor/operations/'+id,terminal)).data.item;
 // Atölye komutunun yanıtı kısadır (idempotency kaydı en çok 64 KB): yalnız adım ve iş emri kimliği. Güncel ayrıntı GET ile okunur.
 const after=async result=>{const data=ok(result);assert.deepEqual(Object.keys(data.item).sort(),['operation_id','work_order_id']);
  assert.ok(Buffer.byteLength(JSON.stringify(data))<200);return operation(data.item.operation_id);};
 const step=index=>ops[index].id;
 const planOf=async id=>(await get(`/production/work-orders/${id}/plan`)).data.item;
 const planBody=(p,changes={})=>({version:p.version,first_article_required:p.first_article_required,measurement_ratio:p.measurement_ratio,
  cam_revision:p.cam_revision,cam_archive:p.cam_archive,design_archive:p.design_archive,planned_start_date:p.planned_start_date,target_date:p.target_date,
  project_manager_id:p.project_manager_id,production_manager_id:p.production_manager_id,quality_manager_id:p.quality_manager_id,planning_engineer_id:p.planning_engineer_id,
  operations:p.operations.map(op=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
   machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,sheet:op.sheet,first_piece_waived:op.first_piece_waived,first_articles_join:op.first_articles_join,
   characteristics:op.characteristics.map(({id:_id,...ch})=>ch)})),...changes});

 const setting=async value=>{const item=(await get('/settings/settings')).data.items.find(x=>x.key==='critical_measure_interval');
  ok(await command('/settings/settings/actions/update',{items:[{key:item.key,value,version:item.version}]}));};
 const listed=async()=>ok(await get('/quality/control-plans/part-revisions/'+revision)).item;

 await t.test('Balloon list and plan: flag and interval are copied, a blank interval takes the setting and later stays the same',async()=>{
  terminal=await userWith('shop_terminal',['production.shop-floor.use']);desk=await userWith('quality_desk',['quality.inspections.decide']);
  const titles=(await get('/users/job-titles')).data.items, title=titles.find(x=>x.name==='Atölye sorumlusu').id;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title,user_id:null}),201).item,key:'op'};
  ok(await command(`/users/staff/${operator.id}/actions/set-pin`,{pin:'739142'}));
  ok(await shop('/pin',{staff_id:operator.id,pin:'739142',new_pin:PIN.op}));
  const customer=ok(await command('/sales/customers',{code_prefix:'KRT',party:{legal_name:'Kritik Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'KRT-100',description:'Mil',drawing_revision:'A',quantity:'10',unit_price:'25'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-KRT-1'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-KRT-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'LOT-1',material_grade:'AL 7075',material_size:'Ø30',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  plan=await planOf(wo.id);revision=plan.part_revision.id;
  const row=(no,extra={})=>({balloon_no:no,description:'Ø20 çap',kind:'variable',nominal:'20',lower_limit:'19.95',upper_limit:'20.05',unit:'mm',instrument:'KMP-05',is_key:false,...extra});
  const save=characteristics=>command(`/quality/control-plans/part-revisions/${revision}/actions/save`,{version:null,notes:null,characteristics});
  for(const bad of [0,1001,2.5,'5']) fails(await save([row('1',{is_key:true,key_interval:bad})]),'INVALID_KEY_INTERVAL',400);
  ok(await save([row('1',{is_key:true}),row('2',{is_key:true,key_interval:3}),row('3',{key_interval:7})]),201);
  const list=await listed();
  assert.equal(list.default_key_interval,5);
  assert.deepEqual(list.characteristics.map(ch=>[ch.is_key,ch.key_interval]),[[true,null],[true,3],[false,null]]);
  await setting(4);
  assert.equal((await listed()).default_key_interval,4);
  const groups=(await get('/settings/machine-groups')).data.items, group=groups.find(x=>x.code==='5X').id;
  const machine=ok(await command('/settings/machines',{code:'CNC-1',name:'5 eksen',kind:'machine',machine_group_id:group}),201).item;
  const milling=(await get('/settings/operation-types')).data.items.find(x=>x.name==='Frezeleme');
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,planBody(plan,{operations:[{execution:'in_house',operation_type_id:milling.id,process_type_id:null,machine_group_id:group,
   machine_id:machine.id,description:null,document_no:null,planned_quantity:'10',notes:null,sheet:null,first_piece_waived:true,characteristics:plan.balloon_list?.characteristics??list.characteristics.map(({position:_p,...ch})=>ch)}]})));
  await setting(9);
  plan=await planOf(wo.id);
  assert.deepEqual(plan.operations[0].characteristics.map(ch=>[ch.is_key,ch.key_interval]),[[true,4],[true,3],[false,null]]);
  // Değişiklik yokken kayıt yeni sürüm açmaz.
  assert.equal(ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,planBody(plan))).item.version,plan.version);
  await assert.rejects(rows(`UPDATE production.work_order_characteristics SET key_interval=NULL WHERE is_key RETURNING id`));
 });

 await t.test('Critical part: the card flag shows on the plan, the list and the tablet; a request without it keeps the flag',async()=>{
  let part=(await get('/production/parts?q=KRT-100')).data.items[0];
  assert.equal(part.is_critical,false);
  const body=extra=>({version:part.version,name:part.name,material_grade:part.material_grade,material_size:part.material_size,active:true,...extra});
  fails(await command(`/production/parts/${part.id}/actions/update`,body({is_critical:'evet'})),'INVALID_CRITICAL',400);
  part=ok(await command(`/production/parts/${part.id}/actions/update`,body({is_critical:true}))).item;
  assert.equal(part.is_critical,true);
  assert.equal(ok(await command(`/production/parts/${part.id}/actions/update`,body({name:'Mil 2'}))).item.is_critical,true);
  assert.equal((await planOf(wo.id)).line.part_critical,true);
  assert.equal((await get('/production/work-orders')).data.items[0].work_orders[0].part_critical,true);
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:plan.version,material_ready:true}));
  plan=await planOf(wo.id);ops=plan.operations;
  const started=await after(await shop(`/operations/${step(0)}/actions/start`,as(operator,{machine_id:ops[0].machine_id})));
  assert.equal(started.work_order.part_critical,true);
 });

 await t.test('Entries: good pieces need a passing measurement of every critical characteristic at its interval',async()=>{
  const id=step(0), [c1,c2,c3]=(await operation(id)).characteristics;
  const m=(ch,piece,value='20')=>({characteristic_id:ch.id,piece_no:piece,value});
  const record=(good,measurements,extra={})=>shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:String(good),measurements,...extra}));
  // 5 sağlam: 4'te bir → 2, 3'te bir → 2 ölçüm.
  fails(await record(5,[]),'KEY_MEASUREMENTS_MISSING',422);
  fails(await record(5,[m(c1,1),m(c1,2),m(c2,1)]),'KEY_MEASUREMENTS_MISSING',422);
  assert.equal((await rows('SELECT count(*)::int AS n FROM production.operation_entries'))[0].n,0);
  assert.equal((await rows('SELECT count(*)::int AS n FROM quality.measurements'))[0].n,0);
  let op=await after(await record(5,[m(c1,1),m(c1,2),m(c2,1),m(c2,2)]));
  assert.deepEqual([op.good_recorded,op.characteristics.map(ch=>ch.key_measured)],[5,[2,2,undefined]]);
  // 6. parçada sıra gelmedi; 7. parçada yalnız 2. ölçünün sırası geldi.
  ok(await record(1,[]));
  fails(await record(1,[m(c1,1)]),'KEY_MEASUREMENTS_MISSING',422);
  ok(await record(1,[m(c2,1)]));
  // Tolerans dışı ölçüm kritik ölçüyü karşılamaz (9 sağlam: 4'te bir → 3).
  const nc={nonconforming_quantity:'1',nonconformance_description:'Ø20 büyük'};
  fails(await record(2,[m(c1,3,'20.3')],nc),'KEY_MEASUREMENTS_MISSING',422);
  op=await after(await record(2,[m(c1,3,'20.3'),m(c1,1)],nc));
  assert.deepEqual([op.good_recorded,op.characteristics.map(ch=>ch.key_measured)],[9,[3,3,undefined]]);
  // İptal edilen kaydın ölçümleri sayılmaz; yeniden kayıt en çok kendi adedi kadar ölçüm ister.
  const first=op.entries.find(e=>e.entry_no===1);
  ok(await command(`/production/operation-entries/${first.id}/actions/cancel`,{reason:'Yanlış giriş'}));
  op=await operation(id);
  assert.deepEqual([op.good_recorded,op.characteristics.map(ch=>ch.key_measured)],[4,[1,1,undefined]]);
  fails(await record(1,[m(c1,1)]),'KEY_MEASUREMENTS_MISSING',422);
  ok(await record(1,[m(c1,1),m(c2,1)]));
  // Yalnız hatalı parça: ölçüm zorunlu değil.
  ok(await record(0,[],nc));
  assert.ok(c3);
 });
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / kritik ölçü takibi (Adım 57, K-145) — gerçek test DB'si ve HTTP.
 */
