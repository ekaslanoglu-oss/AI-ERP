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
// Satın alma kalem türleri (K-111): fason (malzeme bizden / tedarikçiden), dış proses, hizmet ve hazır parça; sipariş ↔ Dış proses gönderimi ↔ GKK ↔ yarı mamul depo (K-104).
test('Purchase order line kinds: subcontract, external process, service and ready-made parts: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Kinds-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'kinds-admin@example.test',fullName:'Satın Alma Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='kinds-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('kinds-admin@example.test',adminPassword);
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
 let coating, plating, qualityStaff, customer, inspector;
 const types=async()=>(await get('/settings/operation-types')).data.items;
 // İş emri: tek kalemli teklif → sipariş → onay; verilen işlem sırasıyla plan ve üretime açma.
 async function workOrder(partNo,description,operations) {
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:partNo,description,drawing_revision:'A',quantity:'100',unit_price:'7'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  let order=(await get('/sales/orders/'+ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-'+partNo}),201).item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-'+partNo,order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'100',due_date:null,lot_no:'LOT-'+partNo,
    material_grade:'AL 7075',material_size:null,processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  const plan=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  const base={machine_group_id:null,machine_id:null,description:null,document_no:null,planned_quantity:null,notes:null,sheet:null,first_piece_waived:false,first_articles_join:false,process_standard:null,process_type_id:null,operation_type_id:null,characteristics:[]};
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:operations.map(op=>({...base,...op}))}));
  const ready=(await get(`/production/work-orders/${wo.id}/plan`)).data.item;
  ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:ready.version,material_ready:true}));
  return {wo,ops:(await get(`/production/work-orders/${wo.id}/plan`)).data.item.operations};
 }
 const orderOf=async id=>(await get('/purchasing/orders/'+id)).data.item;
 async function sendOrder(id) {let o=await orderOf(id);ok(await command(`/purchasing/orders/${id}/actions/approve`,{version:o.version}));o=await orderOf(id);
  ok(await command(`/purchasing/orders/${id}/actions/send`,{version:o.version,ordered_on:'2026-12-01'}));return orderOf(id);}
 const receiver=()=>({received_by_staff_id:qualityStaff.id,pin:'593718'});

 await t.test('Setup: suppliers, customer, quality staff with PIN',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  coating=(await get('/settings/process-types')).data.items.find(x=>x.name==='Kaplama');
  plating=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kaplamacı Metal A.Ş.'},process_type_ids:[coating.id]}),201).item;
  plating=ok(await command(`/purchasing/suppliers/${plating.id}/actions/set-approval`,{version:plating.version,status:'approved',valid_until:null})).item;
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const titles=(await get('/users/job-titles')).data.items, me=(await get('/auth/me')).data.user;
  qualityStaff=ok(await command('/users/staff',{full_name:'GKK Sorumlusu',employee_no:'K-90',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id,user_id:me.id}),201).item;
  ok(await command(`/users/staff/${qualityStaff.id}/actions/set-pin`,{pin:'739142'}));
  ok(await command('/production/shop-floor/pin',{staff_id:qualityStaff.id,pin:'739142',new_pin:'593718'}));
  inspector={staff_id:qualityStaff.id,pin:'593718'};
 });

 // K-111: satın alma yalnız malzeme değil. Fason (malzeme tedarikçiden) ve dış proses kalemi iş emri adımına bağlanır; gönderim sipariş kalemine bağlanır,
 // dönüş kalemi karşılar; hizmet kalemi "tamamlandı" ile kapanır. GKK kabulü yine yarı mamul depoya girer, "Üretime ver" olmadan sonraki adım başlamaz (K-104).
 await t.test('Purchase order line kinds: subcontract (supplier material), external process and service lines drive dispatch, receipt and order status',async()=>{
  const all=await types(), milling=all.find(x=>x.category==='machining'&&x.subcontract_allowed), final=all.find(x=>x.name==='Son kontrol');
  const {wo:wo2,ops:[sub,coat,last]}=await workOrder('PRT-800','Mil',[{execution:'subcontract',operation_type_id:milling.id},{execution:'external_process',process_type_id:coating.id,process_standard:'MIL-A-8625 Tip II'},
   {execution:'in_house',operation_type_id:final.id,characteristics:[{balloon_no:'1',kind:'attribute',description:'Genel görünüş'}]}]);
  // Fasoncu: talaşlı fason yapar, kaplama da yapabilir (tedarikçi uyuşmazlığı denetimi için).
  let maker=ok(await command('/purchasing/suppliers',{party:{legal_name:'Fason Talaş A.Ş.'},performs_subcontract:true,process_type_ids:[coating.id]}),201).item;
  maker=ok(await command(`/purchasing/suppliers/${maker.id}/actions/set-approval`,{version:maker.version,status:'approved',valid_until:null})).item;
  // Sipariş formu seçenekleri: iş emrinin fason ve dış proses adımları.
  const options=(await get('/purchasing/orders/step-options?q='+encodeURIComponent(wo2.number))).data.items;
  assert.deepEqual(options.map(o=>[o.id,o.execution]),[[sub.id,'subcontract'],[coat.id,'external_process']]);
  // Doğrulama: türün alanları; adım yapılışı türle aynı olmalı.
  const line=(changes={})=>({kind:'subcontract',operation_id:sub.id,material_from:'supplier',quantity:'100',...changes});
  const po=(lines,supplier=maker.id)=>command('/purchasing/orders',{supplier_id:supplier,currency:'TRY',lines});
  fails(await po([line({material_from:undefined})]),'INVALID_MATERIAL_SOURCE',400);
  fails(await po([line({item_id:'1'})]),'LINE_FIELD_NOT_ALLOWED',400);
  fails(await po([line({operation_id:coat.id})]),'INVALID_OPERATION',422);
  fails(await po([{kind:'service',quantity:'1'}]),'DESCRIPTION_REQUIRED',400);
  fails(await po([{kind:'part',operation_id:sub.id,quantity:'1'}]),'INVALID_OPERATION',422);
  const a=ok(await po([line(),{kind:'service',description:'Fikstür tasarım hizmeti',quantity:'1'}]),201);
  const b=ok(await po([{kind:'external_process',operation_id:coat.id,quantity:'50'}],plating.id),201);
  for(const id of [a.id,b.id]) {let o=await orderOf(id);ok(await command(`/purchasing/orders/${id}/actions/approve`,{version:o.version}));o=await orderOf(id);
   ok(await command(`/purchasing/orders/${id}/actions/send`,{version:o.version,ordered_on:'2026-12-01'}));}
  let oa=await orderOf(a.id), ob=await orderOf(b.id);
  assert.deepEqual(oa.lines.map(l=>[l.kind,l.material_from,l.operation?.id??null,l.work_order?.number??null,l.item,l.description]),
   [['subcontract','supplier',sub.id,wo2.number,null,null],['service',null,null,null,null,'Fikstür tasarım hizmeti']]);
  // Depo mal kabulü yalnız malzeme kalemlerini görür.
  assert.ok(!(await get('/purchasing/orders/receivable-lines')).data.items.some(x=>[a.id,b.id].includes(x.order.id)));
  // Gönderilecekler listesi adıma bağlanabilecek sipariş kalemini gösterir.
  const readySub=(await get('/external/dispatches/ready')).data.items.find(x=>x.operation.id===sub.id);
  assert.deepEqual(readySub.purchase_order_lines.map(x=>[x.id,x.material_from,x.remaining]),[[oa.lines[0].id,'supplier','100']]);
  // Gönderim siparişe bağlanır; malzeme kaynağı kalemden gelir (elle verilemez). Malzeme tedarikçide: fiziksel gönderim yok, gelen parça beklenir.
  const dispatch=(changes={})=>({operation_id:sub.id,supplier_id:maker.id,quantity:'100',sent_on:'2026-12-02',expected_return_on:'2026-12-10',purchase_order_line_id:oa.lines[0].id,...changes});
  fails(await command('/external/dispatches',dispatch({material_from:'supplier'})),'MATERIAL_SOURCE_FROM_ORDER',400);
  fails(await command('/external/dispatches',dispatch({purchase_order_line_id:oa.lines[1].id})),'PURCHASE_ORDER_LINE_MISMATCH',422);
  let d=ok(await command('/external/dispatches',dispatch()),201).item;
  assert.deepEqual([d.material_from,d.purchase_order.number,d.purchase_order.line_no],['supplier',oa.number,1]);
  // Kalite şartları (K-144): fason kaleminde COC istendiği için dönüşte sertifika beklenir; hizmet kaleminde beklenmez.
  assert.equal(d.certificate_expected,true);assert.deepEqual(oa.lines.map(l=>l.certificate_expected),[true,false]);
  // Gönderim varken sipariş iptal edilmez.
  fails(await command(`/purchasing/orders/${a.id}/actions/cancel`,{version:(await orderOf(a.id)).version,reason:'Vazgeçildi'}),'PURCHASE_ORDER_HAS_RECEIPTS',409);
  // Dönüş: kalem karşılanır; hizmet kalemi tamamlanmadan sipariş teslim alınmış olmaz.
  d=ok(await command(`/external/dispatches/${d.id}/actions/receive`,{version:d.version,quantity:'100',received_on:'2026-12-08',certificate_no:'FSN-1'}),201).item;
  oa=await orderOf(a.id);
  assert.deepEqual([oa.status,oa.lines[0].received_quantity,oa.lines[0].dispatched_quantity],['sent','100','100']);
  const receipt=(await get('/external/receipts?status=pending')).data.items.find(x=>x.dispatch.id===d.id);
  ok(await command(`/external/receipts/${receipt.id}/actions/decide-quality`,{version:receipt.version,accepted_quantity:'100',rejected_quantity:'0',note:null}));
  // K-104: GKK kabulü yarı mamul depoda; "Üretime ver" olmadan fason adımı bitmez, sonraki (dış proses) adıma parça gönderilemez.
  assert.equal((await operation(sub.id)).status,'started');
  // Depodaki parça sonraki adımın kullanılabilir adedine girmez: dış prosese gönderilebilir adet 0.
  assert.equal((await get('/external/dispatches/ready')).data.items.find(x=>x.operation.id===coat.id)?.operation.remaining??'0','0');
  fails(await command('/external/dispatches',{operation_id:coat.id,supplier_id:plating.id,quantity:'50',sent_on:'2026-12-09'}),'DISPATCH_QUANTITY_EXCEEDS',409);
  const shelf=ok(await command('/stock/locations',{code:'YM-02',name:'Fason rafı',capacity:'500'}),201).item;
  let lot=ok(await command(`/stock/semi-finished/receipts/${receipt.id}/actions/store`,{location_id:shelf.id,stored_on:'2026-12-08'}),201).item;
  ok(await command(`/stock/semi-finished/${lot.id}/actions/issue`,{version:lot.version,quantity:'100',issued_on:'2026-12-09',...receiver()}));
  assert.equal((await operation(sub.id)).status,'completed');
  // Hizmet kalemi: yalnız hizmet kalemi tamamlanır; bütün kalemler karşılanınca sipariş teslim alındı.
  fails(await command(`/purchasing/orders/${a.id}/actions/complete-service`,{version:oa.version,line_id:oa.lines[0].id}),'INVALID_LINE',422);
  const done=ok(await command(`/purchasing/orders/${a.id}/actions/complete-service`,{version:oa.version,line_id:oa.lines[1].id}));
  assert.equal(done.status,'received');
  fails(await command(`/purchasing/orders/${a.id}/actions/complete-service`,{version:done.version,line_id:oa.lines[1].id}),'PURCHASE_ORDER_STATUS_INVALID',409);
  // Dış proses kalemi: malzeme kaynağı dış proseste 'tedarikçi' olamaz; tedarikçi ve kalem adedi denetlenir.
  const coatBody=(changes={})=>({operation_id:coat.id,supplier_id:plating.id,quantity:'50',sent_on:'2026-12-09',expected_return_on:'2026-12-15',purchase_order_line_id:ob.lines[0].id,...changes});
  fails(await command('/external/dispatches',{...coatBody({purchase_order_line_id:null}),material_from:'supplier'}),'INVALID_MATERIAL_SOURCE',422);
  fails(await command('/external/dispatches',coatBody({supplier_id:maker.id})),'PURCHASE_ORDER_SUPPLIER_MISMATCH',422);
  fails(await command('/external/dispatches',coatBody({quantity:'60'})),'PURCHASE_ORDER_LINE_EXCEEDED',409);
  // Siparişsiz gönderim de olur (parçayı alıp doğrudan dış prosese göndermek).
  ok(await command('/external/dispatches',coatBody({purchase_order_line_id:null,quantity:'50'})),201);
  let c=ok(await command('/external/dispatches',coatBody()),201).item;
  assert.equal(c.material_from,'ours');
  ok(await command(`/external/dispatches/${c.id}/actions/receive`,{version:c.version,quantity:'50',received_on:'2026-12-12'}),201);
  ob=await orderOf(b.id);
  assert.deepEqual([ob.status,ob.lines[0].received_quantity],['received','50']);
  // Gerçekleşen fiyat fason / dış proses kalemine de yazılır.
  ok(await command(`/purchasing/orders/${b.id}/actions/set-prices`,{version:ob.version,currency:'TRY',lines:[{id:ob.lines[0].id,unit_price:'3.5'}]}));
  assert.equal((await orderOf(b.id)).total,'175.00');
  const audit=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='purchasing.orders' AND entity_id IN (:ids) ORDER BY id`,{ids:[a.id,b.id]})).map(x=>x.action);
  for(const action of ['purchasing.order.service-completed','purchasing.order.received','purchasing.order.prices-set']) assert.ok(audit.includes(action),action);
  assert.ok(last);
 });

 // Hazır parça (K-111, 2. aşama): kalem "Parça siparişi" adımına bağlanır; gelen parça Dış proses ekranında kaydedilir (gönderim yok), GKK → yarı mamul depo →
 // "Üretime ver". Depodaki parça verilmeden Girdi kontrol başlamaz ve Parça siparişi adımı bitmez (K-104); hepsi verilince adım kendiliğinden biter.
 await t.test('Ready-made parts: ordered against the part order step, received through GKK and the semi-finished store; step completes only after issue',async()=>{
  const all=await types(), partOrder=all.find(x=>x.code==='part_order'), incoming=all.find(x=>x.code==='incoming_inspection'), final=all.find(x=>x.name==='Son kontrol');
  const {wo,ops:[partStep,inspect]}=await workOrder('PRT-900','Burç',[{execution:'purchase',operation_type_id:partOrder.id},{execution:'purchase',operation_type_id:incoming.id},
   {execution:'in_house',operation_type_id:final.id,characteristics:[{balloon_no:'1',kind:'attribute',description:'Genel görünüş'}]}]);
  let seller=ok(await command('/purchasing/suppliers',{party:{legal_name:'Parça Ticaret Ltd. Şti.'}}),201).item;
  seller=ok(await command(`/purchasing/suppliers/${seller.id}/actions/set-approval`,{version:seller.version,status:'approved',valid_until:null})).item;
  // Seçenekler: hazır parça adımı "part" türüyle gelir; başka adıma hazır parça kalemi bağlanmaz.
  assert.deepEqual((await get('/purchasing/orders/step-options?q=PRT-900')).data.items.map(x=>[x.id,x.kind]),[[partStep.id,'part']]);
  fails(await command('/purchasing/orders',{supplier_id:seller.id,currency:'TRY',lines:[{kind:'part',operation_id:inspect.id,quantity:'100'}]}),'INVALID_OPERATION',422);
  // Sipariş yokken hazır parça adımı gönderilecekler listesinde görünmez.
  assert.ok(!(await get('/external/dispatches/ready')).data.items.some(x=>x.operation.id===partStep.id));
  const created=ok(await command('/purchasing/orders',{supplier_id:seller.id,currency:'TRY',lines:[{kind:'part',operation_id:partStep.id,quantity:'100'}]}),201);
  let o=await sendOrder(created.id);
  assert.deepEqual([o.lines[0].kind,o.lines[0].description,o.lines[0].work_order.number],['part','PRT-900 Burç',wo.number]);
  const ready=(await get('/external/dispatches/ready')).data.items.find(x=>x.operation.id===partStep.id);
  assert.deepEqual([ready.operation.execution,ready.operation.remaining,ready.purchase_order_lines.map(x=>[x.id,x.material_from])],['part','100',[[o.lines[0].id,'supplier']]]);
  // Gelen parça kaydı: malzeme her zaman tedarikçiden; "bizden" reddedilir.
  const body={operation_id:partStep.id,supplier_id:seller.id,quantity:'100',sent_on:'2026-12-02',expected_return_on:'2026-12-10'};
  fails(await command('/external/dispatches',{...body,material_from:'ours'}),'INVALID_MATERIAL_SOURCE',422);
  let d=ok(await command('/external/dispatches',{...body,purchase_order_line_id:o.lines[0].id}),201).item;
  assert.deepEqual([d.material_from,d.operation.execution,d.purchase_order.number],['supplier','purchase',o.number]);
  // Adım ofisten yürür: tablet işleyemez.
  let step=await operation(partStep.id);
  assert.deepEqual([step.status,step.office_external],['started',true]);
  fails(await command(`/production/shop-floor/operations/${partStep.id}/actions/complete`,inspector),'EXTERNAL_FROM_OFFICE',409);
  d=ok(await command(`/external/dispatches/${d.id}/actions/receive`,{version:d.version,quantity:'100',received_on:'2026-12-08',certificate_no:'MTR-9'}),201).item;
  assert.equal((await orderOf(o.id)).status,'received');
  const receipt=(await get('/external/receipts?status=pending')).data.items.find(x=>x.dispatch.id===d.id);
  ok(await command(`/external/receipts/${receipt.id}/actions/decide-quality`,{version:receipt.version,accepted_quantity:'98',rejected_quantity:'2',note:'Çapak'}));
  // K-104: kabul edilen 98 parça depoda; Girdi kontrol başlayamaz, Parça siparişi adımı bitmez.
  let next=await operation(inspect.id);
  assert.deepEqual([(await operation(partStep.id)).status,next.held_in_stock],['started','98']);
  fails(await command(`/production/shop-floor/operations/${inspect.id}/actions/start`,inspector),'PREVIOUS_STEP_NOT_COMPLETED',409);
  const shelf=ok(await command('/stock/locations',{code:'HP-01',name:'Hazır parça rafı',capacity:'500'}),201).item;
  let lot=ok(await command(`/stock/semi-finished/receipts/${receipt.id}/actions/store`,{location_id:shelf.id,stored_on:'2026-12-08'}),201).item;
  assert.equal(lot.next_step?.name??(await get('/stock/semi-finished')).data.items.find(x=>x.id===lot.id)?.next_step?.name,'Girdi kontrol');
  // Ret UYG'si kapanınca bile depodaki parça verilmeden adım bitmez.
  const report=(await get('/quality/nonconformances?status=open')).data.items.find(x=>x.work_order?.id===wo.id||x.work_order_id===wo.id)??(await get('/quality/nonconformances?status=open')).data.items[0];
  ok(await command(`/production/shop-floor/nonconformances/${report.id}/actions/disposition`,{...inspector,disposition:'scrap',note:'Hurda'}));
  assert.equal((await operation(partStep.id)).status,'started');
  ok(await command(`/stock/semi-finished/${lot.id}/actions/issue`,{version:lot.version,quantity:'98',issued_on:'2026-12-09',...receiver()}));
  step=await operation(partStep.id);next=await operation(inspect.id);
  assert.deepEqual([step.status,next.available,next.held_in_stock],['completed','98','0']);
  ok(await command(`/production/shop-floor/operations/${inspect.id}/actions/start`,inspector));
 });
});
