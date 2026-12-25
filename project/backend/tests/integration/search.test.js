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
import { buildMachinesRouter } from '../../src/modules/machines/index.js';
import { buildSearchRouter } from '../../src/modules/search/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Geçerli IBAN (uydurma).
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Genel arama (K-135): bütün kayıt türleri, Türkçe harf, çok kelime, sıra, izin süzgeci.
test('Search: every record type, Turkish letters, several words, order, permission filter: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Search-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'search-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='search-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter(deps),stockRouter:buildStockRouter({...deps,secret}),machinesRouter:buildMachinesRouter(deps),searchRouter:buildSearchRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('search-admin@example.test',adminPassword);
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
 let customer, deburring, shipping, me, operator, quality, today, wo;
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


 const search=async(q,as=cookie)=>{const d=ok(await get('/search/search?q='+encodeURIComponent(q),as));assert.deepEqual(d.failed,[]);return d.groups;};
 const found=async(q,as)=>Object.fromEntries((await search(q,as)).map(g=>[g.type,g.items.map(x=>x.title)]));
 const only=async(q,type)=>{const g=(await search(q)).find(x=>x.type===type);assert.ok(g,type+' yok: '+q);return g.items[0];};

 await t.test('Setup: one record of each kind',async()=>{
  me=(await get('/auth/me')).data.user;
  today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  customer=ok(await command('/sales/customers',{code_prefix:'TST',party:{legal_name:'Test Savunma A.Ş.',tax_id:'2222222222',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const titles=(await get('/users/job-titles')).data.items, title=name=>titles.find(x=>x.name===name).id, types=(await get('/settings/operation-types')).data.items;
  operator={...ok(await command('/users/staff',{full_name:'Operatör Örnek',employee_no:'P-01',job_title_id:title('Tesviye operatörü'),user_id:null}),201).item,key:'op'};
  quality={...ok(await command('/users/staff',{full_name:'Kalite Örnek',employee_no:'K-01',job_title_id:title('Kalite mühendisi'),user_id:me.id}),201).item,key:'qc'};
  for(const x of [operator,quality]) {ok(await command(`/users/staff/${x.id}/actions/set-pin`,{pin:'739142'}));ok(await shop('/pin',{staff_id:x.id,pin:'739142',new_pin:PIN[x.key]}));}
  deburring=types.find(x=>x.code==='deburring');shipping=types.find(x=>x.code==='shipping');


  assert.deepEqual(await search('hiçbir şey'),[]);
  wo=await workOrder('PRT-ÇİFT-1','10');
  ok(await shop(`/operations/${wo.step}/actions/start`,who(operator)));ok(await record(wo,'8',{nonconforming_quantity:'2',nonconformance_description:'Çap büyük'}));
  for(const e of (await operation(wo.step)).entries) ok(await shop(`/entries/${e.id}/actions/check`,who(quality)));
  await prepare(wo,'5');
  ok(await command('/stock/items',{code:'HM-1',name:'Alüminyum Çubuk',kind:'raw_material',material_grade:'AL 7075'}),201);
  const item=(await get('/stock/items')).data.items[0];
  ok(await command('/stock/lots',{item_id:item.id,lot_no:'LOT-55',heat_no:'HEAT-9',received_on:today,quantity:'5',certificate_no:'S-1'}),201);
  ok(await command('/stock/instruments',{code:'MKR-1',name:'Dış Çap Mikrometresi',serial_no:'SN-77'}),201);
  ok(await command('/purchasing/suppliers',{party:{legal_name:'Işıl İşlem Ltd.'},process_type_ids:[]}),201);
 });

 await t.test('Finds by number, part, customer, PO, lot; the same number comes first; opens with the id of the record',async()=>{
  const number=wo.number, byNumber=await search(number);
  assert.deepEqual([byNumber[0].type,byNumber[0].items[0].id,byNumber[0].items[0].title],['work_order',wo.id,number]);
  assert.equal((await search(number.slice(0,-4)))[0].type,'order');
  assert.equal(ok(await get('/production/work-orders/'+byNumber[0].items[0].id)).item.number,number);
  const part=await found('prt-cift');
  for(const type of ['work_order','part','order','quote','shipment','nonconformance']) assert.equal(part[type]?.length,1,type);
  assert.match((await only('prt-cift','part')).title,/^PRT-ÇİFT-1$/);
  const customer=await found('TEST SAVUNMA');for(const type of ['customer','order','quote','work_order']) assert.ok(customer[type],type);
  assert.equal((await only('po-','order')).text.includes('PO-'),true);
  assert.equal((await only('heat-9','stock_lot')).text,'HM-1 Alüminyum Çubuk · lot LOT-55');
  assert.equal((await only('sn-77','instrument')).title,'MKR-1');
  assert.equal((await only('isil islem','supplier')).text,'Işıl İşlem Ltd.');assert.equal((await only('IŞIL','supplier')).text,'Işıl İşlem Ltd.');
 });

 await t.test('Several words must all match; special characters are plain text; tax number is not searched',async()=>{
  assert.ok((await found('savunma prt-cift')).work_order);assert.deepEqual(await search('savunma yok-boyle'),[]);
  for(const q of ['%%','__',"' OR 1=1 --",'\\\\','2222222222']) assert.deepEqual(await search(q),[],q);
  assert.deepEqual(await search('a'),[]);fails(await get('/search/search?q='+'x'.repeat(101)),'INVALID_FILTER',400);fails(await get('/search/search?q=ab&x=1'),'INVALID_FILTER',400);
 });

 await t.test('Only record types the person may open; no session no search; unreleased documents stay hidden',async()=>{
  const reader=await userWith('wo_only',['production.work-orders.read']);
  assert.deepEqual(Object.keys(await found('prt-cift',reader.cookie)),['work_order']);
  assert.deepEqual(await search('test savunma',(await userWith('nobody',['users.staff.read'])).cookie),[]);
  fails(await get('/search/search?q=prt',null),'SESSION_REQUIRED',401);
  const documents=await userWith('doc_reader',['quality.documents.read']);
  await rows(`INSERT INTO quality.documents (code,title,category,created_by) VALUES ('PR-99','Gizli taslak','procedure',CAST(:id AS bigint)) RETURNING id`,{id:me.id});
  assert.ok((await found('PR-99')).document);assert.deepEqual(await search('PR-99',documents.cookie),[]);
 });

 await t.test('More than six results are cut and marked',async()=>{
  for(let i=0;i<7;i++) ok(await command('/stock/items',{code:'UC-'+i,name:'Kesici uç '+i,kind:'cutting_tool'}),201);
  const [group]=await search('kesici');assert.deepEqual([group.type,group.items.length,group.more],['stock_item',6,true]);
 });
});
