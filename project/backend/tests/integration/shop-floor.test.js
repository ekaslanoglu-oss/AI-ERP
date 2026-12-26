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
// Tezgâh bakımı (K-106): bakımdaki tezgâhta başlatma / yeni ayar yok.
import { buildMachinesRouter } from '../../src/modules/machines/index.js';
// Test DB adresi ve sıfırlama.
import { url,resetTestDatabase } from './test-db.js';
// Ortak scrypt (eski 4 haneli PIN özetini doğrudan yazmak için).
import { hashSecret } from '../../src/core/security/kdf.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Ana test: PIN, atölye akışı, ilk parça, ölçüm, uygunsuzluk, kısmi aktarım, iş emri tamamlanması.
test('Shop floor, first piece, measurements and nonconformances: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Shopfloor-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'shop-admin@example.test',fullName:'Atölye Yöneticisi',password:adminPassword});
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
 const cookie=await login('shop-admin@example.test',adminPassword);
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
 let operatorTitle, terminal, desk, operator, inspector, engineer, cnc1, cnc2, fiveAxis, wo, plan, ops, quote;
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
 // Sevkiyat (Adım 12): hazırla → kalite onayı (COC) → denetim kabulü → sevk et.
 const shipment=async(workOrderId,quantity)=>{
  let s=ok(await command('/sales/shipments',{work_order_id:workOrderId,quantity,notes:null}),201).item;
  s=ok(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version,note:null})).item;
  s=ok(await command(`/sales/shipments/${s.id}/actions/inspect`,{version:s.version,result:'accepted',inspected_on:'2026-11-20',inspector_name:null,note:null})).item;
  return ok(await command(`/sales/shipments/${s.id}/actions/ship`,{version:s.version,shipped_on:'2026-11-21',waybill_no:'IRS-1',carrier:null})).item;
 };
 const planOf=async id=>(await get(`/production/work-orders/${id}/plan`)).data.item;
 const planBody=(p,changes={})=>({version:p.version,first_article_required:p.first_article_required,measurement_ratio:p.measurement_ratio,
  cam_revision:p.cam_revision,cam_archive:p.cam_archive,design_archive:p.design_archive,planned_start_date:p.planned_start_date,target_date:p.target_date,
  project_manager_id:p.project_manager_id,production_manager_id:p.production_manager_id,quality_manager_id:p.quality_manager_id,planning_engineer_id:p.planning_engineer_id,
  operations:p.operations.map(op=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
   machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,sheet:op.sheet,first_piece_waived:op.first_piece_waived,first_articles_join:op.first_articles_join,
   characteristics:op.characteristics.map(({id:_id,...ch})=>ch)})),...changes});

 await t.test('Migration: tables, permissions, Tesviye system code',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['production.shop-floor.use','production.operations.correct','users.staff.pin','quality.nonconformances.read','quality.inspections.decide']) assert.ok(me.permissions.includes(code),code);
  const types=(await get('/settings/operation-types')).data.items;
  assert.equal(types.find(x=>x.name==='Tesviye').code,'deburring');
  const tables=(await rows(`SELECT table_schema||'.'||table_name AS name FROM information_schema.tables WHERE table_schema IN ('production','quality')`)).map(r=>r.name);
  for(const name of ['production.work_order_characteristics','production.operation_setups','production.operation_entries','quality.measurements','quality.nonconformances'])
   assert.ok(tables.includes(name),name);
  terminal=await userWith('shop_terminal',['production.shop-floor.use']);
  // K-060: kalite hesabı atölye izni olmadan da atölye ekranını ve kalite uçlarını kullanır.
  desk=await userWith('quality_desk',['quality.inspections.decide']);
  assert.equal((await get('/production/shop-floor/work-orders',desk)).res.status,200);
  fails(await get('/production/shop-floor/work-orders',await userWith('no_shop',['production.work-orders.read'])),'FORBIDDEN',403);
 });

 await t.test('PIN: admin sets a temporary PIN, first use forces a change, five failures lock, admin unlocks; no hash leaks',async()=>{
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id;
  // K-062 başlangıç değerleri: operatör yalnız talaşlıda çalışır; atölye sorumlusu hepsini yapar; tesviyeci yalnız elle adımda.
  const roles=name=>{const x=titles.find(row=>row.name===name);return [x.starts_machining,x.works_machining,x.works_manual,x.works_lifecycle];};
  assert.deepEqual([roles('Operatör'),roles('Atölye sorumlusu'),roles('Tesviye operatörü'),roles('Depo sorumlusu'),roles('Kalite mühendisi')],
   [[false,true,false,false],[true,true,true,true],[false,false,true,false],[false,false,false,true],[false,false,false,false]]);
  // Bu testte operatör bütün üretim adımlarını yapar; kısıt aşağıda ayrıca sınanır.
  operatorTitle=titles.find(x=>x.name==='Operatör');
  operatorTitle=ok(await command(`/users/job-titles/${operatorTitle.id}/actions/update`,{version:operatorTitle.version,name:operatorTitle.name,department:'production',starts_machining:true,works_machining:true,works_manual:true,works_lifecycle:true,active:true})).item;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title('Operatör'),user_id:null}),201).item,key:'op'};
  inspector={...ok(await command('/users/staff',{full_name:'Kalite Deneme',employee_no:'K-01',job_title_id:title('Kalite kontrol teknisyeni'),user_id:null}),201).item,key:'qc'};
  engineer={...ok(await command('/users/staff',{full_name:'Mühendis Deneme',employee_no:'K-02',job_title_id:title('Kalite mühendisi'),user_id:null}),201).item,key:'qe'};
  fails(await command(`/users/staff/${operator.id}/actions/set-pin`,{pin:'123456'}),'WEAK_PIN',422);
  // K-071: yeni PIN tam 6 rakam.
  fails(await command(`/users/staff/${operator.id}/actions/set-pin`,{pin:'4826'}),'INVALID_PIN',400);
  fails(await command(`/users/staff/${operator.id}/actions/set-pin`,{pin:'12a4'}),'INVALID_PIN',400);
  fails(await command(`/users/staff/${operator.id}/actions/set-pin`,{pin:'739142'},{as:terminal}),'FORBIDDEN',403);
  for(const who of [operator,inspector,engineer]) ok(await command(`/users/staff/${who.id}/actions/set-pin`,{pin:'739142'}));
  const listed=(await get('/production/shop-floor/staff',terminal)).data.items.find(x=>x.id===operator.id);
  assert.deepEqual([listed.has_pin,listed.pin_temporary,listed.department],[true,true,'production']);
  assert.ok(!JSON.stringify((await get('/users/staff')).data).includes('scrypt'));
  // Geçici PIN ile işlem yapılamaz; personel kendi PIN'ini belirler.
  fails(await shop('/operations/1/actions/start',{staff_id:operator.id,pin:'739142'}),'PIN_CHANGE_REQUIRED',403);
  fails(await shop('/pin',{staff_id:operator.id,pin:'739142',new_pin:'111111'}),'WEAK_PIN',422);
  fails(await shop('/pin',{staff_id:operator.id,pin:'0000',new_pin:PIN.op}),'PIN_INVALID',422);
  for(const who of [operator,inspector,engineer]) ok(await shop('/pin',{staff_id:who.id,pin:'739142',new_pin:PIN[who.key]}));
  assert.equal((await get('/production/shop-floor/staff',terminal)).data.items.find(x=>x.id===operator.id).pin_temporary,false);
  // Deneme sayısı sistem ayarıdır (K-139): 3 yapılınca 3. hata kilitler, audit gerçek sınırı yazar.
  ok(await command('/settings/settings/actions/update',{items:[{key:'staff_pin_attempts',value:3,version:0}]}));
  for(let i=0;i<2;i++) fails(await shop('/pin',{staff_id:inspector.id,pin:'0000',new_pin:'582093'}),'PIN_INVALID');
  fails(await shop('/pin',{staff_id:inspector.id,pin:'0000',new_pin:'582093'}),'PIN_LOCKED',423);
  assert.equal((await rows(`SELECT after->>'attempts' AS n FROM core.audit_logs WHERE action='users.staff.access-locked'`))[0].n,'3');
  await rows(`UPDATE system.staff SET pin_locked_until=NULL,pin_lockouts=0 WHERE id=CAST(:id AS bigint) RETURNING id`,{id:inspector.id});
  await rows(`DELETE FROM system.login_attempts RETURNING id`);
  ok(await command('/settings/settings/actions/update',{items:[{key:'staff_pin_attempts',value:5,version:1}]}));
  // Yanlış PIN: 4 hata PIN_INVALID, 5. hata kilit; doğru PIN de kilitliyken reddedilir (doğru PIN sayacı sıfırlamıştı).
  for(let i=0;i<4;i++) fails(await shop('/pin',{staff_id:operator.id,pin:'0000',new_pin:'582093'}),'PIN_INVALID');
  fails(await shop('/pin',{staff_id:operator.id,pin:'0000',new_pin:'582093'}),'PIN_LOCKED',423);
  fails(await shop('/operations/1/actions/start',as(operator)),'PIN_LOCKED',423);
  assert.equal((await get('/production/shop-floor/staff',terminal)).data.items.find(x=>x.id===operator.id).pin_locked,true);
  ok(await command(`/users/staff/${operator.id}/actions/unlock-pin`,{}));
  const actions=(await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='system.staff' AND action LIKE 'users.staff.access%' ORDER BY id`));
  assert.ok(actions.some(a=>a.action==='users.staff.access-locked'));assert.ok(actions.some(a=>a.action==='users.staff.access-unlocked'));
  assert.ok(!JSON.stringify(actions).includes(PIN.op));
  const stored=await rows(`SELECT request_hash FROM core.idempotency_records`);assert.ok(stored.length>0);
 });

 await t.test('Setup: machines, order, plan with characteristics and Tesviye template, release',async()=>{
  fiveAxis=(await get('/settings/machine-groups')).data.items.find(x=>x.code==='5X');
  cnc1=ok(await command('/settings/machines',{code:'CNC-101',name:'5 eksen A',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  cnc2=ok(await command('/settings/machines',{code:'CNC-102',name:'5 eksen B',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-500',description:'Burç',drawing_revision:'A',quantity:'10',unit_price:'25'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  quote=(await get('/sales/quotes/'+created.id)).data.item;
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-SF-1'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-SF-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'LOT-77',
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  // İmalat şablonu: Tesviye son kontrolden hemen önce (dış proses yok).
  const template=(await get(`/production/work-orders/${wo.id}/plan-template?source=method&method=in_house`)).data.item;
  const types=(await get('/settings/operation-types')).data.items, typeName=new Map(types.map(x=>[x.id,x.name]));
  assert.deepEqual(template.operations.map(op=>typeName.get(op.operation_type_id)),['Hammadde siparişi','Hammadde girdi kontrol','Tesviye','Son kontrol','Paketleme','Sevkiyat']);
  const milling=types.find(x=>x.name==='Frezeleme');
  const characteristics=[{balloon_no:'1',description:'Ø20 çap',kind:'variable',nominal:'20',lower_limit:'19.95',upper_limit:'20.05',unit:'mm',instrument:'KMP-05'},
   {balloon_no:'2',description:'Çapak yok',kind:'attribute'}];
  const operations=[...template.operations.slice(0,2),{execution:'in_house',operation_type_id:milling.id,process_type_id:null,machine_group_id:fiveAxis.id,machine_id:cnc1.id,
   description:'1.OP',document_no:'PRT-500',planned_quantity:'10',notes:null,sheet:{sequence_label:'1. Operasyon',measurement_ratio:'50',sub_operations:[]},characteristics},
   ...template.operations.slice(2).map(op=>typeName.get(op.operation_type_id)==='Son kontrol'?{...op,characteristics:[{balloon_no:'1',kind:'attribute',description:'Genel görünüş'}]}:op)];
  plan=await planOf(wo.id);
  const body=planBody(plan,{operations});
  // Ölçü yalnız talaşlı ve kontrol adımlarında; balon no adımda tekil.
  fails(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{...body,operations:operations.map((op,i)=>i===0?{...op,characteristics:[{balloon_no:'1',kind:'attribute'}]}:op)}),'CHARACTERISTICS_NOT_ALLOWED',422);
  fails(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{...body,operations:operations.map((op,i)=>i===2?{...op,characteristics:[...characteristics,{balloon_no:'1',kind:'attribute'}]}:op)}),'DUPLICATE_BALLOON',422);
  // Görsel kontrol (K-073): ölçü alınmayan türde ölçü tanımlanamaz.
  const visual=types.find(x=>x.name==='Görsel kontrol');
  fails(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{...body,operations:[...operations,{...operations.at(-1),operation_type_id:visual.id,process_type_id:null,
   machine_group_id:null,machine_id:null,sheet:null,first_articles_join:false,characteristics:[{balloon_no:'1',kind:'attribute',description:'Genel görünüş'}]}]}),'CHARACTERISTICS_NOT_ALLOWED',422);
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,body));
  plan=await planOf(wo.id);
  assert.deepEqual(plan.operations[2].characteristics.map(ch=>[ch.balloon_no,ch.lower_limit,ch.upper_limit]),[['1','19.95','20.05'],['2',null,null]]);
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:plan.version,material_ready:true}));
  plan=await planOf(wo.id);ops=plan.operations;
  assert.equal(ops.length,7);
 });

 await t.test('Order steps carry no quantity; inspection steps need quality staff and are approved on entry; partial transfer limit',async()=>{
  fails(await shop(`/operations/${step(1)}/actions/start`,as(operator)),'PREVIOUS_STEP_NOT_COMPLETED',409);
  ok(await shop(`/operations/${step(0)}/actions/start`,as(operator)));
  fails(await shop(`/operations/${step(0)}/actions/record`,as(operator,{good_quantity:'1'})),'NOT_A_QUANTITY_STEP',409);
  ok(await shop(`/operations/${step(0)}/actions/complete`,as(operator)));
  ok(await shop(`/operations/${step(1)}/actions/start`,as(inspector)));
  fails(await shop(`/operations/${step(1)}/actions/record`,as(operator,{good_quantity:'10'}),{as:desk}),'QUALITY_STAFF_REQUIRED',422);
  // K-055: kontrol adımının kaydı atölye terminalinden girilemez (kalite PIN'iyle bile).
  fails(await shop(`/operations/${step(1)}/actions/record`,as(inspector,{good_quantity:'10'}),{as:terminal}),'QUALITY_ACCOUNT_REQUIRED',403);
  const recorded=await after(await shop(`/operations/${step(1)}/actions/record`,as(inspector,{good_quantity:'10'})));
  assert.deepEqual([recorded.good,recorded.remaining,recorded.entries[0].check_status,recorded.entries[0].checked_by_name],['10','0','approved','Kalite Deneme']);
  fails(await shop(`/operations/${step(1)}/actions/record`,as(inspector,{good_quantity:'1'})),'EXTRA_NOT_CONFIRMED',409);
  ok(await shop(`/operations/${step(1)}/actions/complete`,as(inspector)));
 });

 await t.test('First piece: machine required, measurements stored even out of tolerance, quality decides, rejection opens a report and needs a new setup',async()=>{
  const id=step(2);
  fails(await shop(`/operations/${id}/actions/start`,as(operator)),'MACHINE_REQUIRED',422);
  // K-062: görevi talaşlı adımı başlatmaya yetkili olmayan personel başlatamaz; kalite personeli de üretim adımını başlatamaz.
  operatorTitle=ok(await command(`/users/job-titles/${operatorTitle.id}/actions/update`,{version:operatorTitle.version,name:operatorTitle.name,department:'production',starts_machining:false,works_machining:true,works_manual:true,works_lifecycle:true,active:true})).item;
  fails(await shop(`/operations/${id}/actions/start`,as(operator,{machine_id:cnc1.id})),'STAFF_NOT_AUTHORIZED_FOR_STEP',422);
  fails(await shop(`/operations/${id}/actions/start`,as(inspector,{machine_id:cnc1.id}),{as:terminal}),'STAFF_NOT_AUTHORIZED_FOR_STEP',422);
  // K-063: üretim adımı kalite hesabından başlatılamaz (yetkili personelin PIN'iyle bile).
  fails(await shop(`/operations/${id}/actions/start`,as(operator,{machine_id:cnc1.id}),{as:desk}),'SHOP_TERMINAL_REQUIRED',403);
  operatorTitle=ok(await command(`/users/job-titles/${operatorTitle.id}/actions/update`,{version:operatorTitle.version,name:operatorTitle.name,department:'production',starts_machining:true,works_machining:true,works_manual:true,works_lifecycle:true,active:true})).item;
  // K-061: planlanandan (cnc1) farklı tezgâh gerekçesiz başlatılamaz.
  fails(await shop(`/operations/${id}/actions/start`,as(operator,{machine_id:cnc2.id})),'MACHINE_CHANGE_REASON_REQUIRED',422);
  // K-106: açık arıza emri olan tezgâhta adım başlatılmaz; emir iptal edilince (veya tamamlanınca) tezgâh serbest kalır.
  const breakdown=ok(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc1.id,description:'Eksen alarmı'}),201);
  fails(await shop(`/operations/${id}/actions/start`,as(operator,{machine_id:cnc1.id})),'MACHINE_UNDER_MAINTENANCE',409);
  ok(await command(`/machines/maintenance-orders/${breakdown.id}/actions/cancel`,{version:breakdown.version,reason:'Alarm sıfırlandı, arıza yok'}));
  let item=await after(await shop(`/operations/${id}/actions/start`,as(operator,{machine_id:cnc1.id})));
  assert.deepEqual([item.status,item.first_piece_required,item.last_setup.first_piece_status,item.last_setup.machine_code],['started',true,'pending','CNC-101']);
  fails(await shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:'1'})),'FIRST_PIECE_NOT_APPROVED',409);
  const [ch1,ch2]=item.characteristics, setup1=item.last_setup.id;
  // K-055: ilk parçayı kalite ölçer; operatör PIN'i ve atölye terminali reddedilir.
  fails(await shop(`/setups/${setup1}/actions/measure-first-piece`,as(operator,{measurements:[{characteristic_id:ch1.id,value:'20.20'}]})),'QUALITY_STAFF_REQUIRED',422);
  fails(await shop(`/setups/${setup1}/actions/measure-first-piece`,as(inspector,{measurements:[{characteristic_id:ch1.id,value:'20.20'}]}),{as:terminal}),'FORBIDDEN',403);
  fails(await shop(`/setups/${setup1}/actions/measure-first-piece`,as(inspector,{measurements:[{characteristic_id:ch1.id,ok:true}]})),'INVALID_MEASUREMENT',422);
  item=await after(await shop(`/setups/${setup1}/actions/measure-first-piece`,as(inspector,{measurements:[{characteristic_id:ch1.id,value:'20.20'},{characteristic_id:ch2.id,ok:true}]})));
  assert.deepEqual(item.setups[0].measurements.map(m=>[m.value,m.result,m.instrument]),[['20.2000','fail','KMP-05'],[null,'pass',null]]);
  fails(await shop(`/setups/${setup1}/actions/decide-first-piece`,as(operator,{decision:'approved'})),'QUALITY_STAFF_REQUIRED',422);
  // K-055: ilk parça kararı atölye terminalinden verilemez.
  fails(await shop(`/setups/${setup1}/actions/decide-first-piece`,as(inspector,{decision:'rejected',nonconformance_description:'x'}),{as:terminal}),'FORBIDDEN',403);
  fails(await shop(`/setups/${setup1}/actions/decide-first-piece`,as(inspector,{decision:'approved'})),'FIRST_PIECE_HAS_FAILURES',422);
  item=await after(await shop(`/setups/${setup1}/actions/decide-first-piece`,as(inspector,{decision:'rejected',nonconformance_description:'Ø20 çap 20,20 ölçüldü'})));
  assert.equal(item.last_setup.first_piece_status,'rejected');
  assert.deepEqual(item.nonconformances.map(n=>[n.source,n.quantity,n.status]),[['first_piece','1.0000','open']]);
  assert.match(item.nonconformances[0].number,/^UYG-\d{4}-0001$/);
  assert.deepEqual([item.consumed,item.remaining],['1','9']);
  fails(await shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:'1'})),'FIRST_PIECE_NOT_APPROVED',409);
  // Yeni ayar (makine değişti): ilk parça yeniden; ölçülmeden onay yok.
  fails(await shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc2.id})),'REASON_REQUIRED',400);
  // K-106: süren planlı bakımdaki tezgâhta yeni ayar açılmaz (açık ama başlamamış planlı bakım durdurmaz).
  const cnc2Plan=ok(await command('/machines/maintenance-plans',{machine_id:cnc2.id,name:'Yağlama',interval_days:30,next_due_on:'2026-12-01'}),201);
  let service=ok(await command('/machines/maintenance-orders',{kind:'planned',plan_id:cnc2Plan.id}),201);
  service=ok(await command(`/machines/maintenance-orders/${service.id}/actions/start`,{version:service.version}));
  fails(await shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc2.id,reason:'Tezgâh değişti'})),'MACHINE_UNDER_MAINTENANCE',409);
  ok(await command(`/machines/maintenance-orders/${service.id}/actions/complete`,{version:service.version,work_done:'Yağlandı',duration_minutes:20}));
  item=await after(await shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc2.id,reason:'Tezgâh değişti'})));
  const setup2=item.last_setup.id;
  assert.deepEqual([item.last_setup.setup_no,item.last_setup.machine_code,item.last_setup.first_piece_status],[2,'CNC-102','pending']);
  fails(await shop(`/operations/${id}/actions/new-setup`,as(operator,{machine_id:cnc2.id,reason:'x'})),'FIRST_PIECE_PENDING',409);
  fails(await shop(`/setups/${setup2}/actions/decide-first-piece`,as(inspector,{decision:'approved'})),'FIRST_PIECE_NOT_MEASURED',422);
  fails(await shop(`/setups/${setup1}/actions/measure-first-piece`,as(inspector,{measurements:[{characteristic_id:ch1.id,value:'20'}]})),'FIRST_PIECE_NOT_PENDING',409);
  ok(await shop(`/setups/${setup2}/actions/measure-first-piece`,as(inspector,{measurements:[{characteristic_id:ch1.id,value:'20.01'},{characteristic_id:ch2.id,ok:true}]})));
  item=await after(await shop(`/setups/${setup2}/actions/decide-first-piece`,as(inspector,{decision:'approved',note:'Uygun'})));
  assert.equal(item.last_setup.first_piece_status,'approved');
  const audit=await rows(`SELECT action,after FROM core.audit_logs WHERE action LIKE 'quality.first-piece.%' ORDER BY id`);
  assert.deepEqual(audit.map(a=>a.action),['quality.first-piece.measured','quality.first-piece.rejected','quality.first-piece.measured','quality.first-piece.approved']);
  assert.equal(audit[1].after.staff_name,'Kalite Deneme');
 });

 await t.test('Entries: out-of-tolerance pieces must be counted as nonconforming; limit and concurrency; checker is quality and not the performer',async()=>{
  const id=step(2), item=await operation(id), [ch1]=item.characteristics;
  // Tolerans dışı parça sağlam sayılamaz; kayıt geri alınır.
  fails(await shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:'2',measurements:[{characteristic_id:ch1.id,piece_no:1,value:'20.30'}]})),'FAILED_PIECES_NOT_COUNTED',422);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM production.operation_entries WHERE operation_id=:id`,{id}))[0].n,0);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM quality.measurements WHERE context='sample'`))[0].n,0);
  // 7 sağlam + 1 hatalı (tolerans dışı) → UYG raporu; ölçümler saklanır.
  let result=await after(await shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:'7',nonconforming_quantity:'1',nonconformance_description:'Ø20 büyük',
   measurements:[{characteristic_id:ch1.id,piece_no:1,value:'20.00'},{characteristic_id:ch1.id,piece_no:8,value:'20.30'}]})));
  assert.deepEqual([result.good,result.consumed,result.remaining,result.entries[0].check_status],['7','9','1','pending']);
  assert.deepEqual(result.entries[0].measurements.map(m=>m.result),['pass','fail']);
  assert.equal(result.entries[0].nonconformance_numbers.length,1);
  assert.deepEqual([result.sampling.ratio,result.sampling.required,result.sampling.measured],['50.00',4,2]);
  fails(await shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:'2'})),'EXTRA_NOT_CONFIRMED',409);
  // Kalan 1 parça için eşzamanlı iki kayıt: biri kazanır.
  const both=await Promise.all([1,2].map(()=>shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:'1'}))));
  assert.deepEqual(both.map(r=>r.res.status).sort(),[200,409]);
  // Tekrar istek aynı yanıtı döner, ikinci kayıt açmaz.
  result=await operation(id);
  const pending=result.entries.filter(e=>e.check_status==='pending');
  assert.equal(pending.length,2);
  fails(await shop(`/entries/${pending[0].id}/actions/check`,as(operator)),'QUALITY_STAFF_REQUIRED',422);
  fails(await shop(`/entries/${pending[0].id}/actions/check`,as(inspector),{as:terminal}),'FORBIDDEN',403);
  const key=randomUUID(), checked=ok(await shop(`/entries/${pending[0].id}/actions/check`,as(inspector),{key}));
  const replay=await shop(`/entries/${pending[0].id}/actions/check`,as(inspector),{key});
  assert.equal(replay.res.headers.get('idempotency-replayed'),'true');assert.deepEqual(replay.data,checked);
  fails(await shop(`/entries/${pending[0].id}/actions/check`,as(engineer)),'ENTRY_NOT_PENDING',409);
  fails(await shop(`/operations/${id}/actions/complete`,as(operator)),'ENTRIES_PENDING_CHECK',409);
  ok(await shop(`/entries/${pending[1].id}/actions/check`,as(engineer)));
  fails(await shop(`/operations/${id}/actions/complete`,as(operator)),'NONCONFORMANCE_OPEN',409);
 });

 await t.test('Nonconformance dispositions: deviation number for use-as-is, rework closed by quality; recovered pieces return to good',async()=>{
  const id=step(2);
  let item=await operation(id);
  const [firstPiece,production]=item.nonconformances;
  fails(await shop(`/nonconformances/${firstPiece.id}/actions/disposition`,as(inspector,{disposition:'use_as_is'})),'DEVIATION_NO_REQUIRED',422);
  fails(await shop(`/nonconformances/${firstPiece.id}/actions/disposition`,as(operator,{disposition:'scrap'})),'QUALITY_STAFF_REQUIRED',422);
  fails(await shop(`/nonconformances/${firstPiece.id}/actions/disposition`,as(inspector,{disposition:'scrap'}),{as:terminal}),'FORBIDDEN',403);
  fails(await shop(`/nonconformances/${firstPiece.id}/actions/close-rework`,as(inspector,{accepted_quantity:'1'}),{as:terminal}),'FORBIDDEN',403);
  ok(await shop(`/nonconformances/${firstPiece.id}/actions/disposition`,as(inspector,{disposition:'use_as_is',customer_deviation_no:'SAP-2026-01'})));
  item=await after(await shop(`/nonconformances/${production.id}/actions/disposition`,as(inspector,{disposition:'rework',note:'Çap yeniden işlenecek'})));
  assert.deepEqual(item.nonconformances.map(n=>[n.status,n.disposition]),[['closed','use_as_is'],['rework','rework']]);
  fails(await shop(`/nonconformances/${firstPiece.id}/actions/close-rework`,as(inspector,{accepted_quantity:'1'})),'NONCONFORMANCE_NOT_IN_REWORK',409);
  fails(await shop(`/nonconformances/${production.id}/actions/close-rework`,as(inspector,{accepted_quantity:'2'})),'INVALID_ACCEPTED_QUANTITY',422);
  item=await after(await shop(`/nonconformances/${production.id}/actions/close-rework`,as(inspector,{accepted_quantity:'1',note:'Uygun'})));
  assert.deepEqual([item.good,item.nonconforming,item.recovered,item.open_nonconformances],['10','2','2',0]);
  // Ofis raporu ve listesi; terminal hesabı okuyamaz.
  const list=(await get('/quality/nonconformances?status=all')).data;
  assert.equal(list.total,2);
  const report=(await get('/quality/nonconformances/'+production.id)).data.item;
  assert.deepEqual([report.work_order.number,report.work_order.lot_no,report.disposition,report.recovered_quantity,report.detected_by.name],[wo.number,'LOT-77','rework','1.0000','Operatör Örnek']);
  assert.ok(report.measurements.some(m=>m.result==='fail'&&m.value==='20.3000'));
  fails(await get('/quality/nonconformances',terminal),'FORBIDDEN',403);
  fails(await get('/production/work-orders',terminal),'FORBIDDEN',403);
  ok(await shop(`/operations/${id}/actions/complete`,as(operator)));
 });

 await t.test('Plan after start: started steps are locked, later steps editable with a reason; a started step keeps its execution (K-069); cancel blocked',async()=>{
  plan=await planOf(wo.id);
  const body=planBody(plan,{reason:'Ek kontrol adımı'});
  fails(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{...body,operations:body.operations.map((op,i)=>i===2?{...op,description:'değişti'}:op)}),'OPERATION_STARTED',409);
  fails(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{...body,operations:body.operations.slice(1)}),'OPERATION_STARTED',409);
  // Yöntem artık adımın yapılışında (K-069): başlamış adımın yapılışı değiştirilemez.
  fails(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{...body,operations:body.operations.map((op,i)=>i===0?{...op,execution:'purchase'}:op)}),'OPERATION_STARTED',409);
  // Başlamamış Tesviye adımına not eklemek serbest; başlamış adımlar ve kayıtları korunur.
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{...body,operations:body.operations.map((op,i)=>i===3?{...op,notes:'Keskin kenar kırılacak'}:op)}));
  plan=await planOf(wo.id);ops=plan.operations;
  assert.equal(ops[3].notes,'Keskin kenar kırılacak');
  assert.equal((await rows(`SELECT count(*)::int AS n FROM production.operation_entries`))[0].n,3);
  const order=(await get('/sales/orders/'+plan.order.id)).data.item;
  fails(await command(`/sales/orders/${order.id}/lines/${order.lines[0].id}/actions/cancel`,{version:order.version,reason:'deneme'}),'WORK_ORDER_STARTED',409);
 });

 await t.test('Entry cancellation (office) with reason; used quantity cannot be cancelled; completion closes the work order; FRM-10 data filled',async()=>{
  const deburr=step(3), final=step(4);
  ok(await shop(`/operations/${deburr}/actions/start`,as(operator)));
  let item=await after(await shop(`/operations/${deburr}/actions/record`,as(operator,{good_quantity:'10'})));
  const wrong=item.entries[0].id;
  const correct=await userWith('corrector',['production.operations.correct','production.work-orders.read']);
  fails(await command(`/production/operation-entries/${wrong}/actions/cancel`,{reason:'x'},{as:terminal}),'FORBIDDEN',403);
  fails(await command(`/production/operation-entries/${wrong}/actions/cancel`,{},{as:correct}),'REASON_REQUIRED',400);
  item=await after(await command(`/production/operation-entries/${wrong}/actions/cancel`,{reason:'Adet yanlış girildi'},{as:correct}));
  assert.deepEqual([item.good,item.entries[0].check_status,item.entries[0].cancel_reason],['0','cancelled','Adet yanlış girildi']);
  fails(await command(`/production/operation-entries/${wrong}/actions/cancel`,{reason:'x'},{as:correct}),'ENTRY_ALREADY_CANCELLED',409);
  item=await after(await shop(`/operations/${deburr}/actions/record`,as(operator,{good_quantity:'10'})));
  const right=item.entries[1].id;
  // Son kontrol tesviye bitmeden başlar (kısmi aktarım); kalite kaydı onaylı girer.
  ok(await shop(`/operations/${final}/actions/start`,as(inspector)));
  ok(await shop(`/operations/${final}/actions/record`,as(inspector,{good_quantity:'10'})));
  fails(await command(`/production/operation-entries/${right}/actions/cancel`,{reason:'deneme'},{as:correct}),'ENTRY_QUANTITY_USED',409);
  fails(await shop(`/operations/${final}/actions/complete`,as(inspector)),'PREVIOUS_STEP_NOT_COMPLETED',409);
  ok(await shop(`/entries/${right}/actions/check`,as(inspector)));
  ok(await shop(`/operations/${deburr}/actions/complete`,as(operator)));
  ok(await shop(`/operations/${final}/actions/complete`,as(inspector)));
  // Kendi kaydını onaylayamama sınaması için kalite teknisyeni görevine sipariş/sevk adımı yetkisi verilir (K-062); işlem atölye terminalinden girilir (K-063).
  const qcTitle=(await get('/users/job-titles')).data.items.find(x=>x.name==='Kalite kontrol teknisyeni');
  fails(await shop(`/operations/${step(5)}/actions/start`,as(inspector),{as:terminal}),'STAFF_NOT_AUTHORIZED_FOR_STEP',422);
  ok(await command(`/users/job-titles/${qcTitle.id}/actions/update`,{version:qcTitle.version,name:qcTitle.name,department:'quality',starts_machining:false,works_machining:false,works_manual:false,works_lifecycle:true,active:true}));
  for(const index of [5]) {
   const performer=inspector;
   ok(await shop(`/operations/${step(index)}/actions/start`,as(performer),{as:terminal}));
   const recorded=await after(await shop(`/operations/${step(index)}/actions/record`,as(performer,{good_quantity:'10'}),{as:terminal}));
   if(index===5) fails(await shop(`/entries/${recorded.entries[0].id}/actions/check`,as(inspector)),'SELF_CHECK_NOT_ALLOWED',422);
   ok(await shop(`/entries/${recorded.entries[0].id}/actions/check`,as(engineer)));
   ok(await shop(`/operations/${step(index)}/actions/complete`,as(operator)));
  }
  // Sevkiyat adımı tabletten işlenmez; ofisteki sevk kaydıyla ilerler (K-066).
  fails(await shop(`/operations/${step(6)}/actions/start`,as(operator)),'SHIPPING_FROM_OFFICE',409);
  const readyRow=(await get('/sales/shipments/ready')).data.items.find(x=>x.id===wo.id);
  assert.equal(readyRow.available_quantity,'10');
  // Teslimat adresi önerisi: müşterinin Sevk adresi yoksa Fatura adresi ("adres, şehir").
  assert.equal(readyRow.default_delivery_address,'Örnek Cad. 1, Ankara');
  fails(await get('/sales/shipments',terminal),'FORBIDDEN',403);
  fails(await command('/sales/shipments',{work_order_id:wo.id,quantity:'11',notes:null}),'SHIPMENT_QUANTITY_EXCEEDS',409);
  fails(await command('/sales/shipments',{work_order_id:wo.id,quantity:'1',notes:null,delivery_address:'x'.repeat(1001)}),'INVALID_DELIVERY_ADDRESS',400);
  let first=ok(await command('/sales/shipments',{work_order_id:wo.id,quantity:'4',notes:'İlk parti',delivery_address:'  Depo Kapısı 3\nÖrnek Cad. 1, Ankara  '}),201).item;
  assert.match(first.number,/^SVK-\d{4}-0001$/);assert.deepEqual([first.status,first.coc_number],['draft',null]);
  // Kullanıcının yazdığı adres kırpılıp kayda kopyalanır (satır sonu korunur).
  assert.equal(first.delivery_address,'Depo Kapısı 3\nÖrnek Cad. 1, Ankara');
  // Sevke ayrılan adet düşer; iptal edilen geri döner (kısmi sevk, K-064).
  const spare=ok(await command('/sales/shipments',{work_order_id:wo.id,quantity:'6',notes:null}),201).item;
  assert.equal(spare.delivery_address,null);
  fails(await command('/sales/shipments',{work_order_id:wo.id,quantity:'1',notes:null}),'SHIPMENT_QUANTITY_EXCEEDS',409);
  fails(await command(`/sales/shipments/${spare.id}/actions/cancel`,{version:spare.version}),'REASON_REQUIRED',400);
  ok(await command(`/sales/shipments/${spare.id}/actions/cancel`,{version:spare.version,reason:'Yanlış adet'}));
  // Kalite onayı izin ister ve COC numarası verir (K-034); denetim kabulü olmadan sevk yok (K-035).
  fails(await command(`/sales/shipments/${first.id}/actions/approve`,{version:first.version,note:null},{as:terminal}),'FORBIDDEN',403);
  fails(await command(`/sales/shipments/${first.id}/actions/ship`,{version:first.version,shipped_on:'2026-11-21',waybill_no:null,carrier:null}),'SHIPMENT_STATUS_INVALID',409);
  // K-068: kalite hesabı (yalnız kalite izni) sevkiyatları görür ve onaylar; sevkiyat hazırlayamaz.
  assert.equal((await get('/sales/shipments',desk)).res.status,200);
  fails(await command('/sales/shipments',{work_order_id:wo.id,quantity:'1',notes:null},{as:desk}),'FORBIDDEN',403);
  first=ok(await command(`/sales/shipments/${first.id}/actions/approve`,{version:first.version,note:null},{as:desk})).item;
  assert.deepEqual([first.status,first.coc_number],['approved','COC-001']);
  // K-122: kalemde müşteri muayenesi şartı varsa denetim kabulü olmadan sevk yok.
  await db.query(`UPDATE sales.order_lines SET customer_inspection_required=true WHERE id=CAST(:id AS bigint)`,{replacements:{id:first.line.id}});
  fails(await command(`/sales/shipments/${first.id}/actions/ship`,{version:first.version,shipped_on:'2026-11-21',waybill_no:null,carrier:null}),'INSPECTION_REQUIRED',409);
  fails(await command(`/sales/shipments/${first.id}/actions/inspect`,{version:first.version,result:'rejected',inspected_on:'2026-11-20',inspector_name:null,note:null}),'REASON_REQUIRED',400);
  fails(await command(`/sales/shipments/${first.id}/actions/inspect`,{version:first.version+1,result:'accepted',inspected_on:'2026-11-20',inspector_name:null,note:null}),'VERSION_CONFLICT',409);
  first=ok(await command(`/sales/shipments/${first.id}/actions/inspect`,{version:first.version,result:'accepted',inspected_on:'2026-11-20',inspector_name:'Denetçi Örnek',note:null})).item;
  // K-105: müşteri PO'su gelmeden sevk edilmez (onay ve denetim yapılabilir). PO sonradan girilince sevk açılır.
  const poRow=(await rows(`SELECT o.id::text AS id,o.customer_po FROM sales.shipments s JOIN sales.order_lines l ON l.id=s.order_line_id JOIN sales.orders o ON o.id=l.order_id WHERE s.id=CAST(:id AS bigint)`,{id:first.id}))[0];
  await db.query(`UPDATE sales.orders SET customer_po=NULL WHERE id=CAST(:id AS bigint)`,{replacements:{id:poRow.id}});
  fails(await command(`/sales/shipments/${first.id}/actions/ship`,{version:first.version,shipped_on:'2026-11-21',waybill_no:'IRS-0001',carrier:null}),'CUSTOMER_PO_REQUIRED',409);
  const poOrder=(await get('/sales/orders/'+poRow.id)).data.item;
  ok(await command(`/sales/orders/${poRow.id}/actions/set-po`,{version:poOrder.version,customer_po:poRow.customer_po}));
  const shipKey=randomUUID(), shipBody={version:first.version,shipped_on:'2026-11-21',waybill_no:'IRS-0001',carrier:'Örnek Kargo'};
  first=ok(await command(`/sales/shipments/${first.id}/actions/ship`,shipBody,{key:shipKey})).item;
  assert.equal((await command(`/sales/shipments/${first.id}/actions/ship`,shipBody,{key:shipKey})).res.headers.get('idempotency-replayed'),'true');
  assert.deepEqual([first.status,first.shipped_on,first.waybill_no],['shipped','2026-11-21','IRS-0001']);
  // Kısmi sevkten sonra iş emri üretimde kalır; sevkiyat adımı başlamıştır ve sevk edilen adedi gösterir.
  const shippingStep=await operation(step(6));
  assert.deepEqual([(await planOf(wo.id)).status,shippingStep.status,shippingStep.good],['released','started','4']);
  // Kalan adet sevk edilince sevkiyat adımı biter, iş emri tamamlanır, kalem ve sipariş kapanır (K-066).
  const second=await shipment(wo.id,'6');
  assert.equal(second.coc_number,'COC-002');
  const certificate=(await get('/sales/shipments/'+second.id)).data.item;
  assert.deepEqual([certificate.certificate.coc_number,certificate.certificate.company.short_name!==undefined],['COC-002',true]);
  assert.ok(!JSON.stringify(certificate).includes('unit_price'));
  assert.equal((await get('/sales/shipments?status=shipped')).data.items.length,2);
  const closedOrder=(await get('/sales/orders/'+plan.order.id)).data.item;
  assert.deepEqual([closedOrder.status,closedOrder.lines[0].status],['completed','completed']);
  const shipAudit=await rows(`SELECT after FROM core.audit_logs WHERE action='sales.shipment.shipped' ORDER BY id`);
  assert.deepEqual(shipAudit.map(r=>[r.after.work_order_completed,r.after.order_completed]),[[false,false],[true,true]]);
  plan=await planOf(wo.id);
  assert.equal(plan.status,'completed');assert.ok(plan.completed_at);
  const list=(await get('/production/work-orders?status=completed')).data;
  assert.equal(list.items[0].work_orders[0].status,'completed');
  // Board yalnız üretimdekileri gösterir.
  assert.equal((await get('/production/shop-floor/work-orders',terminal)).data.items.length,0);
  // FRM-10: işlem sırası uygulama sütunları ve dolu kumpas formları.
  const doc=(await get(`/production/work-orders/${wo.id}/document`)).data.item;
  const milling=doc.operations[2];
  assert.deepEqual([milling.good,milling.nonconforming,milling.machines_used],['10','2',['CNC-101','CNC-102']]);
  assert.deepEqual(milling.performed_by,['Operatör Örnek']);assert.deepEqual(milling.checked_by.sort(),['Kalite Deneme','Mühendis Deneme'].sort());
  assert.equal(milling.nonconformances.length,2);assert.ok(doc.cover.completed_at);
  const form=doc.measurement_forms.find(f=>f.step_no===3);
  assert.deepEqual(form.first_piece_approvals.map(a=>[a.setup_no,a.machine,a.by]),[[2,'CNC-102','Kalite Deneme']]);
  assert.deepEqual(form.characteristics[0].values.map(v=>[v.label,v.value,v.result]),[['İP1','20.2000','fail'],['İP2','20.0100','pass'],['1/1','20.0000','pass'],['1/8','20.3000','fail']]);
  // Ofis ilerlemesi: bütün adımlar bitmiş.
  const progress=(await get(`/production/work-orders/${wo.id}/progress`)).data.item;
  assert.ok(progress.operations.every(op=>op.status==='completed'));
  // Audit: personel kimliği her atölye kaydında.
  const recorded=await rows(`SELECT after FROM core.audit_logs WHERE action='production.operation.recorded'`);
  assert.ok(recorded.every(r=>r.after.staff_id&&r.after.staff_name));
  assert.ok(!JSON.stringify(await rows(`SELECT before,after FROM core.audit_logs`)).includes(PIN.qc));
 });

 await t.test('First article steps count separately and gate series steps; first piece only on CNC-group steps; short close needs a reason',async()=>{
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-SF-2'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-SF-2',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'LOT-78',
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const wo2=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const template=(await get(`/production/work-orders/${wo2.id}/plan-template?source=method&method=in_house&first_article=true`)).data.item;
  const types=(await get('/settings/operation-types')).data.items, codeOf=new Map(types.map(x=>[x.id,x.code])), named=name=>types.find(x=>x.name===name).id;
  const extra=(type,group)=>({execution:'in_house',operation_type_id:type,process_type_id:null,machine_group_id:group,machine_id:null,description:null,document_no:'PRT-500',
   planned_quantity:'10',notes:null,sheet:null});
  // Sıra: hammadde siparişi, hammadde girdi kontrol, ilk ürün üretimi (2), ilk ürün kontrolü (2), frezeleme (CNC), taşlama (grupsuz), tornalama (CNC, ilk parça onayı planda kapalı),
  // tesviye, son kontrol, paketleme, sevkiyat.
  const operations=template.operations.flatMap(op=>{
   const code=codeOf.get(op.operation_type_id);
   if(code==='first_article_production') return [{...op,machine_group_id:fiveAxis.id,planned_quantity:'2'}];
   if(code==='first_article_inspection') return [{...op,planned_quantity:'2'},extra(named('Frezeleme'),fiveAxis.id),{...extra(named('Taşlama'),null),first_articles_join:true},{...extra(named('Tornalama'),fiveAxis.id),first_piece_waived:true}];
   return [op];
  });
  let p=await planOf(wo2.id);
  // İlk ürünlerin katılacağı adım: tek ve ilk ürün üretiminden sonraki seri adım olmalı.
  const body2=planBody(p,{first_article_required:true,operations});
  fails(await command(`/production/work-orders/${wo2.id}/actions/update-plan`,{...body2,operations:operations.map((op,i)=>i===1?{...op,first_articles_join:true}:op)}),'FIRST_ARTICLE_JOIN_INVALID',422);
  fails(await command(`/production/work-orders/${wo2.id}/actions/update-plan`,{...body2,operations:operations.map((op,i)=>i===4?{...op,first_articles_join:true}:op)}),'FIRST_ARTICLE_JOIN_INVALID',422);
  ok(await command(`/production/work-orders/${wo2.id}/actions/update-plan`,planBody(p,{first_article_required:true,operations})));
  p=await planOf(wo2.id);
  ok(await command(`/production/work-orders/${wo2.id}/actions/release`,{version:p.version,material_ready:true}));
  p=await planOf(wo2.id);
  const s=p.operations.map(op=>op.id);
  assert.equal(s.length,11);
  assert.deepEqual(p.operations.map(op=>op.first_piece_waived).slice(4,7),[false,false,true]);
  const [planAudit]=await rows(`SELECT after FROM core.audit_logs WHERE action='production.work-order.plan-updated' AND entity_id=:id ORDER BY id`,{id:wo2.id});
  assert.deepEqual(planAudit.after.first_piece_waived_steps,[7]);
  const approveFirstPiece=async item=>ok(await shop(`/setups/${item.last_setup.id}/actions/decide-first-piece`,as(inspector,{decision:'approved'})));
  const recordChecked=async(id,quantity)=>{const item=await after(await shop(`/operations/${id}/actions/record`,as(operator,{good_quantity:quantity})));
   ok(await shop(`/entries/${item.entries.at(-1).id}/actions/check`,as(inspector)));};
  ok(await shop(`/operations/${s[0]}/actions/start`,as(operator)));ok(await shop(`/operations/${s[0]}/actions/complete`,as(operator)));
  ok(await shop(`/operations/${s[1]}/actions/start`,as(inspector)));ok(await shop(`/operations/${s[1]}/actions/record`,as(inspector,{good_quantity:'10'})));
  ok(await shop(`/operations/${s[1]}/actions/complete`,as(inspector)));
  // İlk ürün üretimi: yan adım, sınırı planlanan 2 adet; CNC gruplu olduğu için ilk parça onayı ister.
  let item=await after(await shop(`/operations/${s[2]}/actions/start`,as(operator,{machine_id:cnc1.id})));
  assert.deepEqual([item.side_step,item.available,item.first_piece_required],[true,'2',true]);
  await approveFirstPiece(item);
  fails(await shop(`/operations/${s[2]}/actions/record`,as(operator,{good_quantity:'3'})),'QUANTITY_EXCEEDS_AVAILABLE',409);
  await recordChecked(s[2],'2');
  // İlk ürün adımları bitmeden seri adım başlamaz.
  fails(await shop(`/operations/${s[4]}/actions/start`,as(operator,{machine_id:cnc1.id})),'PREVIOUS_STEP_NOT_COMPLETED',409);
  ok(await shop(`/operations/${s[2]}/actions/complete`,as(operator)));
  ok(await shop(`/operations/${s[3]}/actions/start`,as(inspector)));
  item=await after(await shop(`/operations/${s[3]}/actions/record`,as(inspector,{good_quantity:'2'})));
  assert.deepEqual([item.side_step,item.available,item.remaining],[true,'2','0']);
  fails(await shop(`/operations/${s[4]}/actions/start`,as(operator,{machine_id:cnc1.id})),'PREVIOUS_STEP_NOT_COMPLETED',409);
  ok(await shop(`/operations/${s[3]}/actions/complete`,as(inspector)));
  // Seri frezeleme: ilk ürünler kafileye dahil → kafile 10 − 2 ilk ürün = 8.
  item=await after(await shop(`/operations/${s[4]}/actions/start`,as(operator,{machine_id:cnc1.id})));
  assert.deepEqual([item.side_step,item.available,item.first_piece_required],[false,'8',true]);
  await approveFirstPiece(item);
  await recordChecked(s[4],'5');
  // Kalan 3 adet: gerekçesiz bitirilemez; eksik kapatma gerekçesi kaydedilir ve audit'e yazılır.
  fails(await shop(`/operations/${s[4]}/actions/complete`,as(operator)),'SHORT_CLOSE_REASON_REQUIRED',422);
  item=await after(await shop(`/operations/${s[4]}/actions/complete`,as(operator,{short_close_reason:'Malzeme yetmedi'})));
  assert.deepEqual([item.status,item.short_close_reason,item.remaining],['completed','Malzeme yetmedi','3']);
  const [closed]=await rows(`SELECT after FROM core.audit_logs WHERE action='production.operation.completed' AND entity_id=:id`,{id:s[4]});
  assert.deepEqual([closed.after.short_closed,closed.after.remaining],[true,'3']);
  // Taşlama: talaşlı ama tezgâh grubu yok → ilk parça onayı istenmez, makine sorulmaz. Planda ilk ürünlerin katılacağı adım olarak
  // işaretli: önceki seri adımın 5 sağlamı + kabul edilen 2 ilk ürün = 7.
  item=await after(await shop(`/operations/${s[5]}/actions/start`,as(operator)));
  assert.deepEqual([item.first_piece_required,item.first_articles_join,item.available,item.last_setup],[false,true,'7',null]);
  await recordChecked(s[5],'7');
  ok(await shop(`/operations/${s[5]}/actions/complete`,as(operator)));
  // Tornalama: CNC gruplu ama ilk parça onayı planda kapatılmış → tezgâh seçilir, onay beklenmeden adet girilir.
  item=await after(await shop(`/operations/${s[6]}/actions/start`,as(operator,{machine_id:cnc1.id})));
  assert.deepEqual([item.first_piece_required,item.first_piece_waived,item.last_setup.first_piece_status,item.available],[false,true,'not_required','7']);
  await recordChecked(s[6],'7');
  ok(await shop(`/operations/${s[6]}/actions/complete`,as(operator)));
  // İlk ürünler taşlamada katıldı; tesviye 7 adetle çalışır (ikinci kez eklenmez). Kalan adımlar 7 adetle biter; iş emri eksik adetle tamamlanır.
  assert.equal((await operation(s[7])).available,'7');
  for(const index of [7,8,9]) {
   const quality=index===8;
   ok(await shop(`/operations/${s[index]}/actions/start`,as(quality?inspector:operator)));
   if(quality) ok(await shop(`/operations/${s[index]}/actions/record`,as(inspector,{good_quantity:'7'}))); else await recordChecked(s[index],'7');
   ok(await shop(`/operations/${s[index]}/actions/complete`,as(quality?inspector:operator)));
  }
  // Sevkiyat adımı (s[10]) sevk kaydıyla biter: 7 adet sevk edilince iş emri eksik adetle tamamlanır.
  const waiting=(await get('/sales/shipments/ready')).data.items;
  assert.deepEqual(waiting.map(x=>x.available_quantity),['7']);
  // K-107: ilk ürün işaretli iş emri onaylı FAI olmadan kalite onayı (COC) alamaz; FAI açılır, doldurulur, gönderilir ve onaylanınca sevk edilir.
  const pending=ok(await command('/sales/shipments',{work_order_id:waiting[0].id,quantity:'7',notes:null}),201).item;
  fails(await command(`/sales/shipments/${pending.id}/actions/approve`,{version:pending.version,note:null}),'FAI_NOT_APPROVED',409);
  const faiCreated=ok(await command('/quality/fai-reports',{work_order_id:waiting[0].id,fai_type:'full',reason:'new_part'}),201);
  let fai=(await get('/quality/fai-reports/'+faiCreated.id)).data.item;
  const form3=(fai.form3.length?fai.form3:[{balloon_no:'1',requirement:'Genel görünüş',kind:'attribute',source:'manual'}]).map(r=>({...r,actual:r.actual??'Uygun',result:'pass'}));
  ok(await command(`/quality/fai-reports/${fai.id}/actions/update`,{version:fai.version,fai_type:'full',reason:'new_part',reason_note:null,form1:fai.form1,form2:fai.form2,form3}));
  fai=(await get('/quality/fai-reports/'+fai.id)).data.item;
  ok(await command(`/quality/fai-reports/${fai.id}/actions/submit`,{version:fai.version}));
  ok(await command(`/quality/fai-reports/${fai.id}/actions/approve`,{version:fai.version+1}));
  ok(await command(`/sales/shipments/${pending.id}/actions/cancel`,{version:pending.version,reason:'FAI sonrası yeniden'}));
  await shipment(waiting[0].id,'7');
  const listed=(await get('/production/work-orders?status=completed&q=PO-SF-2')).data.items[0].work_orders[0];
  assert.deepEqual([listed.status,listed.quantity,listed.completed_quantity],['completed','10.0000','7.0000']);
 });

 await t.test('Plan without a shipping step: partial shipment keeps the order line open until every shippable piece is shipped',async()=>{
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-SF-3'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-SF-3',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'LOT-79',
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const wo3=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  // Plan yalnız Tesviye adımından oluşur; sevkiyat adımı yok (iş emri adımlar bitince tamamlanır).
  const template=(await get(`/production/work-orders/${wo3.id}/plan-template?source=method&method=in_house`)).data.item;
  const types=(await get('/settings/operation-types')).data.items, deburring=types.find(x=>x.name==='Tesviye').id;
  let p=await planOf(wo3.id);
  ok(await command(`/production/work-orders/${wo3.id}/actions/update-plan`,planBody(p,{operations:template.operations.filter(op=>op.operation_type_id===deburring)})));
  p=await planOf(wo3.id);
  ok(await command(`/production/work-orders/${wo3.id}/actions/release`,{version:p.version,material_ready:true}));
  const [only]=(await planOf(wo3.id)).operations.map(op=>op.id);
  ok(await shop(`/operations/${only}/actions/start`,as(operator)));
  const entered=await after(await shop(`/operations/${only}/actions/record`,as(operator,{good_quantity:'10'})));
  ok(await shop(`/entries/${entered.entries[0].id}/actions/check`,as(inspector)));
  ok(await shop(`/operations/${only}/actions/complete`,as(operator)));
  assert.equal((await planOf(wo3.id)).status,'completed');
  // 10 adetin 4'ü sevk edilir: iş emri zaten tamamlanmış olsa da kalem açık kalır, kalan 6 adet sevke hazır listesinde görünür.
  await shipment(wo3.id,'4');
  let line=(await get('/sales/orders/'+order.id)).data.item;
  assert.deepEqual([line.status,line.lines[0].status],['confirmed','open']);
  assert.equal((await get('/sales/shipments/ready')).data.items.find(x=>x.id===wo3.id).available_quantity,'6');
  // Kalan 6 adet sevk edilince kalem ve sipariş kapanır.
  await shipment(wo3.id,'6');
  line=(await get('/sales/orders/'+order.id)).data.item;
  assert.deepEqual([line.status,line.lines[0].status],['completed','completed']);
  assert.equal((await get('/sales/shipments/ready')).data.items.find(x=>x.id===wo3.id),undefined);
 });

 await t.test('PIN hardening (K-071): old short PIN must be changed, lock time doubles, one terminal session cannot try more than 10 PINs',async()=>{
  const operatorJob=(await get('/users/job-titles')).data.items.find(x=>x.name==='Operatör').id;
  const add=async(name,no)=>ok(await command('/users/staff',{full_name:name,employee_no:no,job_title_id:operatorJob,user_id:null}),201).item;
  const legacy=await add('Eski PIN Deneme','P-90'), target=await add('Kilit Deneme','P-91');
  // K-044 döneminden kalan 4 haneli PIN doğruysa işlem yapılmaz; kişi 6 haneli yeni PIN belirler.
  await rows(`UPDATE system.staff SET pin_hash=:hash,pin_temporary=false WHERE id=CAST(:id AS bigint) RETURNING id`,{hash:await hashSecret('4826'),id:legacy.id});
  fails(await shop(`/operations/${step(0)}/actions/start`,{staff_id:legacy.id,pin:'4826'}),'PIN_CHANGE_REQUIRED',403);
  fails(await shop('/pin',{staff_id:legacy.id,pin:'4826',new_pin:'4827'}),'INVALID_NEW_PIN',400);
  ok(await shop('/pin',{staff_id:legacy.id,pin:'4826',new_pin:'640218'}));
  ok(await command(`/users/staff/${target.id}/actions/set-pin`,{pin:'739142'}));
  ok(await shop('/pin',{staff_id:target.id,pin:'739142',new_pin:'271846'}));
  // Ayrı bir tablet oturumu: 5 yanlış denemede 15 dk kilit; kilit bitince 5 yanlış daha → 30 dk (ardışık kilit sayısı 2).
  const tablet=await login('shop_terminal@example.test','Kisisel-parola-2026!');
  const lockState=async()=>(await rows(`SELECT round(extract(epoch FROM pin_locked_until-now())/60)::int AS minutes,pin_lockouts FROM system.staff WHERE id=CAST(:id AS bigint)`,{id:target.id}))[0];
  const wrong=()=>shop('/pin',{staff_id:target.id,pin:'000000',new_pin:'582093'},{as:tablet});
  for(let i=0;i<4;i++) fails(await wrong(),'PIN_INVALID',422);
  fails(await wrong(),'PIN_LOCKED',423);
  assert.deepEqual(await lockState(),{minutes:15,pin_lockouts:1});
  await rows(`UPDATE system.staff SET pin_locked_until=now()-interval '1 second' WHERE id=CAST(:id AS bigint) RETURNING id`,{id:target.id});
  for(let i=0;i<4;i++) fails(await wrong(),'PIN_INVALID',422);
  fails(await wrong(),'PIN_LOCKED',423);
  assert.deepEqual(await lockState(),{minutes:30,pin_lockouts:2});
  const locks=await rows(`SELECT after FROM core.audit_logs WHERE action='users.staff.access-locked' AND entity_id=:id ORDER BY id`,{id:target.id});
  assert.deepEqual(locks.map(r=>[r.after.minutes,r.after.lockout]),[[15,1],[30,2]]);
  // Bu oturumdan 10 yanlış deneme yapıldı: başka personel için de olsa yeni deneme 429; diğer tablet oturumu etkilenmez.
  fails(await shop('/pin',{staff_id:legacy.id,pin:'640218',new_pin:'582093'},{as:tablet}),'TOO_MANY_ATTEMPTS',429);
  ok(await shop('/pin',{staff_id:legacy.id,pin:'640218',new_pin:'582093'}));
  // Yönetici kilidi açınca ardışık kilit sayısı da sıfırlanır.
  ok(await command(`/users/staff/${target.id}/actions/unlock-pin`,{}));
  assert.equal((await lockState()).pin_lockouts,0);
 });
 // Müşteri iadesi (K-115): sevk edilmiş sevkiyattan kayıt → giriş kalite teslim alır (UYG 'customer_return', satır yeniden açılır) → UYG kararı →
 // kurtarılan adet yeniden sevk edilir → iade kapanır; hurda kararında satır yeniden tamamlanır.
 await t.test('Customer returns: register, receive with nonconformance, rework recovers pieces for reshipment, scrap closes the line again',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['sales.returns.read','sales.returns.create','sales.returns.receive']) assert.ok(me.permissions.includes(code),code);
  // Sipariş: yalnız Tesviye adımı (sevkiyat adımı yok), 10 adet üretilir ve hepsi sevk edilir.
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-SF-RET'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-SF-RET',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'LOT-RET',
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const woR=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const template=(await get(`/production/work-orders/${woR.id}/plan-template?source=method&method=in_house`)).data.item;
  const deburring=(await get('/settings/operation-types')).data.items.find(x=>x.name==='Tesviye').id;
  let p=await planOf(woR.id);
  ok(await command(`/production/work-orders/${woR.id}/actions/update-plan`,planBody(p,{operations:template.operations.filter(op=>op.operation_type_id===deburring)})));
  p=await planOf(woR.id);
  ok(await command(`/production/work-orders/${woR.id}/actions/release`,{version:p.version,material_ready:true}));
  const [only]=(await planOf(woR.id)).operations.map(op=>op.id);
  ok(await shop(`/operations/${only}/actions/start`,as(operator)));
  const entered=await after(await shop(`/operations/${only}/actions/record`,as(operator,{good_quantity:'10'})));
  ok(await shop(`/entries/${entered.entries[0].id}/actions/check`,as(inspector)));
  ok(await shop(`/operations/${only}/actions/complete`,as(operator)));
  const orderState=async()=>{const o=(await get('/sales/orders/'+order.id)).data.item;return [o.status,o.lines[0].status];};
  const draft=ok(await command('/sales/shipments',{work_order_id:woR.id,quantity:'4',notes:null}),201).item;
  const retOf=async id=>(await get('/sales/returns/'+id)).data.item;
  const readyQty=async()=>(await get('/sales/shipments/ready')).data.items.find(x=>x.id===woR.id)?.available_quantity??null;
  // Yetki: okuma izni kayıt açamaz; izinsiz okuyamaz.
  const reader=await userWith('returns_reader',['sales.returns.read']);
  assert.deepEqual(ok(await get('/sales/returns',reader)).items,[]);
  fails(await command('/sales/returns',{shipment_id:draft.id,quantity:'1',reason:'x'},{as:reader}),'FORBIDDEN',403);
  fails(await get('/sales/returns',desk),'FORBIDDEN',403);
  // Kayıt kuralları: sevk edilmiş sevkiyat, adet sınırı, gerekçe.
  const body={shipment_id:draft.id,quantity:'3',reason:'Yüzeyde çizik',customer_reference:'RMA-77'};
  fails(await command('/sales/returns',{...body,shipment_id:draft.id}),'SHIPMENT_NOT_SHIPPED',409);
  ok(await command(`/sales/shipments/${draft.id}/actions/cancel`,{version:draft.version,reason:'Tek parti sevk'}));
  const sent=await shipment(woR.id,'10');
  assert.deepEqual(await orderState(),['completed','completed']);
  body.shipment_id=sent.id;
  assert.deepEqual(ok(await get('/sales/returns/shipments?q='+sent.number)).items.map(x=>[x.number,x.returnable,x.work_order_number]),[[sent.number,'10',woR.number]]);
  fails(await get('/sales/returns/shipments',reader),'FORBIDDEN',403);
  fails(await command('/sales/returns',{...body,shipment_id:'999999'}),'INVALID_SHIPMENT',422);
  fails(await command('/sales/returns',{...body,quantity:'11'}),'RETURN_QUANTITY_EXCEEDS',409);
  fails(await command('/sales/returns',{...body,reason:' '}),'REASON_REQUIRED',400);
  fails(await command('/sales/returns',{...body,extra:1}),'UNKNOWN_FIELD',400);
  const key=randomUUID(), created=ok(await command('/sales/returns',body,{key}),201);
  assert.deepEqual(ok(await command('/sales/returns',body,{key}),201),created);
  assert.match(created.number,/^IAD-\d{4}-0001$/);
  let r1=await retOf(created.id);
  assert.deepEqual([r1.status,r1.quantity,r1.shipment.number,r1.work_order.number,r1.customer_reference,r1.nonconformance],['registered','3',sent.number,woR.number,'RMA-77',null]);
  // Kalan 7 adet için ikinci kayıt; aşım reddedilir; iptal adedi serbest bırakır.
  let r2=await retOf(ok(await command('/sales/returns',{...body,quantity:'7',customer_reference:null}),201).id);
  fails(await command('/sales/returns',{...body,quantity:'1'}),'RETURN_QUANTITY_EXCEEDS',409);
  fails(await command(`/sales/returns/${r2.id}/actions/cancel`,{version:r2.version,reason:' '}),'REASON_REQUIRED',400);
  ok(await command(`/sales/returns/${r2.id}/actions/cancel`,{version:r2.version,reason:'Müşteri vazgeçti'}));
  r2=await retOf(r2.id);
  assert.deepEqual([r2.status,r2.cancel_reason],['cancelled','Müşteri vazgeçti']);
  // Teslim alma: giriş kalite personeli gerekir (hesaba bağlı kalite personeli).
  const receive=(r,changes={})=>command(`/sales/returns/${r.id}/actions/receive`,{version:r.version,received_on:'2026-11-25',note:'Ambalaj hasarsız',...changes});
  fails(await receive(r1),'QUALITY_STAFF_ACCOUNT_REQUIRED',422);
  ok(await command('/users/staff',{full_name:'Giriş Kalite',employee_no:'K-09',job_title_id:(await get('/users/job-titles')).data.items.find(x=>x.name==='Kalite kontrol teknisyeni').id,user_id:me.id}),201);
  fails(await receive(r1,{received_on:'2026-11-01'}),'INVALID_DATE',422);
  fails(await receive(r1,{version:r1.version+1}),'VERSION_CONFLICT',409);
  ok(await receive(r1));
  r1=await retOf(r1.id);
  assert.deepEqual([r1.status,r1.received_on,r1.received_by,r1.nonconformance.status],['received','2026-11-25','Giriş Kalite','open']);
  // Sipariş satırı ve sipariş yeniden açılır; karar verilene kadar sevk edilecek adet yok.
  assert.deepEqual(await orderState(),['confirmed','open']);
  assert.equal(await readyQty(),null);
  const report=(await get('/quality/nonconformances/'+r1.nonconformance.id)).data.item;
  assert.deepEqual([report.source,report.quantity,report.operation.id,report.work_order.number],['customer_return','3.0000',only,woR.number]);
  assert.ok(report.description.startsWith(`Müşteri iadesi ${r1.number}`));
  fails(await receive(r1),'RETURN_STATUS_INVALID',409);
  fails(await command(`/sales/returns/${r1.id}/actions/cancel`,{version:r1.version,reason:'x'}),'RETURN_STATUS_INVALID',409);
  // UYG kapanmadan iade kapanmaz.
  fails(await command(`/sales/returns/${r1.id}/actions/close`,{version:r1.version}),'NONCONFORMANCE_NOT_CLOSED',409);
  // Kalite kararı: yeniden işlem, 2 adet kabul → 2 adet yeniden sevk edilebilir.
  ok(await shop(`/nonconformances/${report.id}/actions/disposition`,as(inspector,{disposition:'rework',note:'Polisaj'})));
  ok(await shop(`/nonconformances/${report.id}/actions/close-rework`,as(inspector,{accepted_quantity:'2',note:'Uygun'})));
  assert.equal(await readyQty(),'2');
  // Kapatma: sevk edilecek adet kaldığı için satır açık kalır.
  r1=await retOf(r1.id);
  ok(await command(`/sales/returns/${r1.id}/actions/close`,{version:r1.version}));
  r1=await retOf(r1.id);
  assert.deepEqual([r1.status,r1.nonconformance.disposition,r1.nonconformance.recovered_quantity,r1.closed_by!==null],['closed','rework','2',true]);
  assert.deepEqual(await orderState(),['confirmed','open']);
  // Kurtarılan 2 adet yeniden sevk edilince satır ve sipariş tamamlanır.
  fails(await command('/sales/shipments',{work_order_id:woR.id,quantity:'3',notes:null}),'SHIPMENT_QUANTITY_EXCEEDS',409);
  await shipment(woR.id,'2');
  assert.deepEqual(await orderState(),['completed','completed']);
  // İkinci iade: hurda kararı → kapatınca satır yeniden tamamlanır.
  let r3=await retOf(ok(await command('/sales/returns',{...body,quantity:'1',customer_reference:null}),201).id);
  ok(await receive(r3));
  assert.deepEqual(await orderState(),['confirmed','open']);
  r3=await retOf(r3.id);
  ok(await shop(`/nonconformances/${r3.nonconformance.id}/actions/disposition`,as(inspector,{disposition:'scrap',note:'Kurtarılamaz'})));
  ok(await command(`/sales/returns/${r3.id}/actions/close`,{version:r3.version}));
  assert.deepEqual(await orderState(),['completed','completed']);
  // Liste süzgeçleri ve audit.
  assert.deepEqual(ok(await get('/sales/returns?status=closed',reader)).items.map(x=>x.number).sort(),[r1.number,r3.number].sort());
  assert.equal(ok(await get('/sales/returns?status=cancelled')).items.length,1);
  // Varsayılan süzgeç açık iadeler: RMA-77 (r1) kapandı.
  assert.equal(ok(await get('/sales/returns?q=RMA-77')).items.length,0);
  assert.deepEqual(ok(await get('/sales/returns?status=all&q=RMA-77')).items.map(x=>x.number),[r1.number]);
  fails(await get('/sales/returns?status=x'),'INVALID_FILTER',400);
  const audit=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='sales.returns' ORDER BY id`)).map(a=>a.action);
  for(const action of ['sales.return.registered','sales.return.cancelled','sales.return.received','sales.return.closed']) assert.ok(audit.includes(action),action);
 });

 await t.test('Skills and reason lists (K-117): skill expiry states, tablet staff list carries skills, scrap reason on disposition, downtime reason on breakdown',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['users.skills.read','users.skills.manage','settings.definitions.read','settings.definitions.update']) assert.ok(me.permissions.includes(code),code);
  // Neden listeleri: kod büyük harfe çevrilir, tekrar eden kod reddedilir, pasif neden seçilemez.
  const scrap=ok(await command('/settings/definitions/scrap-reasons',{code:'olc',name:'Ölçü dışı'}),201).item;
  assert.equal(scrap.code,'OLC');
  fails(await command('/settings/definitions/scrap-reasons',{code:'OLC',name:'Tekrar'}),'DUPLICATE_CODE',409);
  const old=ok(await command('/settings/definitions/scrap-reasons',{code:'ESKI',name:'Eski neden'}),201).item;
  ok(await command(`/settings/definitions/scrap-reasons/${old.id}/actions/update`,{version:old.version,code:'ESKI',name:'Eski neden',active:false}));
  const downtime=ok(await command('/settings/definitions/downtime-reasons',{code:'ELK',name:'Elektrik arızası'}),201).item;
  assert.deepEqual(ok(await get('/settings/definitions/downtime-reasons')).items.map(x=>x.code),['ELK']);
  const viewer=await userWith('reasons_viewer',['settings.definitions.read']);
  ok(await get('/settings/definitions/scrap-reasons',viewer));
  fails(await command('/settings/definitions/scrap-reasons',{code:'X',name:'X'},{as:viewer}),'FORBIDDEN',403);
  // Yetkinlik: personel × tezgâh grubu; tek etkin kayıt; süre durumu; geri alma gerekçeli.
  fails(await get('/users/skills',viewer),'FORBIDDEN',403);
  const [{today,soon,past}]=await rows(`SELECT to_char(d,'YYYY-MM-DD') AS today,to_char(d+10,'YYYY-MM-DD') AS soon,to_char(d-1,'YYYY-MM-DD') AS past
   FROM (SELECT (now() AT TIME ZONE 'Europe/Istanbul')::date AS d) x`);
  assert.ok(today);
  fails(await command('/users/skills',{staff_id:operator.id,machine_group_id:fiveAxis.id,level:'master'}),'INVALID_LEVEL',400);
  fails(await command('/users/skills',{staff_id:operator.id,machine_group_id:fiveAxis.id,level:'qualified',valid_until:'2026-02-30'}),'INVALID_DATE',400);
  fails(await command('/users/skills',{staff_id:'999999',machine_group_id:fiveAxis.id,level:'qualified'}),'INVALID_STAFF',422);
  const key=randomUUID();
  const skill=ok(await command('/users/skills',{staff_id:operator.id,machine_group_id:fiveAxis.id,level:'training',valid_until:soon,notes:'5 eksen eğitimi'},{key}),201);
  assert.deepEqual(ok(await command('/users/skills',{staff_id:operator.id,machine_group_id:fiveAxis.id,level:'training',valid_until:soon,notes:'5 eksen eğitimi'},{key}),201),skill);
  fails(await command('/users/skills',{staff_id:operator.id,machine_group_id:fiveAxis.id,level:'qualified'}),'DUPLICATE_SKILL',409);
  let item=ok(await get('/users/skills/'+skill.id)).item;
  assert.deepEqual([item.level,item.valid_until,item.state,item.staff.id,item.machine_group.id],['training',soon,'expiring',operator.id,fiveAxis.id]);
  assert.deepEqual(ok(await get('/users/skills?state=expiring')).items.map(x=>x.id),[skill.id]);
  // Tablet personel listesi yetkinliği ve neden listesini taşır (uyarı ekranda; işlem durmaz).
  let staffList=ok(await get('/production/shop-floor/staff',terminal));
  assert.deepEqual(staffList.items.find(x=>x.id===operator.id).skills,[{machine_group_id:fiveAxis.id,level:'training',valid_until:soon,state:'expiring'}]);
  assert.deepEqual(staffList.scrap_reasons.map(r=>r.code),['OLC']);
  fails(await command(`/users/skills/${skill.id}/actions/update`,{version:item.version+1,level:'qualified',valid_until:past,notes:null}),'VERSION_CONFLICT',409);
  ok(await command(`/users/skills/${skill.id}/actions/update`,{version:item.version,level:'qualified',valid_until:past,notes:null}));
  item=ok(await get('/users/skills/'+skill.id)).item;
  assert.deepEqual([item.level,item.state],['qualified','expired']);
  fails(await command(`/users/skills/${skill.id}/actions/revoke`,{version:item.version,reason:' '}),'REASON_REQUIRED',400);
  ok(await command(`/users/skills/${skill.id}/actions/revoke`,{version:item.version,reason:'Bölüm değişti'}));
  fails(await command(`/users/skills/${skill.id}/actions/update`,{version:item.version+1,level:'qualified',valid_until:null,notes:null}),'SKILL_REVOKED',409);
  assert.deepEqual(ok(await get('/users/skills')).items,[]);
  assert.equal(ok(await get('/users/skills?state=revoked')).items[0].revoke_reason,'Bölüm değişti');
  // Geri alınan kaydın yerine yeni etkin kayıt açılabilir (süresiz).
  ok(await command('/users/skills',{staff_id:operator.id,machine_group_id:fiveAxis.id,level:'trainer'}),201);
  staffList=ok(await get('/production/shop-floor/staff',terminal));
  assert.deepEqual(staffList.items.find(x=>x.id===operator.id).skills.map(k=>[k.level,k.valid_until,k.state]),[['trainer',null,'valid']]);
  // UYG kararında neden: Tesviye adımında 1 hatalı parça → UYG → hurda + neden.
  const converted=ok(await command(`/sales/quotes/${quote.id}/actions/convert-to-order`,{customer_po:'PO-SF-K117'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-SF-K117',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'5',due_date:null,lot_no:'LOT-K117',
    material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const woK=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const template=(await get(`/production/work-orders/${woK.id}/plan-template?source=method&method=in_house`)).data.item;
  const deburring=(await get('/settings/operation-types')).data.items.find(x=>x.name==='Tesviye').id;
  let p=await planOf(woK.id);
  ok(await command(`/production/work-orders/${woK.id}/actions/update-plan`,planBody(p,{operations:template.operations.filter(op=>op.operation_type_id===deburring)})));
  p=await planOf(woK.id);
  ok(await command(`/production/work-orders/${woK.id}/actions/release`,{version:p.version,material_ready:true}));
  const [only]=(await planOf(woK.id)).operations.map(op=>op.id);
  ok(await shop(`/operations/${only}/actions/start`,as(operator)));
  const entered=await after(await shop(`/operations/${only}/actions/record`,as(operator,{good_quantity:'4',nonconforming_quantity:'1',nonconformance_description:'Çapak kaldı'})));
  assert.equal(entered.entries[0].nonconformance_numbers.length,1);
  const [nc]=await rows(`SELECT id::text AS id FROM quality.nonconformances WHERE work_order_id=CAST(:id AS bigint)`,{id:woK.id});
  fails(await shop(`/nonconformances/${nc.id}/actions/disposition`,as(inspector,{disposition:'scrap',reason_id:old.id})),'INVALID_REASON_CODE',422);
  fails(await shop(`/nonconformances/${nc.id}/actions/disposition`,as(inspector,{disposition:'scrap',reason_id:'x'})),'INVALID_REASON_CODE',400);
  ok(await shop(`/nonconformances/${nc.id}/actions/disposition`,as(inspector,{disposition:'scrap',reason_id:scrap.id,note:'Hurda'})));
  const report=ok(await get('/quality/nonconformances/'+nc.id)).item;
  assert.deepEqual([report.disposition,report.reason],['scrap',{id:scrap.id,code:'OLC',name:'Ölçü dışı'}]);
  // Kullanılan neden silinemez (pasife alınır).
  fails(await command(`/settings/definitions/scrap-reasons/${scrap.id}/actions/delete`,{version:scrap.version}),'DEFINITION_IN_USE',409);
  // Arıza bildiriminde duruş nedeni: yalnız arızada, etkin liste kaydı.
  fails(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc2.id,description:'Pano attı',downtime_reason_id:'999999'}),'INVALID_REASON_CODE',422);
  const breakdown=ok(await command('/machines/maintenance-orders',{kind:'breakdown',machine_id:cnc2.id,description:'Pano attı',downtime_reason_id:downtime.id}),201);
  const order2=ok(await get('/machines/maintenance-orders/'+breakdown.id)).item;
  assert.deepEqual(order2.downtime_reason,{id:downtime.id,label:'ELK · Elektrik arızası'});
  ok(await command(`/machines/maintenance-orders/${breakdown.id}/actions/cancel`,{version:order2.version,reason:'Test kaydı'}));
  // Audit.
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE action LIKE 'users.skill.%' OR action LIKE 'settings.scrap-reason.%' OR action LIKE 'settings.downtime-reason.%' ORDER BY id`)).map(r=>r.action);
  for(const action of ['users.skill.created','users.skill.updated','users.skill.revoked','settings.scrap-reason.created','settings.scrap-reason.updated','settings.downtime-reason.created'])
   assert.ok(actions.includes(action),action);
  const [decided]=await rows(`SELECT after FROM core.audit_logs WHERE action='quality.nonconformance.dispositioned' AND entity_id=:id`,{id:nc.id});
  assert.equal(decided.after.reason_id,scrap.id);
 });
 await t.test('Part revisions, standard routing and BOM (K-116): draft → release obsoletes the old one, order gate, routing template, material requirements',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['production.part-revisions.manage','production.routings.manage','production.boms.manage']) assert.ok(me.permissions.includes(code),code);
  const [part]=await rows(`SELECT id::text AS id FROM production.parts WHERE part_no='PRT-500'`);
  const revs=async(query='')=>ok(await get('/production/part-revisions?part_id='+part.id+query)).items;
  const revA=(await revs()).find(r=>r.revision==='A');
  assert.equal(revA.status,'released');assert.equal(revA.routing_id,null);assert.equal(revA.bom_id,null);
  // Yetki: okuma izni revizyon açamaz.
  const viewer=await userWith('engineering_viewer',['production.parts.read']);
  ok(await get('/production/part-revisions?part_id='+part.id,viewer));
  fails(await command('/production/part-revisions',{part_id:part.id,revision:'B'},{as:viewer}),'FORBIDDEN',403);
  fails(await command('/production/boms',{part_revision_id:revA.id,lines:[]},{as:viewer}),'FORBIDDEN',403);
  // Taslak açma: aynı revizyon, olmayan parça, bilinmeyen alan; tekrar istek aynı kaydı döner.
  fails(await command('/production/part-revisions',{part_id:part.id,revision:'A'}),'DUPLICATE_REVISION',409);
  fails(await command('/production/part-revisions',{part_id:'999999',revision:'B'}),'INVALID_PART',422);
  fails(await command('/production/part-revisions',{part_id:part.id,revision:'B',status:'released'}),'UNKNOWN_FIELD',400);
  const key=randomUUID();
  const created=ok(await command('/production/part-revisions',{part_id:part.id,revision:'B',notes:'Delik toleransı değişti'},{key}),201);
  assert.deepEqual(ok(await command('/production/part-revisions',{part_id:part.id,revision:'B',notes:'Delik toleransı değişti'},{key}),201),created);
  assert.equal(created.status,'draft');
  let revB=ok(await get('/production/part-revisions/'+created.id)).item;
  assert.deepEqual([revB.revision,revB.status,revB.notes,revB.lines],['B','draft','Delik toleransı değişti',0]);
  fails(await command(`/production/part-revisions/${revB.id}/actions/update`,{version:revB.version+1,revision:'B',notes:null}),'VERSION_CONFLICT',409);
  fails(await command(`/production/part-revisions/${revB.id}/actions/update`,{version:revB.version,revision:'A',notes:null}),'DUPLICATE_REVISION',409);
  ok(await command(`/production/part-revisions/${revB.id}/actions/update`,{version:revB.version,revision:'B',notes:'Ø12 H7'}));
  revB=ok(await get('/production/part-revisions/'+created.id)).item;
  assert.equal(revB.notes,'Ø12 H7');
  // Taslak revizyonla sipariş onaylanmaz.
  const customerId=(await rows(`SELECT customer_id::text AS id FROM production.parts WHERE id=CAST(:id AS bigint)`,{id:part.id}))[0].id;
  const quoteB=ok(await command('/sales/quotes',{customer_id:customerId}),201).item, detail=(await get('/sales/quotes/'+quoteB.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${quoteB.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-500',description:'Burç',drawing_revision:'B',quantity:'10',unit_price:'25'}]}));
  const sentQ=ok(await command(`/sales/quotes/${quoteB.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${quoteB.id}/actions/accept`,{version:sentQ.item.version}));
  const draftOrder=async(quoteId,po)=>{
   const converted=ok(await command(`/sales/quotes/${quoteId}/actions/convert-to-order`,{customer_po:po}),201);
   let o=(await get('/sales/orders/'+converted.item.id)).data.item;
   ok(await command(`/sales/orders/${o.id}/actions/update`,{version:o.version,customer_po:po,order_date:o.order_date,due_date:'2031-06-01',delivery_place:null,
    freight_by:null,payment_terms:null,notes:null,lines:[{id:o.lines[0].id,quote_line_id:o.lines[0].quote_line_id,quantity:'10',due_date:null,lot_no:'LOT-'+po,
     material_grade:'AL 7075',material_size:'Ø30x50',processes:[]}]}));
   return (await get('/sales/orders/'+o.id)).data.item;
  };
  const confirm=async o=>command(`/sales/orders/${o.id}/actions/confirm`,{version:o.version});
  const b1=await draftOrder(quoteB.id,'PO-ENG-B1');
  fails(await confirm(b1),'PART_REVISION_NOT_RELEASED',422);
  // Yayın: A geçersiz olur (gerekçe ve audit), B yayında; artık B onaylanır, A reddedilir.
  fails(await command(`/production/part-revisions/${revB.id}/actions/release`,{version:revB.version+1}),'VERSION_CONFLICT',409);
  ok(await command(`/production/part-revisions/${revB.id}/actions/release`,{version:revB.version}));
  fails(await command(`/production/part-revisions/${revB.id}/actions/release`,{version:revB.version+1}),'REVISION_NOT_DRAFT',409);
  const after=await revs();
  assert.deepEqual(after.map(r=>[r.revision,r.status]).sort(),[['A','obsolete'],['B','released']]);
  assert.equal(after.find(r=>r.revision==='A').obsolete_reason,'B revizyonu yayınlandı.');
  assert.deepEqual((await revs('&status=obsolete')).map(r=>r.revision),['A']);
  fails(await get('/production/part-revisions?status=old'),'INVALID_FILTER',400);
  assert.deepEqual(ok(await get('/production/parts/'+part.id)).item.revisions.map(r=>[r.revision,r.status]),[['A','obsolete'],['B','released']]);
  ok(await confirm(await (async()=>(await get('/sales/orders/'+b1.id)).data.item)()));
  const a1=await draftOrder(quote.id,'PO-ENG-A1');
  fails(await confirm(a1),'PART_REVISION_OBSOLETE',422);
  const b2=await draftOrder(quoteB.id,'PO-ENG-B2');ok(await confirm(b2));
  const woB1=(await get('/sales/orders/'+b1.id)).data.item.lines[0].work_order, woB2=(await get('/sales/orders/'+b2.id)).data.item.lines[0].work_order;
  // Standart rota: kaynak iş emrinin kayıtlı işlem sırası (boş olamaz, revizyonu aynı olmalı).
  fails(await command('/production/routings',{part_revision_id:revB.id,work_order_id:woB1.id}),'ROUTING_SOURCE_EMPTY',422);
  fails(await command('/production/routings',{part_revision_id:revB.id,work_order_id:wo.id}),'ROUTING_SOURCE_MISMATCH',422);
  fails(await command('/production/routings',{part_revision_id:revA.id,work_order_id:wo.id}),'PART_REVISION_OBSOLETE',422);
  const template=(await get(`/production/work-orders/${woB1.id}/plan-template?source=method&method=in_house`)).data.item;
  let p=await planOf(woB1.id);
  ok(await command(`/production/work-orders/${woB1.id}/actions/update-plan`,planBody(p,{operations:template.operations})));
  p=await planOf(woB1.id);
  assert.equal(p.routing,null);assert.deepEqual(p.part_revision,{id:revB.id,status:'released',bom_id:null});
  const routing=ok(await command('/production/routings',{part_revision_id:revB.id,work_order_id:woB1.id,notes:'İlk onaylı rota'}),201);
  fails(await command('/production/routings',{part_revision_id:revB.id,work_order_id:woB1.id}),'ROUTING_EXISTS',409);
  let saved=ok(await get('/production/routings/'+routing.id)).item;
  assert.equal(saved.operations.length,p.operations.length);assert.equal(saved.source_work_order.number,woB1.number);
  assert.deepEqual(saved.operations.map(op=>op.operation_type_id),p.operations.map(op=>op.operation_type_id));
  assert.ok(saved.operations.every(op=>!('status' in op)&&!('id' in op)));
  assert.deepEqual(ok(await get('/production/routings?part_id='+part.id)).items.map(r=>[r.id,r.step_count]),[[routing.id,p.operations.length]]);
  // Şablon kaynağı: diğer iş emrine rota önerilir; planda rota bilgisi görünür.
  const fromRouting=ok(await get(`/production/work-orders/${woB2.id}/plan-template?source=routing`)).item;
  assert.equal(fromRouting.source,'routing');assert.equal(fromRouting.routing_id,routing.id);
  assert.deepEqual(fromRouting.operations.map(op=>op.operation_type_id),p.operations.map(op=>op.operation_type_id));
  assert.ok(fromRouting.operations.every(op=>op.first_piece_waived===false));
  assert.equal((await planOf(woB2.id)).routing.id,routing.id);
  fails(await get(`/production/work-orders/${woB2.id}/plan-template?source=routing&source_id=1`),'INVALID_FILTER',400);
  assert.deepEqual(ok(await get(`/production/work-orders/${wo.id}/plan-template?source=routing`)).item.operations,[]);
  // Rota güncelleme: diğer iş emrinin kaydedilmiş planı yeni kaynak olur.
  const p2=await planOf(woB2.id);
  ok(await command(`/production/work-orders/${woB2.id}/actions/update-plan`,planBody(p2,{operations:fromRouting.operations})));
  fails(await command(`/production/routings/${routing.id}/actions/update`,{version:routing.version+1,work_order_id:woB2.id,notes:null}),'VERSION_CONFLICT',409);
  ok(await command(`/production/routings/${routing.id}/actions/update`,{version:routing.version,work_order_id:woB2.id,notes:null}));
  saved=ok(await get('/production/routings/'+routing.id)).item;
  assert.deepEqual([saved.operations.length,saved.source_work_order.number,saved.version],[p.operations.length,woB2.number,routing.version+1]);
  // Reçete: hammadde satırları; takım ve tekrar eden malzeme reddedilir.
  const [bar]=await rows(`INSERT INTO stock.items(code,name,kind) VALUES('HM-ENG-1','AL 7075 Ø30 çubuk','raw_material') RETURNING id::text AS id`);
  const [pin]=await rows(`INSERT INTO stock.items(code,name,kind) VALUES('HM-ENG-2','Pim Ø4','raw_material') RETURNING id::text AS id`);
  const [drill]=await rows(`INSERT INTO stock.items(code,name,kind) VALUES('KT-ENG-1','Matkap Ø12','cutting_tool') RETURNING id::text AS id`);
  const lines=[{item_id:bar.id,quantity_per_part:'0.12',notes:'Kesme payı dahil'}];
  fails(await command('/production/boms',{part_revision_id:revB.id,lines:[{item_id:drill.id,quantity_per_part:'1'}]}),'INVALID_BOM_ITEM',422);
  fails(await command('/production/boms',{part_revision_id:revB.id,lines:[...lines,{item_id:bar.id,quantity_per_part:'1'}]}),'DUPLICATE_BOM_ITEM',400);
  fails(await command('/production/boms',{part_revision_id:revB.id,lines:[{item_id:bar.id,quantity_per_part:'0'}]}),'INVALID_QUANTITY',400);
  fails(await command('/production/boms',{part_revision_id:revB.id,lines:[]}),'INVALID_BOM_LINES',400);
  fails(await command('/production/boms',{part_revision_id:revA.id,lines}),'PART_REVISION_OBSOLETE',422);
  const bomKey=randomUUID();
  const bom=ok(await command('/production/boms',{part_revision_id:revB.id,notes:null,lines},{key:bomKey}),201);
  assert.deepEqual(ok(await command('/production/boms',{part_revision_id:revB.id,notes:null,lines},{key:bomKey}),201),bom);
  fails(await command('/production/boms',{part_revision_id:revB.id,lines}),'BOM_EXISTS',409);
  let reqs=ok(await get(`/production/work-orders/${woB1.id}/material-requirements`)).item;
  assert.equal(reqs.bom_id,bom.id);
  assert.deepEqual(reqs.lines.map(l=>[l.item.code,l.quantity_per_part,l.required,l.requested,l.to_request]),[['HM-ENG-1','0.12','1.2','0','1.2']]);
  // Açılmış malzeme isteği düşülür.
  await db.query(`INSERT INTO stock.requests(work_order_id,item_id,quantity,needed_by) VALUES(CAST(:w AS bigint),CAST(:i AS bigint),0.5,'2031-01-01')`,{replacements:{w:woB1.id,i:bar.id}});
  reqs=ok(await get(`/production/work-orders/${woB1.id}/material-requirements`)).item;
  assert.deepEqual(reqs.lines.map(l=>[l.requested,l.to_request]),[['0.5','0.7']]);
  assert.deepEqual(ok(await get(`/production/work-orders/${wo.id}/material-requirements`)).item.lines,[]);
  // Güncelleme (tam liste); pasifleşen ama listede olan malzeme kalabilir, yeni pasif malzeme eklenemez.
  await db.query(`UPDATE stock.items SET active=false WHERE id IN (CAST(:a AS bigint),CAST(:b AS bigint))`,{replacements:{a:bar.id,b:pin.id}});
  fails(await command(`/production/boms/${bom.id}/actions/update`,{version:bom.version,notes:null,lines:[...lines,{item_id:pin.id,quantity_per_part:'2'}]}),'INVALID_BOM_ITEM',422);
  ok(await command(`/production/boms/${bom.id}/actions/update`,{version:bom.version,notes:'Rev B',lines:[{item_id:bar.id,quantity_per_part:'0.15',notes:null}]}));
  const savedBom=ok(await get('/production/boms/'+bom.id)).item;
  assert.deepEqual([savedBom.version,savedBom.notes,savedBom.lines.map(l=>[l.line_no,l.item.code,l.quantity_per_part,l.item.active])],[bom.version+1,'Rev B',[[1,'HM-ENG-1','0.15',false]]]);
  assert.equal((await planOf(woB1.id)).part_revision.bom_id,bom.id);
  // Geçersiz kılma: gerekçe zorunlu; sonrasında rota / reçete değişmez, yeni sipariş onaylanmaz.
  revB=ok(await get('/production/part-revisions/'+revB.id)).item;
  assert.deepEqual([revB.routing_id,revB.bom_id,revB.work_orders],[routing.id,bom.id,2]);
  fails(await command(`/production/part-revisions/${revB.id}/actions/obsolete`,{version:revB.version}),'REASON_REQUIRED',400);
  ok(await command(`/production/part-revisions/${revB.id}/actions/obsolete`,{version:revB.version,reason:'Müşteri C revizyonuna geçti'}));
  fails(await command(`/production/part-revisions/${revB.id}/actions/obsolete`,{version:revB.version+1,reason:'x'}),'REVISION_ALREADY_OBSOLETE',409);
  fails(await command(`/production/routings/${routing.id}/actions/update`,{version:saved.version,work_order_id:woB2.id,notes:null}),'PART_REVISION_OBSOLETE',422);
  fails(await confirm(await draftOrder(quoteB.id,'PO-ENG-B3')),'PART_REVISION_OBSOLETE',422);
  assert.equal((await planOf(woB1.id)).part_revision.status,'obsolete');
  // Audit.
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type IN ('production.part_revisions','production.routings','production.boms') ORDER BY id`)).map(r=>r.action);
  for(const action of ['production.part-revision.updated','production.part-revision.obsoleted','production.part-revision.released','production.routing.created','production.routing.updated',
   'production.bom.created','production.bom.updated']) assert.ok(actions.includes(action),action);
  const [obsoleted]=await rows(`SELECT reason FROM core.audit_logs WHERE action='production.part-revision.obsoleted' AND entity_id=:id ORDER BY id LIMIT 1`,{id:revA.id});
  assert.equal(obsoleted.reason,'B revizyonu yayınlandı.');
 });
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / atölye takibi ve kalite (Adım 11, K-044…K-050) — gerçek test DB'si ve HTTP.
 * Kabul: PIN (geçici, zorunlu değişiklik, kilit, sızıntı yok); miktarsız sipariş adımı; kontrol adımında kalite personeli;
 * kısmi aktarım sınırı ve eşzamanlı kayıt; ilk parça (makine, tolerans dışı ölçüm saklanır, red → UYG, yeni ayar); tolerans dışı
 * parça hatalı sayılmalı (B06); kontrol eden kalite ve farklı kişi; UYG kararları ve kurtarılan adet (B04); başlamış adımın plan
 * kilidi; kayıt iptali; iş emrinin tamamlanması; FRM-10 verisinin dolması; tekrar isteğin aynı yanıtı.
 */
