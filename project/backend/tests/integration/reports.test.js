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
import { buildReportsRouter } from '../../src/modules/reports/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Raporlar (K-137): dönem, yetki, kişi dökümü izni, sayılar ve YGG / kalite hedefi / tedarikçi değerlendirmesiyle aynı sonuç.
test('Standard reports: period, permissions, figures equal YGG, objectives and evaluations: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Report-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'report-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='report-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter(deps),stockRouter:buildStockRouter({...deps,secret}),reportsRouter:buildReportsRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('report-admin@example.test',adminPassword);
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
 let customer, deburring, shipping, me, operator, quality, reader, manager, outsider, year, today;
 const PIN={op:'482619',qc:'593718'}, who=(x,extra={})=>({staff_id:x.id,pin:PIN[x.key],...extra});
 const shop=(path,body)=>command('/production/shop-floor'+path,body);
 const operation=async id=>ok(await get('/production/shop-floor/operations/'+id)).item;
 // Tesviye + sevkiyat adımlı, üretime açılmış iş emri.
 async function workOrder(partNo,quantity,{revision='A',release=true}={}) {
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:partNo,description:'Burç',drawing_revision:revision,quantity,unit_price:'5'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-'+created.id}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-'+created.id,order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,freight_by:null,payment_terms:null,notes:null,
   lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity,due_date:null,lot_no:'KF-'+created.id,material_grade:'AL 7075',material_size:null,processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  const wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order, planOf=async()=>(await get(`/production/work-orders/${wo.id}/plan`)).data.item, plan=await planOf();
  const base={execution:'in_house',machine_group_id:null,machine_id:null,process_type_id:null,description:null,document_no:null,planned_quantity:null,notes:null,sheet:null,first_piece_waived:false,first_articles_join:false,characteristics:[]};
  ok(await command(`/production/work-orders/${wo.id}/actions/update-plan`,{version:plan.version,first_article_required:false,measurement_ratio:null,cam_revision:null,cam_archive:null,
   design_archive:null,planned_start_date:null,target_date:null,project_manager_id:null,production_manager_id:null,quality_manager_id:null,planning_engineer_id:null,
   operations:[{...base,operation_type_id:deburring.id},{...base,operation_type_id:shipping.id}]}));
  if(release) ok(await command(`/production/work-orders/${wo.id}/actions/release`,{version:(await planOf()).version,material_ready:true}));
  return {...wo,order_id:order.id,step:(await planOf()).operations[0].id,shipStep:(await planOf()).operations[1].id};
 }
 const record=(wo,good,extra={})=>shop(`/operations/${wo.step}/actions/record`,who(operator,{good_quantity:good,...extra}));
 async function make(wo,good,extra) {
  ok(await shop(`/operations/${wo.step}/actions/start`,who(operator)));ok(await record(wo,good,extra));
  for(const e of (await operation(wo.step)).entries.filter(x=>x.check_status==='pending')) ok(await shop(`/entries/${e.id}/actions/check`,who(quality)));
 }
 async function prepare(wo,quantity) {
  const s=ok(await command('/sales/shipments',{work_order_id:wo.id,quantity}),201).item;
  return ok(await command(`/sales/shipments/${s.id}/actions/approve`,{version:s.version})).item;
 }
 const ship=(s,options)=>command(`/sales/shipments/${s.id}/actions/ship`,{version:s.version,shipped_on:today,waybill_no:'IRS-1',carrier:null},options);

 const report=async(key,{from=today,to=today,as=cookie}={})=>get(`/reports/standard/${key}?from=${from}&to=${to}`,as);
 const read=async(key,options)=>ok(await report(key,options));
 const shift=(day,n)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};

 await t.test('Migration, permissions and setup',async()=>{
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  me=(await get('/auth/me')).data.user;
  for(const code of ['reports.standard.read','reports.production-people.read']) assert.ok(me.permissions.includes(code),code);
  today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});year=Number(today.slice(0,4));
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id, types=(await get('/settings/operation-types')).data.items;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title('Tesviye operatörü'),user_id:null}),201).item,key:'op'};
  quality={...ok(await command('/users/staff',{full_name:'Kalite Örnek',employee_no:'K-01',job_title_id:title('Kalite mühendisi'),user_id:me.id}),201).item,key:'qc'};
  for(const x of [operator,quality]) {ok(await command(`/users/staff/${x.id}/actions/set-pin`,{pin:'739142'}));ok(await shop('/pin',{staff_id:x.id,pin:'739142',new_pin:PIN[x.key]}));}
  deburring=types.find(x=>x.code==='deburring');shipping=types.find(x=>x.code==='shipping');
  reader=await userWith('report_reader',['reports.standard.read']);
  manager=await userWith('report_manager',['reports.standard.read','reports.production-people.read']);
  outsider=await userWith('report_outsider',['reports.production-people.read']);
 });

 await t.test('Access and period: one permission opens all five, bad periods are refused, empty period has no rate',async()=>{
  assert.equal((await request('/reports/standard/delivery?from=2026-01-01&to=2026-01-31')).res.status,401);
  for(const key of ['delivery','production','quality','suppliers','stock']) {
   ok(await report(key,{as:reader.cookie}));fails(await report(key,{as:outsider.cookie}),'FORBIDDEN',403);
  }
  fails(await get('/reports/standard/unknown?from=2026-01-01&to=2026-01-31'),'NOT_FOUND',404);fails(await get('/reports/standard/constructor?from=2026-01-01&to=2026-01-31'),'NOT_FOUND',404);
  for(const query of ['','?from=2026-01-01','?from=2026-02-30&to=2026-03-01','?from=2026-02-02&to=2026-02-01','?from=2026-01-01&to=x']) fails(await get('/reports/standard/stock'+query),'INVALID_REPORT_PERIOD',400);
  fails(await get('/reports/standard/stock?from=2020-01-01&to=2026-01-01'),'REPORT_PERIOD_TOO_LONG',400);
  fails(await get('/reports/standard/stock?from=2026-01-01&to=2026-01-02&x=1'),'INVALID_FILTER',400);
  const empty=await read('delivery');assert.deepEqual([empty.summary.shipped,empty.summary.on_time_rate,empty.tables.shipments],[0,null,{rows:[],truncated:false}]);
  assert.equal((await read('quality')).summary.defect_rate,null);
 });

 let first,open;
 await t.test('Delivery: on time, late, partial shipment stays open, return counts as still owed',async()=>{
  const partial=await workOrder('PRT-1','10');await make(partial,'8',{nonconforming_quantity:'2',nonconformance_description:'Çap büyük'});
  first=await prepare(partial,'5');ok(await ship(first));
  const late=await workOrder('PRT-2','10');await make(late,'10');
  await rows(`UPDATE sales.orders SET due_date=CAST(:d AS date)-3 WHERE id=:id RETURNING id`,{d:today,id:late.order_id});
  ok(await shop(`/operations/${late.step}/actions/complete`,who(operator)));ok(await ship(await prepare(late,'10')));
  open=await workOrder('PRT-3','4');await rows(`UPDATE sales.orders SET due_date=CAST(:d AS date)-2 WHERE id=:id RETURNING id`,{d:today,id:open.order_id});
  let r=await read('delivery');
  assert.deepEqual(r.summary,{shipped:2,on_time:1,late:1,no_due_date:0,on_time_rate:'50',overdue_now:1,waiting_now:0});
  assert.deepEqual(r.tables.shipments.rows.map(x=>[x.part_no,x.quantity,x.result,x.days_late]),[['PRT-1','5','on_time',null],['PRT-2','10','late',3]]);
  assert.deepEqual(r.tables.open_lines.rows.map(x=>[x.part_no,x.remaining,x.days_late,x.work_order]),[['PRT-3','4',2,open.number]]);
  assert.deepEqual(r.tables.customers.rows.map(x=>[x.customer_code,x.shipped,x.on_time_rate]),[[customer.code,2,'50']]);
  // Termini dönem sonundan sonra olan kalem ancak dönem uzayınca görünür: 10 siparişten 5 gitti.
  const future=(await read('delivery',{from:'2031-01-01',to:'2031-12-31'}));
  assert.deepEqual([future.summary.shipped,future.summary.waiting_now],[0,1]);
  assert.deepEqual(future.tables.open_lines.rows.map(x=>[x.part_no,x.shipped_quantity,x.remaining]),[['PRT-3','0','4'],['PRT-1','5','5']]);
  ok(await command('/sales/returns',{shipment_id:first.id,quantity:'3',reason:'Çizik',customer_reference:null}),201);
  assert.equal((await read('delivery',{from:'2031-01-01',to:'2031-12-31'})).tables.open_lines.rows[1].remaining,'8');
  assert.equal((await read('delivery',{from:shift(today,-9),to:shift(today,-1)})).summary.shipped,0);
 });

 await t.test('Production: each part counted once, people only with their own permission',async()=>{
  const r=await read('production',{as:manager.cookie}), hidden=await read('production',{as:reader.cookie});
  assert.deepEqual(r.summary,{work_orders:2,processed:'20',nonconforming:'2',completed:1,completed_quantity:'10'});
  assert.deepEqual(r.tables.work_orders.rows.map(x=>[x.part_no,x.quantity,x.processed,x.nonconforming]),[['PRT-1','10','10','2'],['PRT-2','10','10','0']]);
  assert.deepEqual(r.tables.people.rows,[{person:'Operatör Örnek',work_orders:2,entries:2,good:'18',nonconforming:'2',nonconforming_rate:'10'}]);
  assert.equal('people' in hidden.tables,false);assert.ok(!JSON.stringify(hidden).includes('Operatör Örnek'));
  assert.deepEqual(hidden.summary,r.summary);
 });

 await t.test('Quality: figures equal the management review and the quality objectives',async()=>{
  const r=await read('quality',{from:year+'-01-01',to:year+'-12-31'});
  assert.deepEqual([r.summary.nonconformances,r.summary.nonconforming_quantity,r.summary.defect_rate,r.summary.returns,r.summary.returned_quantity,r.summary.return_rate],[1,'2','10',1,'3','20']);
  for(const [metric,target,value] of [['defect_rate','5',r.summary.defect_rate],['return_rate','1',r.summary.return_rate],['on_time_delivery','95',(await read('delivery',{from:year+'-01-01',to:year+'-12-31'})).summary.on_time_rate]]) {
   const o=ok(await command('/quality/objectives',{period_year:year,metric,title:metric,target,owner_staff_id:quality.id,notes:null}),201).item;
   assert.equal(ok(await get('/quality/objectives/'+o.id)).item.result.value,value,metric);
  }
  const {computeFigures}=await import('../../src/modules/quality/management-reviews.js');
  const ygg=await db.transaction(x=>computeFigures(x,{periodFrom:year+'-01-01',periodTo:year+'-12-31'})), delivery=await read('delivery',{from:year+'-01-01',to:year+'-12-31'});
  assert.deepEqual([ygg.delivery.shipped,ygg.delivery.on_time,ygg.delivery.late,Number(ygg.delivery.on_time_rate)],[delivery.summary.shipped,delivery.summary.on_time,delivery.summary.late,Number(delivery.summary.on_time_rate)]);
  assert.deepEqual(r.tables.sources.rows,[{key:'production',count:1}]);
  assert.deepEqual(r.tables.parts.rows,[{part_no:'PRT-1',count:1,quantity:'2'}]);
  assert.deepEqual([r.tables.nonconformances.rows[0].description,r.tables.returns.rows[0].shipment],['Çap büyük',first.number]);
 });

 await t.test('Stock and suppliers: opening + movements = closing, last day is included, rates equal the yearly evaluation',async()=>{
  const supplier=ok(await command('/purchasing/suppliers',{party:{legal_name:'Metal A.Ş.'}}),201).item;
  const item=ok(await command('/stock/items',{code:null,name:'AL 7075 çubuk',kind:'raw_material',material_grade:'AL 7075',dimensions:null,min_quantity:'50',notes:null}),201).item;
  // Beklenen günü iki gün geçmiş talebe bağlı mal kabul: hem değerlendirmede hem raporda geç sayılır.
  const [{id:request}]=await rows(`INSERT INTO purchasing.requests(number,item_id,quantity,source,expected_on) VALUES('ST-${year}-9001',:item,40,'auto',CAST(:d AS date)-2) RETURNING id`,{item:item.id,d:today});
  const [{id:lot}]=await rows(`INSERT INTO stock.lots(item_id,gkk_number,lot_no,supplier_id,received_on,received_quantity,status,decided_at,decided_by,decided_by_staff_id,certificate_no,purchase_request_id) VALUES(:item,'GKK-${year}-9001','L1',:supplier,CAST(:d AS date),40,'released',now(),:me,:staff,'SRT-1',:request) RETURNING id`,{item:item.id,supplier:supplier.id,d:today,me:me.id,staff:quality.id,request});
  const move=(kind,quantity,days,reason=null)=>rows(`INSERT INTO stock.movements(created_at,created_by,lot_id,item_id,kind,quantity,reason) VALUES(now()-make_interval(days=>:days),:me,:lot,:item,:kind,:quantity,:reason) RETURNING id`,{me:me.id,lot,item:item.id,kind,quantity,days,reason});
  await move('receipt',30,10);await move('adjustment',10,0,'Sayım');await move('adjustment',-2.5,0,'Sayım');
  const row=(await read('stock')).tables.items.rows.find(x=>x.code===item.code);
  assert.deepEqual([row.opening,row.received,row.adjusted,row.closing,row.min_quantity,row.unit],['30','0','7.5','37.5','50','adet']);
  const before=(await read('stock',{from:shift(today,-12),to:shift(today,-5)})).tables.items.rows.find(x=>x.code===item.code);
  assert.deepEqual([before.opening,before.received,before.closing],['0','30','30']);
  assert.ok(!/price|cost|currency/.test(JSON.stringify(await read('stock'))));
  const r=await read('suppliers');
  assert.deepEqual(r.tables.suppliers.rows.map(x=>[x.supplier,x.material_receipts,x.decided_quantity,x.quality_rate,x.delivery_rate,x.approval]),[['Metal A.Ş.',1,'40','100','0','not_approved']]);
  assert.deepEqual(r.tables.late.rows.map(x=>[x.kind,x.number,x.expected_on,x.days_late]),[['material',`GKK-${year}-9001`,shift(today,-2),2]]);
  assert.deepEqual(r.summary,{suppliers:1,receipts:1,on_time:0,late:1,pending_quality:0});
  const yearly=ok(await get(`/purchasing/evaluations/metrics?supplier_id=${supplier.id}&year=${year}`)), row2=r.tables.suppliers.rows[0];
  assert.deepEqual([yearly.delivery.rate,yearly.quality.rate].map(Number),[row2.delivery_rate,row2.quality_rate].map(Number));
  assert.equal((await read('suppliers',{from:shift(today,-9),to:shift(today,-1)})).tables.suppliers.rows.length,0);
 });
});
