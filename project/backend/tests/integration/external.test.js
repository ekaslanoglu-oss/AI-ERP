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
// Tedarikçi kartı, dış proses gönderimi, dönüş ve GKK (K-075…K-077; B05 kabul kriteri).
test('Suppliers, external dispatches, receipts, GKK and semi-finished stock bridge: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='External-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'ext-admin@example.test',fullName:'Dış Proses Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='external-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('ext-admin@example.test',adminPassword);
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
 const operation=async id=>(await get('/production/shop-floor/operations/'+id)).data.item;
 let coating, heat, wo, ops, plating, painter, qualityStaff;

 await t.test('Migration: tables, permissions, incoming nonconformance source',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['purchasing.suppliers.read','purchasing.suppliers.create','purchasing.suppliers.update','purchasing.supplier-approvals.approve',
   'external.dispatches.read','external.dispatches.create','external.receipts.receive','external.receipts.decide-quality']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_schema||'.'||table_name AS name FROM information_schema.tables WHERE table_schema IN ('purchasing','external')`)).map(r=>r.name);
  for(const name of ['purchasing.suppliers','purchasing.supplier_process_types','external.dispatches','external.receipts']) assert.ok(tables.includes(name),name);
  const [check]=await rows(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname='nonconformances_source_check'`);
  assert.match(check.def,/incoming/);
  // foundation.json en son migration'ı gösterir (health/ready eksik migration'ı fark eder).
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['purchasing.suppliers','external.receipts']) assert.ok(foundation.tables.includes(table),table);
 });

 await t.test('Supplier card: code from legal name, process types, approval needs reason; read permission is required',async()=>{
  const types=(await get('/settings/process-types')).data.items;
  coating=types.find(x=>x.name==='Kaplama');heat=types.find(x=>x.name==='Isıl işlem');
  const preview=(await get('/purchasing/suppliers/code-preview?legal_name='+encodeURIComponent('Kaplamacı Metal San. Ltd. Şti.'))).data;
  assert.deepEqual(preview,{requested:'KAP',taken:false,code:'KAP'});
  plating=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kaplamacı Metal San. Ltd. Şti.',tax_id:'3333333333',addresses:[{kind:'billing',address:'OSB 1',city:'Ankara'}]},
   process_type_ids:[coating.id],notes:'Anodize ve kromat'}),201).item;
  assert.deepEqual([plating.code,plating.approval.status,plating.can_receive_work,plating.process_types.map(x=>x.name)],['KAP','not_approved',false,['Kaplama']]);
  // Aynı unvandan ikinci kart başka üç harf alır; verilen dolu kod 409.
  fails(await command('/purchasing/suppliers',{party:{legal_name:'Kaplama Dünyası A.Ş.'},code:'KAP'}),'SUPPLIER_CODE_TAKEN',409);
  painter=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kaplama Dünyası A.Ş.'},process_type_ids:[heat.id]}),201).item;
  assert.notEqual(painter.code,'KAP');
  // Aynı cari ikinci kez tedarikçi olamaz.
  const partyId=(await get('/purchasing/suppliers/'+plating.id)).data.item.party.id;
  fails(await command('/purchasing/suppliers',{party_id:partyId}),'PARTY_ALREADY_SUPPLIER',409);
  // Onay: şartlı / onaysız gerekçe ister; onaysızda geçerlilik tarihi olmaz.
  fails(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'conditional'}),'REASON_REQUIRED',400);
  fails(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'not_approved',valid_until:'2030-01-01',note:'x'}),'INVALID_DATE',400);
  const reader=await userWith('supplier_reader',['purchasing.suppliers.read']);
  fails(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'approved'},{as:reader.cookie}),'FORBIDDEN',403);
  assert.equal((await get('/purchasing/suppliers',reader.cookie)).data.total,2);
  fails(await get('/purchasing/suppliers',(await userWith('no_supplier',['sales.customers.read'])).cookie),'FORBIDDEN',403);
  fails(await get('/purchasing/supplier-quotes'),'NOT_IMPLEMENTED',501);
  // Güncelleme: tür listesi değişir, sürüm artar; eski sürüm 409.
  const updated=ok(await command(`/purchasing/suppliers/${painter.id}/actions/update`,{version:painter.version,process_type_ids:[heat.id,coating.id]})).item;
  assert.equal(updated.process_types.length,2);
  fails(await command(`/purchasing/suppliers/${painter.id}/actions/update`,{version:painter.version,notes:'eski'}),'VERSION_CONFLICT',409);
  painter=updated;
  const audit=await rows(`SELECT action FROM core.audit_logs WHERE entity_type='purchasing.suppliers' ORDER BY id`);
  assert.deepEqual(audit.map(a=>a.action),['purchasing.supplier.created','purchasing.supplier.created','purchasing.supplier.updated']);
 });

 await t.test('Setup: order with coating, plan (coating first, final inspection), release',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  await prepareOrder(customer,'PO-EXT-1','LOT-9');
 });

 async function prepareOrder(customer,po,lot){
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-700',description:'Kapak',drawing_revision:'B',quantity:'100',unit_price:'5'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:po}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:po,order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'100',due_date:null,lot_no:lot,
    material_grade:'AL 7075',material_size:null,processes:[{process_type_id:coating.id,stage:'post',standard:'MIL-A-8625 Tip II'}]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const final=(await get('/settings/operation-types')).data.items.find(x=>x.name==='Son kontrol');
  const plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const base={machine_group_id:null,machine_id:null,description:null,document_no:null,planned_quantity:null,notes:null,sheet:null,first_piece_waived:false,first_articles_join:false};
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:[{...base,execution:'external_process',operation_type_id:null,process_type_id:coating.id,process_standard:'MIL-A-8625 Tip II',characteristics:[]},
    {...base,execution:'in_house',operation_type_id:final.id,process_type_id:null,characteristics:[{balloon_no:'1',kind:'attribute',description:'Genel görünüş'}]}]}));
  const ready=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:ready.version,material_ready:true}));
  ops=(await get(`/production/work-orders/${wo.id}/plan`)).data.item.operations;
  assert.deepEqual(ops.map(op=>op.execution),['external_process','in_house']);
 }

 await t.test('Dispatch rules: approval, capability, quantity, tablet blocked, concurrency, idempotency, cancel',async()=>{
  const body=(changes={})=>({operation_id:ops[0].id,supplier_id:plating.id,quantity:'60',sent_on:'2026-11-24',expected_return_on:'2026-12-04',waybill_no:'IRS-G-1',notes:null,...changes});
  // K-075: onaysız tedarikçiye gönderilmez.
  fails(await command('/external/dispatches',body()),'SUPPLIER_NOT_APPROVED',422);
  plating=ok(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'approved',valid_until:'2020-01-01'})).item;
  assert.equal(plating.approval.effective,'expired');
  fails(await command('/external/dispatches',body()),'SUPPLIER_APPROVAL_EXPIRED',422);
  plating=ok(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'approved',valid_until:null})).item;
  assert.equal(plating.can_receive_work,true);
  // Kartında Kaplama olmayan (onaylı) tedarikçi bu adımı yapamaz.
  const heatOnly=ok(await command('/purchasing/suppliers',{party:{legal_name:'Isıl Fırın A.Ş.'},process_type_ids:[heat.id]}),201).item;
  ok(await command(`/purchasing/suppliers/${heatOnly.id}/actions/set-approval`,{version:heatOnly.version,status:'conditional',note:'İlk iş denetimli'}));
  fails(await command('/external/dispatches',body({supplier_id:heatOnly.id})),'SUPPLIER_CANNOT_PERFORM',422);
  // Tarih ve adet.
  fails(await command('/external/dispatches',body({expected_return_on:'2026-11-20'})),'INVALID_RETURN_DATE',400);
  fails(await command('/external/dispatches',body({expected_return_on:'4 Aralık'})),'INVALID_RETURN_DATE',400);
  fails(await command('/external/dispatches',body({quantity:'101'})),'DISPATCH_QUANTITY_EXCEEDS',409);
  fails(await command('/external/dispatches',body({operation_id:ops[1].id})),'NOT_EXTERNAL_STEP',422);
  // Aynı anda iki 60'lık gönderim: kalan 100; biri geçer, diğeri 409.
  const [a,b]=await Promise.all([command('/external/dispatches',body()),command('/external/dispatches',body())]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  const first=[a,b].find(r=>r.res.status===201).data.item;
  assert.match(first.number,/^DP-\d{4}-0001$/);
  // FM-036 formu: malzeme ve standart siparişten gelir.
  assert.deepEqual([first.work_order.material_grade,first.operation.process_standard],['AL 7075','MIL-A-8625 Tip II']);
  // Tekrar istek: aynı anahtar aynı yanıt, ikinci kayıt yok.
  // Beklenen dönüş tarihi isteğe bağlı (migration 20261201000400): boş gönderim gecikmiş sayılmaz.
  const key=randomUUID(), again=body({quantity:'40',waybill_no:'IRS-G-2',expected_return_on:null});
  const second=ok(await command('/external/dispatches',again,{key}),201).item;
  assert.deepEqual([second.expected_return_on,second.overdue],[null,false]);
  assert.equal(ok(await command('/external/dispatches',again,{key}),201).item.id,second.id);
  fails(await command('/external/dispatches',body({quantity:'1'})),'DISPATCH_QUANTITY_EXCEEDS',409);
  // Adım ilk gönderimde başladı; tabletten işlenmez (K-077).
  const step=await operation(ops[0].id);
  assert.equal(step.status,'started');
  // İptal: dönüşü olmayan gönderim iptal edilir, adet yeniden gönderilebilir.
  const cancelled=ok(await command(`/external/dispatches/${second.id}/actions/cancel`,{version:second.version,reason:'Yanlış adet'})).item;
  assert.equal(cancelled.status,'cancelled');
  const third=ok(await command('/external/dispatches',body({quantity:'40',waybill_no:'IRS-G-3'})),201).item;
  assert.equal((await get('/external/dispatches?status=open')).data.items.length,2);
  const ready=(await get('/external/dispatches/ready')).data.items.find(x=>x.operation.id===ops[0].id);
  assert.deepEqual([ready.operation.remaining,ready.operation.open],['0','100']);
  // Takip tablosu: siparişte "talaşlı imalat sonrası" yazılan Kaplama, işlem sırasında önde olsa da sonrası sütunundadır;
  // gittiği firma gönderimden gelir (iptal edilen gönderim sayılmaz).
  const tracked=(await get('/production/tracking?status=all')).data.items.find(x=>x.id===wo.id);
  assert.equal(tracked.pre_process,null);
  assert.equal(tracked.post_process.supplier,'Kaplamacı Metal San. Ltd. Şti.');
  t.diagnostic('third '+third.number);
 });

 await t.test('B05: 100 sent, 40 returned, 35 accepted → next step can use at most 35; reject opens UYG; step completes after all decided',async()=>{
  const open=(await get('/external/dispatches?status=open')).data.items.sort((x,y)=>Number(x.id)-Number(y.id));
  const [d60,d40]=open;
  // Dönüş: 40 gelir (60'lık partiden). Karar yokken sonraki adım hiç kullanamaz (karantina).
  const received=ok(await command(`/external/dispatches/${d60.id}/actions/receive`,{version:d60.version,quantity:'40',received_on:'2026-11-28',waybill_no:'DON-1',certificate_no:'CERT-77',notes:null}),201).item;
  assert.deepEqual([received.received_quantity,received.outstanding_quantity,received.status],['40','20','open']);
  fails(await command(`/external/dispatches/${d60.id}/actions/receive`,{version:received.version,quantity:'21',received_on:'2026-11-28'}),'RECEIPT_QUANTITY_EXCEEDS',409);
  assert.equal((await operation(ops[1].id)).available,'0');
  const pending=(await get('/external/receipts?status=pending')).data.items;
  assert.equal(pending.length,1);assert.match(pending[0].number,/^GKK-\d{4}-0001$/);
  // GKK: kalite personeline bağlı hesap gerekir.
  const decision={version:pending[0].version,accepted_quantity:'35',rejected_quantity:'5',note:'Kaplama kalınlığı düşük'};
  fails(await command(`/external/receipts/${pending[0].id}/actions/decide-quality`,decision),'QUALITY_STAFF_ACCOUNT_REQUIRED',422);
  const titles=(await get('/users/job-titles')).data.items, me=(await get('/auth/me')).data.user;
  qualityStaff=ok(await command('/users/staff',{full_name:'GKK Sorumlusu',employee_no:'K-90',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id,user_id:me.id}),201).item;
  fails(await command(`/external/receipts/${pending[0].id}/actions/decide-quality`,{...decision,rejected_quantity:'4'}),'DECISION_QUANTITY_MISMATCH',422);
  fails(await command(`/external/receipts/${pending[0].id}/actions/decide-quality`,{...decision,note:null}),'REASON_REQUIRED',400);
  const decided=ok(await command(`/external/receipts/${pending[0].id}/actions/decide-quality`,decision)).item;
  assert.deepEqual([decided.decision.accepted_quantity,decided.decision.rejected_quantity,decided.decision.decided_by],['35','5','GKK Sorumlusu']);
  assert.match(decided.decision.nonconformance.number,/^UYG-\d{4}-0001$/);
  fails(await command(`/external/receipts/${pending[0].id}/actions/decide-quality`,{...decision,version:decided.version}),'RECEIPT_ALREADY_DECIDED',409);
  // K-078 / K-088: GKK kabulü depoya girer; depodan üretime verilmeden sonraki adım kullanamaz (depoda bekleyen adet görünür).
  let next=await operation(ops[1].id);
  assert.deepEqual([next.available,next.held_in_stock],['0','35']);
  ok(await command(`/users/staff/${qualityStaff.id}/actions/set-pin`,{pin:'739142'}));
  ok(await command('/production/shop-floor/pin',{staff_id:qualityStaff.id,pin:'739142',new_pin:'593718'}));
  const inspector={staff_id:qualityStaff.id,pin:'593718'};
  fails(await command(`/production/shop-floor/operations/${ops[1].id}/actions/start`,inspector),'STOCK_ISSUE_PENDING',409);
  // Yarı mamul listesi: depo girişi bekleyen GKK kaydı, sonraki adım Son kontrol.
  let waiting=(await get('/stock/semi-finished')).data.items;
  assert.deepEqual(waiting.map(x=>[x.status,x.receipt.gkk_number,x.quantity,x.next_step?.name]),[['awaiting',pending[0].number,'35','Son kontrol']]);
  const shelf=ok(await command('/stock/locations',{code:'YM-01',name:'Yarı mamul rafı',capacity:'500'}),201).item;
  // Yetki: okuma izni olan liste görür, depo girişi yapamaz; izni olmayan göremez.
  const viewer=await userWith('stock_viewer',['stock.items.read']);
  assert.equal((await get('/stock/semi-finished',viewer.cookie)).data.items.length,1);
  fails(await command(`/stock/semi-finished/receipts/${pending[0].id}/actions/store`,{location_id:shelf.id,stored_on:'2026-11-28'},{as:viewer.cookie}),'FORBIDDEN',403);
  fails(await get('/stock/semi-finished',(await userWith('no_stock',['sales.customers.read'])).cookie),'FORBIDDEN',403);
  // Depo girişi: raf ve tarih zorunlu, dönüşten önce olamaz; tekrar istek aynı yanıt; ikinci giriş 409.
  fails(await command(`/stock/semi-finished/receipts/${pending[0].id}/actions/store`,{location_id:shelf.id}),'INVALID_DATE',400);
  fails(await command(`/stock/semi-finished/receipts/${pending[0].id}/actions/store`,{location_id:shelf.id,stored_on:'2026-11-27'}),'INVALID_DATE',422);
  const storeKey=randomUUID(), storeBody={location_id:shelf.id,stored_on:'2026-11-28',notes:null};
  let lot=ok(await command(`/stock/semi-finished/receipts/${pending[0].id}/actions/store`,storeBody,{key:storeKey}),201).item;
  assert.equal(ok(await command(`/stock/semi-finished/receipts/${pending[0].id}/actions/store`,storeBody,{key:storeKey}),201).item.id,lot.id);
  fails(await command(`/stock/semi-finished/receipts/${pending[0].id}/actions/store`,storeBody),'ALREADY_STORED',409);
  assert.deepEqual([lot.status,lot.location.code,lot.remaining],['stored','YM-01','35']);
  // Rafta durmak sonraki adıma geçirmez; raf doluluğuna sayılır.
  assert.equal((await operation(ops[1].id)).available,'0');
  assert.equal((await get('/stock/locations')).data.items.find(x=>x.id===shelf.id).used,'35');
  // Üretime ver: kalanı aşamaz; aynı sürümle eşzamanlı iki çıkıştan biri geçer.
  // Teslim alan personel + PIN (K-103).
  const receiver={received_by_staff_id:qualityStaff.id,pin:'593718'};
  const issue=(changes={})=>({version:lot.version,quantity:'10',issued_on:'2026-11-28',...receiver,notes:null,...changes});
  fails(await command(`/stock/semi-finished/${lot.id}/actions/issue`,issue({pin:'000000'})),'PIN_INVALID',422);
  fails(await command(`/stock/semi-finished/${lot.id}/actions/issue`,issue({quantity:'36'})),'QUANTITY_EXCEEDS_STOCK',409);
  fails(await command(`/stock/semi-finished/${lot.id}/actions/issue`,issue({issued_on:'2026-11-27'})),'INVALID_DATE',422);
  const [x1,x2]=await Promise.all([command(`/stock/semi-finished/${lot.id}/actions/issue`,issue()),command(`/stock/semi-finished/${lot.id}/actions/issue`,issue())]);
  assert.deepEqual([x1.res.status,x2.res.status].sort(),[200,409]);
  lot=[x1,x2].find(r=>r.res.status===200).data.item;
  lot=ok(await command(`/stock/semi-finished/${lot.id}/actions/issue`,issue({version:lot.version}))).item;
  assert.deepEqual([lot.issued_quantity,lot.remaining,lot.issues.length],['20','15',2]);
  next=await operation(ops[1].id);
  assert.deepEqual([next.available,next.held_in_stock],['20','15']);
  assert.equal((await get('/stock/locations')).data.items.find(x=>x.id===shelf.id).used,'15');
  // Raf içeriği: yarı mamulün rafta kalanı iş emriyle görünür.
  assert.deepEqual((await get('/stock/locations/'+shelf.id)).data.semi_finished.map(x=>[x.id,x.work_order.id,x.remaining,x.quantity]),[[lot.id,wo.id,'15','35']]);
  // B05 Kabul: kalanı da verilince sonraki adım en fazla 35 kullanabilir.
  lot=ok(await command(`/stock/semi-finished/${lot.id}/actions/issue`,issue({version:lot.version,quantity:'15'}))).item;
  assert.deepEqual([lot.status,(await operation(ops[1].id)).available],['issued','35']);
  fails(await command(`/stock/semi-finished/${lot.id}/actions/issue`,issue({version:lot.version,quantity:'1'})),'QUANTITY_EXCEEDS_STOCK',409);
  const report=(await get('/quality/nonconformances?status=open')).data.items[0];
  assert.deepEqual([report.source,Number(report.quantity),report.detected_by.name],['incoming',5,'GKK Sorumlusu']);
  // Kalan 20 + 40 döner ve kabul edilir; açık UYG varken adım bitmez.
  const d60now=(await get('/external/dispatches/'+d60.id)).data.item;
  ok(await command(`/external/dispatches/${d60.id}/actions/receive`,{version:d60now.version,quantity:'20',received_on:'2026-11-29'}),201);
  const d40now=(await get('/external/dispatches/'+d40.id)).data.item;
  const closed=ok(await command(`/external/dispatches/${d40.id}/actions/receive`,{version:d40now.version,quantity:'40',received_on:'2026-11-29',certificate_no:'CERT-78'}),201).item;
  assert.equal(closed.status,'closed');
  for(const item of (await get('/external/receipts?status=pending')).data.items)
   ok(await command(`/external/receipts/${item.id}/actions/decide-quality`,{version:item.version,accepted_quantity:item.quantity,rejected_quantity:'0',note:null}));
  next=await operation(ops[1].id);
  assert.deepEqual([(await operation(ops[0].id)).status,next.available,next.held_in_stock],['started','35','60']);
  // İki yeni GKK kaydı rafa alınır; 20'lik verilir, 40'lık rafta kalır.
  waiting=(await get('/stock/semi-finished?status=awaiting')).data.items;
  assert.equal(waiting.length,2);
  const lots=[];
  for(const item of waiting) lots.push(ok(await command(`/stock/semi-finished/receipts/${item.receipt.id}/actions/store`,{location_id:shelf.id,stored_on:'2026-11-29'}),201).item);
  const small=lots.find(x=>x.quantity==='20'), big=lots.find(x=>x.quantity==='40');
  ok(await command(`/stock/semi-finished/${small.id}/actions/issue`,{version:small.version,quantity:'20',issued_on:'2026-11-29',...receiver}));
  assert.equal((await operation(ops[1].id)).available,'55');
  // Son kontrol başlar ve verilen 55'i işler.
  ok(await command(`/production/shop-floor/operations/${ops[1].id}/actions/start`,inspector));
  ok(await command(`/production/shop-floor/operations/${ops[1].id}/actions/record`,{...inspector,good_quantity:'55'}));
  // Dış proses adımı tabletten işlenmez (K-077).
  fails(await command(`/production/shop-floor/operations/${ops[0].id}/actions/complete`,inspector),'EXTERNAL_FROM_OFFICE',409);
  // Tablet bu adımda düğme göstermez; sonraki talaşlı adım tabletten yürür.
  assert.deepEqual([(await operation(ops[0].id)).office_external,(await operation(ops[1].id)).office_external],[true,false]);
  ok(await command(`/production/shop-floor/nonconformances/${report.id}/actions/disposition`,{...inspector,disposition:'scrap',note:'Hurda'}));
  // K-104: GKK kararları bitti ama 40 parça hâlâ yarı mamul depoda; dış proses adımı tamamlanmaz (atölye sıradaki adıma geçmiş görünmez).
  let finished=await operation(ops[0].id);
  assert.deepEqual([finished.status,finished.good,finished.nonconforming],['started','95','5']);
  // Rafta 40 parça varken son kontrol kapanmaz (eksik kapatma gerekçesiyle de); iş emri tamamlanmaz.
  fails(await command(`/production/shop-floor/operations/${ops[1].id}/actions/complete`,{...inspector,short_close_reason:'Kalan yok sanıldı'}),'STOCK_ISSUE_PENDING',409);
  ok(await command(`/stock/semi-finished/${big.id}/actions/issue`,{version:big.version,quantity:'40',issued_on:'2026-11-30',...receiver}));
  // Depodaki son parti üretime verilince dış proses adımı kendiliğinden biter.
  finished=await operation(ops[0].id);
  assert.deepEqual([finished.status,finished.good],['completed','95']);
  ok(await command(`/production/shop-floor/operations/${ops[1].id}/actions/record`,{...inspector,good_quantity:'40'}));
  ok(await command(`/production/shop-floor/operations/${ops[1].id}/actions/complete`,inspector));
  const done=(await get(`/production/work-orders/${wo.id}`)).data.item;
  assert.deepEqual([done.status,Number(done.completed_quantity)],['completed',95]);
  assert.deepEqual((await get('/stock/semi-finished')).data.items,[]);
  assert.equal((await get('/stock/locations')).data.items.find(x=>x.id===shelf.id).used,'0');
  assert.deepEqual((await get('/stock/locations/'+shelf.id)).data.semi_finished,[]);
  const audit=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type IN ('external.dispatches','external.receipts','production.work_order_operations','stock.wip_lots') ORDER BY id`)).map(a=>a.action);
  for(const action of ['external.dispatch.created','external.dispatch.cancelled','external.receipt.received','external.dispatch.closed','external.receipt.quality-decided',
   'production.operation.started','production.operation.completed','stock.semi-finished.stored','stock.semi-finished.issued']) assert.ok(audit.includes(action),action);
 });

 // Modüller arası etki (K-100): dış proses dönüşleri ve GKK kararları tedarikçi değerlendirme ölçütlerine girer.
 await t.test('Supplier evaluation metrics: external returns count for delivery (expected return date) and quality (GKK accepted / decided)',async()=>{
  const m=(await get(`/purchasing/evaluations/metrics?supplier_id=${plating.id}&year=2026`)).data;
  // 3 dönüş (60'lık partiden 40 + 20, 40'lık partiden 40), hepsi beklenen dönüş tarihinden (4 Aralık) önce. Kabul 35 + 20 + 40 = 95 / 100.
  assert.deepEqual([m.receipts,m.delivery,m.quality],[{material:0,external:3,pending_quality:0},{deliveries:3,on_time:3,late:0,rate:'100.00'},
   {decided_quantity:'100',accepted_quantity:'95',rejected_quantity:'5',rate:'95.00'}]);
 });
 await t.test('Kesin kayıp: yetki, bakiye, tekrar, GKK ve stok ayrımı',async()=>{
  const customer=ok(await command('/sales/customers',{code_prefix:'LST',party:{legal_name:'Kayıp test Ltd.',tax_id:'1234509876',addresses:[{kind:'billing',address:'Test',city:'Ankara'}]}}),201).item;
  await prepareOrder(customer,'PO-EXT-2','LOT-10');
  const d=ok(await command('/external/dispatches',{operation_id:ops[0].id,supplier_id:plating.id,quantity:'100',sent_on:'2026-11-24',expected_return_on:'2026-12-04'}),201).item;
  const path='/external/dispatches/'+d.id+'/actions/';
  const received=ok(await command(path+'receive',{version:d.version,quantity:'98',received_on:'2026-11-28'}),201).item;
  const body={version:received.version,quantity:'2',reason:'Tutanak T-02'};
  const reader=await userWith('loss_reader',['external.dispatches.read','external.dispatches.create']);
  fails(await command(path+'close-loss',body,{as:reader.cookie}),'FORBIDDEN',403);
  fails(await command(path+'close-loss',{...body,quantity:'1'}),'LOSS_BALANCE_CHANGED',409);
  fails(await command(path+'close-loss',{...body,version:d.version}),'VERSION_CONFLICT',409);
  const key=randomUUID();
  const closed=ok(await command(path+'close-loss',body,{key})).item;
  assert.deepEqual([closed.status,closed.received_quantity,closed.outstanding_quantity,closed.lost_quantity,closed.receipts.length],['closed','98','0','2',1]);
  assert.deepEqual(ok(await command(path+'close-loss',body,{key})).item,closed);
  fails(await command(path+'receive',{version:closed.version,quantity:'2',received_on:'2026-11-29'}),'DISPATCH_STATUS_INVALID',409);
  assert.equal((await operation(ops[0].id)).status,'started');
  const receipt=(await get('/external/receipts?status=pending')).data.items.find(r=>r.id===closed.receipts[0].id);
  ok(await command('/external/receipts/'+receipt.id+'/actions/decide-quality',{version:receipt.version,accepted_quantity:'98',rejected_quantity:'0',note:null}));
  const current=await operation(ops[0].id), next=await operation(ops[1].id);
  assert.deepEqual([current.status,current.good,current.nonconforming,current.lost_quantity,current.remaining],['started','98','0','2','0']);
  assert.deepEqual([next.available,next.held_in_stock],['0','98']);
  const audit=await rows("SELECT reason FROM core.audit_logs WHERE action='external.dispatch.loss-closed' AND entity_id=:id",{id:d.id});
  assert.deepEqual(audit,[{reason:body.reason}]);
 });

});
