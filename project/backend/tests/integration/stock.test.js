// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Depo çekirdeği (firma mimari belgesi Bölüm 07–08 minimum kabul testleri; K-079…K-082).
test('Stock items, lots, GKK, reservations, issues, returns and adjustments: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Stock-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'stock-admin@example.test',fullName:'Depo Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='stock-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('stock-admin@example.test',adminPassword);
 const command=(path,body,{as=cookie,key=randomUUID()}={})=>request(path,{method:'POST',body,cookie:as,key});
 const get=(path,as=cookie)=>request(path,{cookie:as});
 const ok=(result,status=200)=>{assert.equal(result.res.status,status,JSON.stringify(result.data));return result.data;};
 const fails=(result,error,status)=>{assert.equal(result.data.error,error,JSON.stringify(result.data));if(status) assert.equal(result.res.status,status);};
 let viewer, bar, tool, lot, wo, ops, staff, reservation;
 const lotOf=async id=>(await get('/stock/lots/'+id)).data.item;

 await t.test('Migration: tables, permissions, append-only ledger',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['purchasing.requests.read','purchasing.requests.approve','stock.requests.create','stock.instruments.read','stock.instruments.manage','stock.calibrations.record','stock.items.read','stock.items.manage','stock.lots.receive','stock.lots.decide-quality','stock.reservations.reserve','stock.issues.issue',
   'stock.movements.adjust','stock.reservations.read']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema='stock'`)).map(r=>r.name).sort();
  assert.deepEqual(tables,['calibrations', 'finished_lots', 'finished_requests', 'instruments', 'issues', 'item_kinds', 'items', 'locations', 'lots', 'movements', 'requests', 'reservations', 'stocktake_lines', 'stocktakes', 'tool_life_events', 'tool_loan_lines', 'tool_loans', 'transfer_lines', 'transfers', 'units', 'warehouses', 'wip_issues', 'wip_lots']);
  assert.deepEqual(ok(await get('/stock/tool-loans')).items,[]);
 });

 await t.test('Items: code is unique, kind is required, list and low stock flag',async()=>{
  bar=ok(await command('/stock/items',{code:'hm-al7075-30',name:'Al 7075 çubuk',kind:'raw_material',material_grade:'AL 7075-T6',dimensions:'Ø30 x 3000 mm',min_quantity:'5'}),201).item;
  assert.deepEqual([bar.code,bar.unit,bar.stock.available,bar.below_min],['HM-AL7075-30','adet','0',true]);
  fails(await command('/stock/items',{code:'HM-AL7075-30',name:'İkinci',kind:'raw_material'}),'ITEM_CODE_TAKEN',409);
  fails(await command('/stock/items',{code:'X1',name:'Tür yok'}),'INVALID_ITEM_KIND',400);
  tool=ok(await command('/stock/items',{code:'KT-D10',name:'Ø10 parmak freze',kind:'cutting_tool',dimensions:'Ø10 x 72 mm'}),201).item;
  assert.equal((await get('/stock/items?kind=raw_material')).data.items.length,1);
 });

 await t.test('Receipt: lot starts in quarantine with a GKK number; double receipt and quarantine reservation are refused',async()=>{
  // Raf (K-083): kapasite adet; doluluk raftaki lotların bakiyesi.
  const shelf=ok(await command('/stock/locations',{code:'a-01',name:'A blok 1. raf',capacity:'40'}),201).item;
  fails(await command('/stock/locations',{code:'A-01',capacity:'10'}),'LOCATION_CODE_TAKEN',409);
  const body={item_id:bar.id,lot_no:'L-4410',heat_no:'H-77',certificate_no:null,supplier_id:null,waybill_no:'IRS-9',received_on:'2026-11-25',quantity:'10',location_id:shelf.id,notes:null};
  const key=randomUUID();
  lot=ok(await command('/stock/lots',body,{key}),201).item;
  assert.deepEqual([lot.status,lot.balance,lot.available,lot.location.code],['quarantine','10','0','A-01']);
  assert.deepEqual((await get('/stock/locations')).data.items.map(x=>[x.code,x.used,x.free,x.percent,x.lot_count]),[['A-01','10','30',25,1]]);assert.match(lot.gkk_number,/^GKK-\d{4}-0001$/);
  // Raf içeriği: raftaki lotlar (malzeme, lot, bakiye) ve yarı mamul; doluluk özetiyle aynı.
  const contents=ok(await get('/stock/locations/'+shelf.id));
  assert.deepEqual([contents.location.code,contents.location.used,contents.lots.map(x=>[x.id,x.item.code,x.lot_no,x.balance,x.status]),contents.semi_finished],
   ['A-01','10',[[lot.id,'HM-AL7075-30','L-4410','10','quarantine']],[]]);
  fails(await get('/stock/locations/999999'),'NOT_FOUND',404);
  // Boş raf: içerik listesi boş.
  const empty=ok(await command('/stock/locations',{code:'B-01',capacity:'5'}),201).item;
  assert.deepEqual([(await get('/stock/locations/'+empty.id)).data.lots,(await get('/stock/locations/'+empty.id)).data.semi_finished],[[],[]]);
  // Aynı istek tekrarında çift hareket yok; aynı lot no ikinci kez kabul edilmez.
  assert.equal(ok(await command('/stock/lots',body,{key}),201).item.id,lot.id);
  fails(await command('/stock/lots',body),'LOT_NO_TAKEN',409);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM stock.movements WHERE lot_id=CAST(:id AS bigint)`,{id:lot.id}))[0].n,1);
  // Hareket defteri salt eklemedir.
  await assert.rejects(db.query(`UPDATE stock.movements SET quantity=99 WHERE lot_id=CAST(:id AS bigint)`,{replacements:{id:lot.id}}),/salt eklemedir/);
 });

 await t.test('GKK: quality staff account required; release needs a certificate; rejection needs a reason',async()=>{
  fails(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:lot.version,result:'released'}),'QUALITY_STAFF_ACCOUNT_REQUIRED',422);
  const titles=(await get('/users/job-titles')).data.items, me=(await get('/auth/me')).data.user;
  staff=ok(await command('/users/staff',{full_name:'Depo GKK',employee_no:'K-50',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id,user_id:me.id}),201).item;
  fails(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:lot.version,result:'released'}),'CERTIFICATE_REQUIRED',422);
  fails(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:lot.version,result:'rejected'}),'REASON_REQUIRED',400);
  lot=ok(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:lot.version,result:'released',certificate_no:'CERT-3.1-889',note:null})).item;
  assert.deepEqual([lot.status,lot.certificate_no,lot.available,lot.decision.decided_by],['released','CERT-3.1-889','10','Depo GKK']);
  fails(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:lot.version,result:'rejected',note:'x'}),'LOT_ALREADY_DECIDED',409);
  // Ret edilen lot kullanılamaz.
  const bad=ok(await command('/stock/lots',{item_id:bar.id,lot_no:'L-RET',received_on:'2026-11-25',quantity:'3'}),201).item;
  ok(await command(`/stock/lots/${bad.id}/actions/decide-quality`,{version:bad.version,result:'rejected',note:'Sertifika uyumsuz'}));
  assert.equal((await get('/stock/items/'+bar.id)).data.item.stock.available,'10');
 });

 await t.test('Setup: released work order (milling first, final inspection)',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  const customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-800',description:'Mil',drawing_revision:'A',quantity:'20',unit_price:'5'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-STK-1'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-STK-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'20',due_date:null,lot_no:'LOT-S1',
    material_grade:'AL 7075',material_size:'Ø30',processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const types=(await get('/settings/operation-types')).data.items, fiveAxis=(await get('/settings/machine-groups')).data.items.find(x=>x.code==='5X');
  const machine=ok(await command('/settings/machines',{code:'CNC-201',name:'5 eksen',kind:'machine',machine_group_id:fiveAxis.id}),201).item;
  const plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const base={description:null,document_no:null,planned_quantity:null,notes:null,first_piece_waived:false,first_articles_join:false,process_type_id:null};
  // K-086: föyde takım listesi yalnız kesici takım / tutucu kartından; kod, ad ve boyut föye kopyalanır.
  const sheetWith=tools=>({sequence_label:'1. Operasyon',sub_operations:[],tools});
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:[{...base,execution:'in_house',operation_type_id:types.find(x=>x.name==='Frezeleme').id,machine_group_id:fiveAxis.id,machine_id:machine.id,
     sheet:sheetWith([{item_id:tool.id,quantity:2,notes:'T5 kaba'}]),characteristics:[]},
    {...base,execution:'in_house',operation_type_id:types.find(x=>x.name==='Son kontrol').id,machine_group_id:null,machine_id:null,sheet:null,characteristics:[{balloon_no:'1',kind:'attribute',description:'Genel'}]}]}));
  const ready=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  assert.deepEqual(ready.operations[0].sheet.tools.map(t=>[t.code,t.dimensions,t.quantity,t.notes]),[['KT-D10','Ø10 x 72 mm',2,'T5 kaba']]);
  fails(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:ready.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:ready.operations.map((op,i)=>({execution:op.execution,operation_type_id:op.operation_type_id,process_type_id:op.process_type_id,machine_group_id:op.machine_group_id,
    machine_id:op.machine_id,description:op.description,document_no:op.document_no,planned_quantity:op.planned_quantity,notes:op.notes,first_piece_waived:op.first_piece_waived,
    first_articles_join:op.first_articles_join,characteristics:op.characteristics.map(({id:_id,...ch})=>ch),
    sheet:i===0?sheetWith([{item_id:bar.id,quantity:1}]):op.sheet}))}),'INVALID_TOOLS',422);
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:ready.version,material_ready:true}));
  ops=(await get(`/production/work-orders/${wo.id}/plan`)).data.item.operations;
  wo={...wo,machine};
 });

 await t.test('Reservation: available limit, concurrency, adjustment cannot cut below reserved; first machining step needs the issue',async()=>{
  // K-085: planlama çıkış isteği açar (ihtiyaç tarihi geçmiş → gecikti); depo tahsisi isteğe bağlar, istek kalanını aşamaz.
  let request=ok(await command('/stock/requests',{work_order_id:wo.id,item_id:bar.id,quantity:'6',needed_by:'2026-01-01',notes:null}),201).item;
  assert.deepEqual([request.progress,request.overdue,request.shortage,request.to_reserve],['waiting',true,false,'6']);
  const big=ok(await command('/stock/requests',{work_order_id:wo.id,item_id:bar.id,quantity:'50',needed_by:'2031-01-01'}),201).item;
  assert.equal(big.shortage,true);
  // K-087: stok yetmediği için eksik adet (50 − 10) için satın alma talebi kendiliğinden açıldı; ikinci kez aktarılamaz.
  assert.deepEqual([big.purchase_request.status,big.purchase_request.quantity],['open','40']);assert.match(big.purchase_request.number,/^ST-\d{4}-0001$/);
  fails(await command(`/stock/requests/${big.id}/actions/to-purchasing`,{}),'PURCHASE_REQUEST_EXISTS',409);
  fails(await command(`/stock/requests/${request.id}/actions/to-purchasing`,{}),'NO_SHORTAGE',409);
  const pr=(await get('/purchasing/requests')).data.items.find(x=>x.id===big.purchase_request.id);
  assert.deepEqual([pr.item.code,pr.work_order.number,pr.needed_by,pr.source],[bar.code,wo.number,'2031-01-01','auto']);
  // Satın alma: onaylı tedarikçiyle siparişe çevrilir; mal kabul talebe bağlanınca talep teslim alındı olur.
  let supplier=ok(await command('/purchasing/suppliers',{party:{legal_name:'Metal Tedarik A.Ş.'}}),201).item;
  fails(await command(`/purchasing/requests/${pr.id}/actions/order`,{version:pr.version,supplier_id:supplier.id,ordered_on:'2026-11-25'}),'SUPPLIER_NOT_APPROVED',422);
  supplier=ok(await command(`/purchasing/suppliers/${supplier.id}/actions/set-approval`,{version:supplier.version,status:'approved'})).item;
  const ordered=ok(await command(`/purchasing/requests/${pr.id}/actions/order`,{version:pr.version,supplier_id:supplier.id,order_no:'PO-55',ordered_on:'2026-11-25',expected_on:'2026-12-05'})).item;
  assert.deepEqual([ordered.status,ordered.order.supplier.code,ordered.order.order_no],['ordered',supplier.code,'PO-55']);
  ok(await command('/stock/lots',{item_id:bar.id,lot_no:'L-PO55',supplier_id:supplier.id,received_on:'2026-11-26',quantity:'40',purchase_request_id:pr.id}),201);
  assert.equal((await get('/purchasing/requests/'+pr.id)).data.item.status,'received');
  ok(await command(`/stock/requests/${big.id}/actions/cancel`,{version:big.version,reason:'Yanlış adet'}));
  fails(await command('/stock/reservations',{work_order_id:wo.id,lot_id:lot.id,quantity:'7',request_id:request.id}),'REQUEST_QUANTITY_EXCEEDS',409);
  fails(await command('/stock/reservations',{work_order_id:wo.id,lot_id:lot.id,quantity:'11'}),'STOCK_NOT_AVAILABLE',409);
  const [a,b]=await Promise.all([command('/stock/reservations',{work_order_id:wo.id,lot_id:lot.id,quantity:'6',request_id:request.id}),command('/stock/reservations',{work_order_id:wo.id,lot_id:lot.id,quantity:'6',request_id:request.id})]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  reservation=[a,b].find(r=>r.res.status===201).data.item;
  lot=await lotOf(lot.id);
  assert.deepEqual([lot.reserved,lot.available],['6','4']);
  fails(await command(`/stock/lots/${lot.id}/actions/adjust`,{version:lot.version,quantity:'-5',reason:'Sayım'}),'STOCK_RESERVED',409);
  lot=ok(await command(`/stock/lots/${lot.id}/actions/adjust`,{version:lot.version,quantity:'-4',reason:'Sayımda 4 eksik'})).item;
  assert.deepEqual([lot.balance,lot.available],['6','0']);
  // K-081: tahsis varsa ilk talaşlı adım çıkış fişi olmadan başlamaz.
  ok(await command(`/users/staff/${staff.id}/actions/set-pin`,{pin:'739142'}));
  ok(await command('/production/shop-floor/pin',{staff_id:staff.id,pin:'739142',new_pin:'593718'}));
  fails(await command(`/production/shop-floor/operations/${ops[0].id}/actions/start`,{staff_id:staff.id,pin:'593718',machine_id:wo.machine.id}),'MATERIAL_NOT_ISSUED',409);
 });

 await t.test('Issue and return: MCF number, partial issue, limits, ledger equals balance, lot traced to the work order',async()=>{
  // K-103: teslim alan personel listeden seçilir ve kendi PIN'iyle onaylar; serbest isim kabul edilmez.
  const receiver={received_by_staff_id:staff.id,pin:'593718'};
  assert.deepEqual((await get('/stock/receivers')).data.items.map(x=>[x.id,x.full_name,x.pin_temporary]),[[staff.id,'Depo GKK',false]]);
  const issueBody={version:reservation.version,quantity:'4',issued_on:'2026-11-26',notes:null};
  fails(await command(`/stock/reservations/${reservation.id}/actions/issue`,{...issueBody,received_by:'Atölye'}),'UNKNOWN_FIELD',400);
  fails(await command(`/stock/reservations/${reservation.id}/actions/issue`,issueBody),'RECEIVER_REQUIRED',400);
  fails(await command(`/stock/reservations/${reservation.id}/actions/issue`,{...issueBody,received_by_staff_id:staff.id,pin:'12'}),'INVALID_PIN',400);
  fails(await command(`/stock/reservations/${reservation.id}/actions/issue`,{...issueBody,received_by_staff_id:staff.id,pin:'111111'}),'PIN_INVALID',422);
  assert.equal((await rows('SELECT count(*)::int AS n FROM stock.issues'))[0].n,0);
  const first=ok(await command(`/stock/reservations/${reservation.id}/actions/issue`,{...issueBody,...receiver}),201).item;
  assert.match(first.issues[0].number,/^MCF-\d{4}-0001$/);
  assert.equal(first.issues[0].received_by,'Depo GKK');
  assert.equal((await rows('SELECT received_by_staff_id::text AS id FROM stock.issues'))[0].id,staff.id);
  fails(await command(`/stock/reservations/${reservation.id}/actions/issue`,{version:first.version,quantity:'3',issued_on:'2026-11-26',...receiver}),'ISSUE_QUANTITY_EXCEEDS',409);
  const done=ok(await command(`/stock/reservations/${reservation.id}/actions/issue`,{version:first.version,quantity:'2',issued_on:'2026-11-26',...receiver}),201).item;
  assert.deepEqual([done.status,done.issued_quantity,done.remaining],['issued','6','0']);
  // Takip tablosu: tahsis edilen lotun GKK no'su iş emrinin satırında görünür.
  const tracked=(await get('/production/tracking?status=all')).data.items.find(x=>x.id===wo.id);
  assert.match(tracked.gkk.number,/GKK-\d{4}-\d{4}/);
  // Çıkışı tamamlanan istek kendiliğinden kapanır.
  assert.equal((await get('/stock/requests?status=open')).data.items.length,0);
  assert.deepEqual((await get('/stock/requests?status=all')).data.items.map(x=>x.status).sort(),['cancelled','closed']);
  // Çıkış tamamlanınca ilk adımın engeli kalkar (kalite personelinin talaşlı adımı başlatma yetkisi yok).
  fails(await command(`/production/shop-floor/operations/${ops[0].id}/actions/start`,{staff_id:staff.id,pin:'593718',machine_id:wo.machine.id}),'STAFF_NOT_AUTHORIZED_FOR_STEP',422);
  // İade: çıkışı aşamaz.
  const issueId=done.issues[0].id;
  ok(await command(`/stock/issues/${issueId}/actions/return`,{quantity:'1',reason:'Artan çubuk'}));
  fails(await command(`/stock/issues/${issueId}/actions/return`,{quantity:'4',reason:'x'}),'RETURN_QUANTITY_EXCEEDS',409);
  lot=await lotOf(lot.id);
  assert.deepEqual([lot.balance,lot.available,lot.movements.map(m=>m.kind)],['1','1',['receipt','adjustment','issue','issue','return']]);
  const [{sum}]=await rows(`SELECT sum(quantity)::text AS sum FROM stock.movements WHERE lot_id=CAST(:id AS bigint)`,{id:lot.id});
  assert.equal(Number(sum),Number(lot.balance));
  // İzlenebilirlik: iş emrinin malzemeleri lot, heat ve sertifikayla.
  const materials=(await get(`/stock/work-orders/${wo.id}/materials`)).data.items;
  assert.deepEqual([materials[0].lot.lot_no,materials[0].lot.heat_no,materials[0].lot.certificate_no,materials[0].issues.length],['L-4410','H-77','CERT-3.1-889',2]);
  const ledger=(await get(`/stock/movements?work_order_id=${wo.id}`)).data.items;
  assert.equal(ledger.length,3);
  const audit=(await rows(`SELECT action FROM core.audit_logs WHERE action LIKE 'stock.%' ORDER BY id`)).map(a=>a.action);
  for(const action of ['stock.item.created','stock.lot.received','stock.lot.quality-decided','stock.material.reserved','stock.lot.adjusted','stock.material.issued','stock.material.returned'])
   assert.ok(audit.includes(action),action);
  // Tahsis iptali: verilmiş tahsis iptal edilemez.
  fails(await command(`/stock/reservations/${reservation.id}/actions/release`,{version:done.version,reason:'x'}),'RESERVATION_NOT_ACTIVE',409);
 });

  await t.test('Instruments: serial unique, calibration states (none, valid, due in 7 days, expired, failed), append-only history',async()=>{
  const day=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
  let mic=ok(await command('/stock/instruments',{code:'mkr-01',name:'Dış çap mikrometresi',kind:'Mikrometre',serial_no:'SN-1001',measuring_range:'0-25 mm',resolution:'0,001',interval_months:12}),201).item;
  assert.deepEqual([mic.code,mic.calibration_state],['MKR-01','none']);
  fails(await command('/stock/instruments',{code:'MKR-02',name:'İkinci',serial_no:'SN-1001'}),'SERIAL_NO_TAKEN',409);
  fails(await command(`/stock/instruments/${mic.id}/actions/calibrate`,{version:mic.version,calibrated_on:day(-300),valid_until:day(60),result:'pass'}),'CERTIFICATE_REQUIRED',400);
  mic=ok(await command(`/stock/instruments/${mic.id}/actions/calibrate`,{version:mic.version,calibrated_on:day(-300),valid_until:day(60),result:'pass',certificate_no:'KAL-2026-11',performed_by:'Örnek Kalibrasyon Lab.'}),201).item;
  assert.equal(mic.calibration_state,'valid');
  mic=ok(await command(`/stock/instruments/${mic.id}/actions/calibrate`,{version:mic.version,calibrated_on:day(-1),valid_until:day(5),result:'pass',certificate_no:'KAL-2026-12'}),201).item;
  assert.deepEqual([mic.calibration_state,mic.days_left],['due_soon',5]);
  mic=ok(await command(`/stock/instruments/${mic.id}/actions/calibrate`,{version:mic.version,calibrated_on:day(-1),valid_until:day(-1),result:'pass',certificate_no:'KAL-2026-13'}),201).item;
  assert.equal(mic.calibration_state,'expired');
  fails(await command(`/stock/instruments/${mic.id}/actions/calibrate`,{version:mic.version,calibrated_on:day(0),valid_until:day(0),result:'fail'}),'REASON_REQUIRED',400);
  mic=ok(await command(`/stock/instruments/${mic.id}/actions/calibrate`,{version:mic.version,calibrated_on:day(0),valid_until:day(0),result:'fail',notes:'Sapma tolerans dışı'}),201).item;
  assert.equal(mic.calibration_state,'failed');
  assert.equal((await get('/stock/instruments?state=due')).data.items.length,1);
  assert.equal((await get('/stock/instruments/'+mic.id)).data.item.history.length,4);
  await assert.rejects(db.query(`DELETE FROM stock.calibrations`),/salt eklemedir/);
  mic=ok(await command(`/stock/instruments/${mic.id}/actions/update`,{version:mic.version,status:'out_of_service',name:mic.name,serial_no:mic.serial_no})).item;
  assert.equal(mic.calibration_state,'out_of_service');
 });

 // Otomatik stok kartı kodu: türün baş harfleri + sıra (HM-0001, KT-0001, TT-0001, SM-0001); elle verilen farklı biçimli kodlar sırayı etkilemez.
 await t.test('Items: automatic code from kind prefix, preview, sequence per kind, concurrent creates, manual code still allowed',async()=>{
  assert.deepEqual((await get('/stock/items/code-preview?kind=raw_material')).data,{kind:'raw_material',code:'HM-0001'});
  fails(await get('/stock/items/code-preview?kind=x'),'INVALID_ITEM_KIND',400);
  const key=randomUUID(), body={name:'Al 6061 levha',kind:'raw_material',material_grade:'AL 6061-T6',dimensions:'10 x 1000 x 2000'};
  const first=ok(await command('/stock/items',body,{key}),201).item;
  assert.equal(first.code,'HM-0001');
  // Mal kabul bekleyenler: hiç lotu olmayan kart has_receipts=false; lotu olan kart true.
  assert.equal(first.has_receipts,false);
  assert.equal((await get('/stock/items/'+bar.id)).data.item.has_receipts,true);
  // Aynı anahtarla tekrar: aynı kart, yeni kod açılmaz.
  assert.equal(ok(await command('/stock/items',body,{key}),201).item.id,first.id);
  assert.equal(ok(await command('/stock/items',{...body,code:''}),201).item.code,'HM-0002');
  // Eşzamanlı iki kart: farklı kodlar.
  const pair=await Promise.all([command('/stock/items',{...body,name:'A'}),command('/stock/items',{...body,name:'B'})]);
  assert.deepEqual(pair.map(r=>ok(r,201).item.code).sort(),['HM-0003','HM-0004']);
  // Elle verilen kod sıradaki numarayı ileri alır; tür başına ayrı sıra.
  ok(await command('/stock/items',{...body,code:'HM-0010'}),201);
  assert.equal((await get('/stock/items/code-preview?kind=raw_material')).data.code,'HM-0011');
  assert.deepEqual(await Promise.all(['cutting_tool','holder','consumable'].map(async kind=>ok(await command('/stock/items',{name:'Kart '+kind,kind}),201).item.code)),['KT-0001','TT-0001','SM-0001']);
  fails(await command('/stock/items',{...body,code:'HM-0001'}),'ITEM_CODE_TAKEN',409);
  // Yalnız okuma izni olan kod önerisi alamaz.
  const role=ok(await command('/users/roles',{code:'item_viewer',name:'item_viewer'}),201).item;
  ok(await command(`/users/roles/${role.id}/actions/assign-permissions`,{version:role.version,permission_codes:['stock.items.read']}));
  ok(await command('/users/users',{email:'item-viewer@example.test',full_name:'Okuyucu',role_codes:['item_viewer'],temporary_password:'Gecici-parola-2026!'}),201);
  const temporaryLogin=await login('item-viewer@example.test','Gecici-parola-2026!');
  ok(await request('/auth/password/change',{method:'POST',body:{current_password:'Gecici-parola-2026!',new_password:'Kisisel-parola-2026!'},cookie:temporaryLogin}));
  viewer=await login('item-viewer@example.test','Kisisel-parola-2026!');
  fails(await get('/stock/items/code-preview?kind=raw_material',viewer),'FORBIDDEN',403);
  fails(await command('/stock/items',body,{as:viewer}),'FORBIDDEN',403);
 });

 // K-109: stok türleri kullanıcı tanımıdır (ad, kod ön eki, kullanım); kartı olmayan tür, hazır türler dahil silinir (K-129).
 await t.test('Item kinds: user-defined kinds, prefix codes, usage filter, deletable system kinds',async()=>{
  const list=ok(await get('/stock/item-kinds')).items;
  assert.deepEqual(list.filter(k=>k.is_system).map(k=>[k.key,k.prefix,k.usage]).sort(),
   [['consumable','SM','other'],['cutting_tool','KT','tool'],['holder','TT','tool'],['raw_material','HM','raw_material']]);
  const key=randomUUID(), body={name:'Yarı mamul',prefix:'ym',usage:'other'};
  let semi=ok(await command('/stock/item-kinds',body,{key}),201).item;
  assert.deepEqual([semi.key,semi.prefix,semi.usage,semi.is_system,semi.item_count],['ym','YM','other',false,0]);
  assert.equal(ok(await command('/stock/item-kinds',body,{key}),201).item.id,semi.id);
  fails(await command('/stock/item-kinds',{name:'Başka',prefix:'YM',usage:'other'}),'DUPLICATE_PREFIX',409);
  fails(await command('/stock/item-kinds',{name:'yarı mamul',prefix:'YMX',usage:'other'}),'DUPLICATE_NAME',409);
  fails(await command('/stock/item-kinds',{name:'Kötü',prefix:'Y1',usage:'other'}),'INVALID_PREFIX',400);
  fails(await command('/stock/item-kinds',{name:'Kötü',prefix:'KZ',usage:'x'}),'INVALID_USAGE',400);
  // Yeni türde kart kodu ön ekten.
  assert.equal(ok(await get('/stock/items/code-preview?kind=ym')).code,'YM-0001');
  const card=ok(await command('/stock/items',{name:'Gövde yarı mamul',kind:'ym'}),201).item;
  assert.deepEqual([card.code,card.kind,card.kind_name,card.kind_usage],['YM-0001','ym','Yarı mamul','other']);
  fails(await command('/stock/items',{name:'Yok',kind:'zz'}),'INVALID_ITEM_KIND',422);
  // Ön ek değişmez; kartı olan tür silinmez, pasife alınır; pasif türde kart açılmaz.
  semi=ok(await get('/stock/item-kinds')).items.find(k=>k.id===semi.id);
  fails(await command(`/stock/item-kinds/${semi.id}/actions/update`,{version:semi.version,name:'Yarı mamul',prefix:'YA',usage:'other',active:true}),'READ_ONLY_FIELD',422);
  fails(await command(`/stock/item-kinds/${semi.id}/actions/delete`,{version:semi.version}),'DEFINITION_IN_USE',409);
  semi=ok(await command(`/stock/item-kinds/${semi.id}/actions/update`,{version:semi.version,name:'Yarı mamul',prefix:'YM',usage:'other',active:false})).item;
  fails(await command('/stock/items',{name:'Pasif',kind:'ym'}),'INVALID_ITEM_KIND',422);
  fails(await get('/stock/items/code-preview?kind=ym'),'INVALID_ITEM_KIND',400);
  // Hammadde gibi kullanılan yeni tür: iş emri planının malzeme araması (usage) onu da bulur.
  const bar2=ok(await command('/stock/item-kinds',{name:'Profil',prefix:'PR',usage:'raw_material'}),201).item;
  ok(await command('/stock/items',{name:'Profil 20x20',kind:bar2.key}),201);
  const raw=ok(await get('/stock/items?usage=raw_material&limit=100')).items;
  assert.ok(raw.some(i=>i.code==='PR-0001')&&raw.every(i=>i.kind_usage==='raw_material'));
  fails(await get('/stock/items?usage=x'),'INVALID_FILTER',400);
  // Hazır tür: kartı varken silinmez, kullanımı değişmez; adı değişebilir.
  const rawKind=ok(await get('/stock/item-kinds')).items.find(k=>k.key==='raw_material');
  fails(await command(`/stock/item-kinds/${rawKind.id}/actions/delete`,{version:rawKind.version}),'DEFINITION_IN_USE',409);
  fails(await command(`/stock/item-kinds/${rawKind.id}/actions/update`,{version:rawKind.version,name:'Hammadde',prefix:'HM',usage:'other',active:true}),'READ_ONLY_FIELD',422);
  assert.equal(ok(await command(`/stock/item-kinds/${rawKind.id}/actions/update`,{version:rawKind.version,name:'Ham malzeme',prefix:'HM',usage:'raw_material',active:true})).item.name,'Ham malzeme');
  // K-129: kartı olmayan hazır tür silinir; aynı ön ekle yeniden eklenebilir ve takım gibi kullanılan her tür takımhanede geçerlidir.
  await db.query(`DELETE FROM stock.items i WHERE i.kind='holder' AND NOT EXISTS (SELECT 1 FROM stock.lots l WHERE l.item_id=i.id)`);
  const holder=ok(await get('/stock/item-kinds')).items.find(k=>k.key==='holder');
  assert.deepEqual([holder.is_system,holder.item_count],[true,0]);
  ok(await command(`/stock/item-kinds/${holder.id}/actions/delete`,{version:holder.version}));
  assert.ok(!ok(await get('/stock/item-kinds')).items.some(k=>k.key==='holder'));
  const again=ok(await command('/stock/item-kinds',{name:'Tutucu',prefix:'TT',usage:'tool'}),201).item;
  assert.deepEqual([again.key,again.is_system],['tt',false]);
  const chuck=ok(await command('/stock/items',{name:'Pens tutucu',kind:'tt'}),201).item;
  ok(await command('/stock/tool-life',{item_id:chuck.id,machine_id:null,kind:'usage',minutes:'5'}),201);
  fails(await command('/stock/tool-life',{item_id:raw[0].id,machine_id:null,kind:'usage',minutes:'5'}),'INVALID_TOOL',400);
  // Kullanılmamış tür silinir; DB: kind yabancı anahtarı, ön ek değişmez (trigger).
  const spare=ok(await command('/stock/item-kinds',{name:'Bağlantı elemanı',prefix:'BE',usage:'other'}),201).item;
  ok(await command(`/stock/item-kinds/${spare.id}/actions/delete`,{version:spare.version}));
  await assert.rejects(db.query(`UPDATE stock.items SET kind='be' WHERE code='YM-0001'`),/items_kind_fkey/);
  await assert.rejects(db.query(`UPDATE stock.item_kinds SET prefix='QQ' WHERE key='ym'`),/değişmez/);
  // Okuma izni olan görür, ekleyemez.
  assert.ok(ok(await get('/stock/item-kinds',viewer)).items.length>=5);
  fails(await command('/stock/item-kinds',{name:'X',prefix:'XX',usage:'other'},{as:viewer}),'FORBIDDEN',403);
 });

 // K-103: hareket defteri depodaki bütün olayları tek listede gösterir (kim, ne, ne kadar, kime).
 await t.test('Ledger: every warehouse event with actor and receiver; filters; read permission',async()=>{
  const all=ok(await get('/stock/ledger?limit=100'));
  const kinds=new Set(all.items.map(e=>e.kind));
  for(const kind of ['item_created','receipt','gkk_released','reserved','issue','return','adjustment','calibration']) assert.ok(kinds.has(kind),kind);
  // Yeniden eskiye; işlemi yapan hesap adıyla.
  assert.ok(all.items.every((e,i)=>i===0||all.items[i-1].at>=e.at));
  assert.ok(all.items.every(e=>e.actor),JSON.stringify(all.items.find(e=>!e.actor)));
  assert.equal(all.items.find(e=>e.kind==='issue').actor,'Depo Yöneticisi');
  // Çıkış: teslim alan personel ve fiş no; işaretli adet.
  const issues=ok(await get('/stock/ledger?kind=issue')).items;
  assert.deepEqual(issues.map(e=>[e.counterpart,e.quantity,e.work_order?.number===wo.number]).sort(),[['Depo GKK','-2',true],['Depo GKK','-4',true]]);
  assert.match(issues[0].reference,/^MCF-/);
  // GKK kararını veren personel.
  assert.ok(ok(await get('/stock/ledger?kind=gkk_released')).items.every(e=>e.counterpart==='Depo GKK'));
  // Malzeme ve tarih süzgeci.
  assert.ok(ok(await get('/stock/ledger?item_id='+bar.id)).items.every(e=>e.item?.code===bar.code));
  assert.equal(ok(await get('/stock/ledger?to=2000-01-01')).items.length,0);
  fails(await get('/stock/ledger?kind=x'),'INVALID_FILTER',400);
  fails(await get('/stock/ledger?from=2026-13-01'),'INVALID_FILTER',400);
  // Stok okuma izni defteri görür; teslim alan listesi çıkış izni ister.
  assert.equal(ok(await get('/stock/ledger?limit=5',viewer)).items.length,5);
  fails(await get('/stock/receivers',viewer),'FORBIDDEN',403);
 });
 await t.test('Warehouse count and transfer preserve lot identity and prevent double receipt',async()=>{
  fails(await get('/stock/transfers',viewer),'FORBIDDEN',403);
  const create=async(type,body)=>ok(await command('/stock/'+type,body),201).item;
  const dest=await create('locations',{code:'B-04',name:'Hedef',capacity:'40'});
  for(const [code,location_id] of [['WA',lot.location.id],['WB',dest.id]]){
   const w=await create('warehouses',{code,name:'Depo '+code});
   ok(await command('/stock/warehouses/'+w.id+'/actions/update',{name:w.name,version:w.version,location_id}));
  }
  const d=await create('stocktakes',{lot_id:lot.id});
  const path='/stock/stocktakes/'+d.id+'/actions/';
  const counted=ok(await command(path+'count',{version:d.version,quantity:'3',reason:'Fiili sayım'})).item;
  assert.equal((await lotOf(lot.id)).balance,'1');
  const key=randomUUID();
  for(let i=0;i<2;i++)ok(await command(path+'approve',{version:counted.version},{key}));
  assert.equal((await lotOf(lot.id)).balance,'3');
  const tr=await create('transfers',{lot_id:lot.id,quantity:'3',destination_id:dest.id});
  const route='/stock/transfers/'+tr.id+'/actions/';
  const sent=ok(await command(route+'dispatch',{version:tr.version})).item;
  const moving=await lotOf(lot.id);
  assert.equal(moving.in_transit,true);
  fails(await command('/stock/lots/'+lot.id+'/actions/adjust',{version:moving.version,quantity:'1',reason:'Sayım'}),'LOT_IN_TRANSIT',409);
  const results=await Promise.all([1,2].map(()=>command(route+'receive',{version:sent.version})));
  assert.deepEqual(results.map(r=>r.res.status).sort(),[200,409]);
  const arrived=await lotOf(lot.id);
  assert.deepEqual([arrived.location.id,arrived.balance,arrived.gkk_number,arrived.in_transit],[dest.id,'3',lot.gkk_number,false]);
  assert.deepEqual(arrived.movements.slice(-2).map(m=>m.kind),['transfer_out','transfer_in']);
 });

 await t.test('Tool register, loans, units and calibration history',async()=>{
  fails(await get('/stock/tool-loans',viewer),'FORBIDDEN',403);
  assert.equal(ok(await get('/stock/calibrations')).items.length,4);
  const u=ok(await command('/stock/units',{code:'mm',name:'Milimetre',dimension:'Uzunluk'}),201).item;
  ok(await command('/stock/units/'+u.id+'/actions/update',{version:u.version,name:'Milimetre',dimension:'Boy'}));
  const recipient=ok(await get('/stock/tool-loans/recipients')).items[0];
  let x=ok(await command('/stock/lots',{item_id:tool.id,lot_no:'KT-05',waybill_no:'IRS-05',received_on:'2026-11-25',quantity:'2',location_id:lot.location.id}),201).item;
  x=ok(await command('/stock/lots/'+x.id+'/actions/decide-quality',{version:x.version,result:'released',certificate_no:'CERT-05'})).item;
  const post=()=>command('/stock/tool-loans/'+x.id+'/actions/issue',{user_id:recipient.id,quantity:'2',version:x.version});
  const rr=await Promise.all([post(),post()]);
  assert.deepEqual(rr.map(r=>r.res.status).sort(),[201,409]);
  const loan=rr.find(r=>r.res.status===201).data.item;
  assert.equal((await lotOf(x.id)).available,'0');
  const ret='/stock/tool-loans/'+loan.id+'/actions/return',body={version:loan.version,return_condition:'Sağlam'};
  ok(await command(ret,body));
  fails(await command(ret,body),'VERSION_CONFLICT',409);
  assert.equal((await lotOf(x.id)).available,'2');
  const key=randomUUID();
  for(let i=0;i<2;i++)ok(await command('/stock/tool-life',{item_id:tool.id,kind:'usage',minutes:'32.5'},{key}),201);
  assert.equal(ok(await get('/stock/tool-life')).items.filter(e=>e.item_id===tool.id).length,1);
  await assert.rejects(db.query('DELETE FROM stock.tool_life_events'),/salt eklemedir/);
 });

});
