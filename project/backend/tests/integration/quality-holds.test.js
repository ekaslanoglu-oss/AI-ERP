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
// Kalite blokajı (K-121): lot, yarı mamul, sevk edilecek parçalar; serbest / red kararı.
test('Quality holds: stock lot, semi-finished, shipping; release and rejection: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Hold-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'hold-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='hold-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('hold-admin@example.test',adminPassword);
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
  const plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const base={machine_group_id:null,machine_id:null,description:null,document_no:null,planned_quantity:null,notes:null,sheet:null,first_piece_waived:false,first_articles_join:false};
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:[{...base,execution:'external_process',operation_type_id:null,process_type_id:coating.id,process_standard:'MIL-A-8625 Tip II',characteristics:[]}]}));
  const ready=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:ready.version,material_ready:true}));
  ops=(await get(`/production/work-orders/${wo.id}/plan`)).data.item.operations;
  assert.deepEqual(ops.map(op=>op.execution),['external_process']);
 }

 let coating, wo, ops, plating, staff, lot, wip, item;
 const PIN='593718';
 const shippable=async()=>(await get('/sales/shipments/ready')).data.items.find(x=>x.id===wo.id)?.available_quantity??'0';

 await t.test('Migration: table, permissions, lot status, UYG source, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['read','create','release']) assert.ok(me.permissions.includes('quality.holds.'+code),code);
  assert.equal((await rows(`SELECT to_regclass('quality.quality_holds')::text AS t`))[0].t,'quality.quality_holds');
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('quality.quality_holds'));
  fails(await get('/quality/holds/999'),'NOT_FOUND',404);
 });

 await t.test('Setup: approved supplier, order with coating, quality staff with PIN, raw material lot released by GKK',async()=>{
  coating=(await get('/settings/process-types')).data.items.find(x=>x.name==='Kaplama');
  plating=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kaplamacı Metal San. Ltd. Şti.',tax_id:'3333333333'},process_type_ids:[coating.id]}),201).item;
  plating=ok(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'approved',valid_until:null})).item;
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  await prepareOrder(customer,'PO-HOLD-1','LOT-H');
  const titles=(await get('/users/job-titles')).data.items, me=(await get('/auth/me')).data.user;
  staff=ok(await command('/users/staff',{full_name:'Kalite Sorumlusu',employee_no:'K-91',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id,user_id:me.id}),201).item;
  ok(await command(`/users/staff/${staff.id}/actions/set-pin`,{pin:'739142'}));
  ok(await command('/production/shop-floor/pin',{staff_id:staff.id,pin:'739142',new_pin:PIN}));
  item=ok(await command('/stock/items',{code:'hm-al-hold',name:'Al 7075 levha',kind:'raw_material'}),201).item;
  lot=ok(await command('/stock/lots',{item_id:item.id,lot_no:'L-H1',received_on:'2026-12-01',quantity:'20'}),201).item;
  lot=ok(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:lot.version,result:'released',certificate_no:'CERT-H1',note:null})).item;
  assert.equal(lot.status,'released');
 });

 await t.test('Stock lot: hold blocks reservation; release; hold again; reject needs reservations removed; ledger keeps GKK release',async()=>{
  const reader=await userWith('hold_reader',['quality.holds.read']);
  fails(await command('/quality/holds',{target_type:'stock_lot',target_id:lot.id,reason:'x'},{as:reader.cookie}),'FORBIDDEN',403);
  fails(await get('/quality/holds/options?target_type=stock_lot',reader.cookie),'FORBIDDEN',403);
  assert.deepEqual(ok(await get('/quality/holds/options?target_type=stock_lot&q=L-H1')).items.map(x=>[x.id,x.quantity]),[[lot.id,'20']]);
  fails(await command('/quality/holds',{target_type:'stock_lot',target_id:lot.id,reason:'  '}),'INVALID_HOLD_REASON',400);
  fails(await command('/quality/holds',{target_type:'stock_lot',target_id:'999999',reason:'x'}),'TARGET_NOT_FOUND',422);
  const key=randomUUID(), body={target_type:'stock_lot',target_id:lot.id,reason:'Sertifikada sıcaklık değeri hatalı'};
  const [h1,h2]=await Promise.all([command('/quality/holds',body,{key}),command('/quality/holds',body)]);
  assert.deepEqual([h1.res.status,h2.res.status].sort(),[201,409]);
  assert.equal(h2.data.error,'HOLD_EXISTS');
  const hold=h1.data;assert.match(hold.number,/^BLK-\d{4}-0001$/);
  assert.equal(ok(await command('/quality/holds',body,{key}),201).id,hold.id,'tekrar istek aynı blokajı döner');
  let current=(await get('/stock/lots/'+lot.id)).data.item;
  assert.deepEqual([current.status,current.available],['held','0']);
  assert.equal((await get('/stock/items/'+item.id)).data.item.stock.quarantine,'20');
  fails(await command('/stock/reservations',{work_order_id:wo.id,lot_id:lot.id,quantity:'5'}),'LOT_NOT_RELEASED',409);
  assert.equal(ok(await get('/quality/holds/options?target_type=stock_lot')).items.length,0);
  // Serbest: not zorunlu; sürüm denetlenir; lot yeniden kullanılır.
  fails(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'released'}),'INVALID_DECISION_NOTE',400);
  fails(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'released',note:'a'},{as:reader.cookie}),'FORBIDDEN',403);
  fails(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'rejected',note:'a',rejected_quantity:'1'}),'INVALID_REJECTED_QUANTITY',422);
  ok(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'released',note:'Üretici düzeltilmiş sertifika gönderdi'}));
  fails(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'released',note:'b'}),'VERSION_CONFLICT',409);
  fails(await command(`/quality/holds/${hold.id}/actions/decide`,{version:1,decision:'released',note:'b'}),'HOLD_NOT_ACTIVE',409);
  assert.equal((await get('/stock/lots/'+lot.id)).data.item.status,'released');
  const reservation=ok(await command('/stock/reservations',{work_order_id:wo.id,lot_id:lot.id,quantity:'5'}),201).item;
  // İkinci blokaj: ayırma varken red olmaz; ayırma kaldırılınca lot reddedilir.
  const second=ok(await command('/quality/holds',{target_type:'stock_lot',target_id:lot.id,reason:'Sertlik ölçümü düşük'}),201);
  fails(await command(`/quality/holds/${second.id}/actions/decide`,{version:0,decision:'rejected',note:'Sertlik düşük'}),'LOT_RESERVED',409);
  ok(await command(`/stock/reservations/${reservation.id}/actions/release`,{version:reservation.version,reason:'Lot blokajda'}));
  const rejected=ok(await command(`/quality/holds/${second.id}/actions/decide`,{version:0,decision:'rejected',note:'Sertlik düşük'}));
  assert.deepEqual([rejected.status,rejected.nonconformance_number],['rejected',null]);
  assert.equal((await get('/stock/lots/'+lot.id)).data.item.status,'rejected');
  // Hareket defteri: GKK kararı serbest olarak kalır (red blokajdan geldi).
  assert.deepEqual((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE entity_type='quality.quality_holds' AND after->>'lot_status'='rejected'`))[0].n,1);
  fails(await command('/quality/holds',{target_type:'stock_lot',target_id:lot.id,reason:'x'}),'LOT_NOT_RELEASED',409);
  const detail=ok(await get('/quality/holds/'+second.id,reader.cookie)).item;
  assert.deepEqual([detail.status,detail.lot.gkk_number,detail.decision_note,detail.decided_by],['rejected',lot.gkk_number,'Sertlik düşük','Kalite Yöneticisi']);
  assert.deepEqual(ok(await get('/quality/holds?status=all',reader.cookie)).items.map(x=>x.status),['rejected','released']);
  assert.equal(ok(await get('/quality/holds',reader.cookie)).items.length,0);
 });

 await t.test('Semi-finished: hold blocks issue; rejected pieces open UYG and leave the shelf; rest is issued',async()=>{
  const dispatch=ok(await command('/external/dispatches',{operation_id:ops[0].id,supplier_id:plating.id,quantity:'100',sent_on:'2026-12-01',expected_return_on:'2026-12-10',waybill_no:'IRS-H',notes:null}),201).item;
  ok(await command(`/external/dispatches/${dispatch.id}/actions/receive`,{version:dispatch.version,quantity:'100',received_on:'2026-12-05',waybill_no:'DON-H',certificate_no:'CERT-K',notes:null}),201);
  const receipt=(await get('/external/receipts?status=pending')).data.items[0];
  ok(await command(`/external/receipts/${receipt.id}/actions/decide-quality`,{version:receipt.version,accepted_quantity:'100',rejected_quantity:'0',note:null}));
  const shelf=ok(await command('/stock/locations',{code:'YM-H',name:'Yarı mamul rafı',capacity:'500'}),201).item;
  wip=ok(await command(`/stock/semi-finished/receipts/${receipt.id}/actions/store`,{location_id:shelf.id,stored_on:'2026-12-05',notes:null}),201).item;
  fails(await command('/quality/holds',{target_type:'wip_lot',target_id:wip.id,quantity:'5',reason:'x'}),'QUANTITY_NOT_ALLOWED',400);
  const hold=ok(await command('/quality/holds',{target_type:'wip_lot',target_id:wip.id,reason:'Kaplama rengi farklı'}),201);
  let list=(await get('/stock/semi-finished')).data.items.find(x=>x.id===wip.id);
  assert.equal(list.hold.number,hold.number);
  const receiver={received_by_staff_id:staff.id,pin:PIN};
  fails(await command(`/stock/semi-finished/${wip.id}/actions/issue`,{version:list.version,quantity:'10',issued_on:'2026-12-06',...receiver,notes:null}),'QUALITY_HOLD',409);
  fails(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'rejected',note:'Renk farkı'}),'REJECTED_QUANTITY_REQUIRED',422);
  fails(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'rejected',note:'Renk farkı',rejected_quantity:'101'}),'REJECTED_QUANTITY_EXCEEDS_HOLD',422);
  const decided=ok(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'rejected',note:'10 parçada renk farkı',rejected_quantity:'10'}));
  assert.match(decided.nonconformance_number,/^UYG-\d{4}-\d{4}$/);
  const report=(await rows(`SELECT source,quantity::text AS quantity,operation_id::text AS op FROM quality.nonconformances WHERE number=:n`,{n:decided.nonconformance_number}))[0];
  assert.deepEqual([report.source,Number(report.quantity),report.op],['quality_hold',10,ops[0].id]);
  list=(await get('/stock/semi-finished')).data.items.find(x=>x.id===wip.id);
  assert.deepEqual([list.hold,list.remaining,list.rejected_quantity],[null,'90','10']);
  const step=(await get('/production/shop-floor/operations/'+ops[0].id)).data.item;
  assert.deepEqual([step.good,step.nonconforming],['90','10']);
  ok(await command(`/stock/semi-finished/${wip.id}/actions/issue`,{version:list.version,quantity:'90',issued_on:'2026-12-06',...receiver,notes:null}));
  assert.equal((await get('/stock/semi-finished?status=all')).data.items.find(x=>x.id===wip.id).status,'issued');
  assert.equal(await shippable(),'90');
 });

 await t.test('Shipping: hold leaves shippable; quantity limit; partial rejection opens UYG and deducts; release restores',async()=>{
  assert.deepEqual(ok(await get('/quality/holds/options?target_type=shipping')).items.map(x=>[x.id,x.quantity]),[[wo.id,'90']]);
  fails(await command('/quality/holds',{target_type:'shipping',target_id:wo.id,quantity:'91',reason:'x'}),'QUANTITY_EXCEEDS_SHIPPABLE',409);
  const hold=ok(await command('/quality/holds',{target_type:'shipping',target_id:wo.id,quantity:'40',reason:'Müşteri şikâyeti: aynı partide çapak'}),201);
  assert.equal(await shippable(),'50');
  fails(await command('/quality/holds',{target_type:'shipping',target_id:wo.id,quantity:'10',reason:'x'}),'HOLD_EXISTS',409);
  fails(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'rejected',note:'çapak',rejected_quantity:'41'}),'REJECTED_QUANTITY_EXCEEDS_HOLD',422);
  const decided=ok(await command(`/quality/holds/${hold.id}/actions/decide`,{version:0,decision:'rejected',note:'5 parçada çapak',rejected_quantity:'5'}));
  assert.equal(await shippable(),'85');
  const report=(await rows(`SELECT source,quantity::text AS quantity FROM quality.nonconformances WHERE number=:n`,{n:decided.nonconformance_number}))[0];
  assert.deepEqual([report.source,Number(report.quantity)],['quality_hold',5]);
  const again=ok(await command('/quality/holds',{target_type:'shipping',target_id:wo.id,quantity:'85',reason:'Ölçü kontrolü'}),201);
  assert.equal(await shippable(),'0');
  ok(await command(`/quality/holds/${again.id}/actions/decide`,{version:0,decision:'released',note:'Ölçüler uygun'}));
  assert.equal(await shippable(),'85');
  const audit=await rows(`SELECT action FROM core.audit_logs WHERE entity_type='quality.quality_holds' ORDER BY id`);
  assert.deepEqual(audit.map(a=>a.action),['quality.hold.placed','quality.hold.released','quality.hold.placed','quality.hold.rejected','quality.hold.placed','quality.hold.rejected',
   'quality.hold.placed','quality.hold.rejected','quality.hold.placed','quality.hold.released']);
 });
});
