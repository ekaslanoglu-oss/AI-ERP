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
// Satın alma siparişi (K-099; admasol-erp-mes aktarımı Adım 21): taslak → onay → gönderim → mal kabul → teslim alındı; iptal; talep bağı; fiyat görünürlüğü.
test('Purchase orders: draft, approval, sending, receipts against lines, cancellation: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Purchase-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'po-admin@example.test',fullName:'Satın Alma Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='po-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),purchasingRouter:buildPurchasingRouter(deps),
  externalRouter:buildExternalRouter(deps),stockRouter:buildStockRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('po-admin@example.test',adminPassword);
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
 const orderOf=async id=>(await get('/purchasing/orders/'+id)).data.item;
 const requestOf=async id=>(await get('/purchasing/requests/'+id)).data.item;
 // Taslak gövdesi: siparişin mevcut hâlinden (güncelleme için).
 const draftBody=(o,changes={})=>({version:o.version,supplier_id:o.supplier.id,currency:o.currency,supplier_reference:o.supplier_reference,expected_on:o.expected_on,
  payment_terms:o.payment_terms,delivery_terms:o.delivery_terms,notes:o.notes,
  lines:o.lines.map(l=>({item_id:l.item.id,request_id:l.request?.id??null,quantity:l.quantity,unit_price:l.unit_price,expected_on:l.expected_on,notes:l.notes})),...changes});
 // Sipariş dışı talep: çıkış isteği olmadan (depodan aktarılmış gibi) SQL ile açılır.
 let requestNo=0;
 async function purchaseRequest(itemId,quantity) {
  const [row]=await rows(`INSERT INTO purchasing.requests(number,item_id,quantity,source) VALUES(:number,CAST(:itemId AS bigint),CAST(:quantity AS numeric),'transfer') RETURNING id::text AS id`,
   {number:`ST-2026-${String(900+(++requestNo)).padStart(4,'0')}`,itemId,quantity});
  return row.id;
 }
 let bar, plate, supplier, other, prBar, order;

 await t.test('Migration: tables, lot link and permissions',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['purchasing.orders.read','purchasing.orders.create','purchasing.orders.approve']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema='purchasing'`)).map(r=>r.name).sort();
  for(const name of ['order_lines','orders','requests','supplier_process_types','suppliers']) assert.ok(tables.includes(name),name);
  assert.equal((await rows(`SELECT 1 FROM information_schema.columns WHERE table_schema='stock' AND table_name='lots' AND column_name='purchase_order_line_id'`)).length,1);
  fails(await get('/purchasing/goods-receipts'),'NOT_IMPLEMENTED',501);
  // foundation.json en son migration'ı ve yeni tabloları gösterir (health/ready eksik migration'ı fark eder).
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['purchasing.orders','purchasing.order_lines']) assert.ok(foundation.tables.includes(table),table);
 });

 await t.test('Draft: validation, request link checks, totals and idempotent replay',async()=>{
  bar=ok(await command('/stock/items',{code:'HM-AL7075-30',name:'Al 7075 çubuk',kind:'raw_material',material_grade:'AL 7075-T6',dimensions:'Ø30 x 3000 mm'}),201).item;
  plate=ok(await command('/stock/items',{code:'HM-AL6061-L10',name:'Al 6061 levha',kind:'raw_material',dimensions:'10 x 1000 x 2000 mm'}),201).item;
  supplier=ok(await command('/purchasing/suppliers',{party:{legal_name:'Metal Tedarik A.Ş.'}}),201).item;
  other=ok(await command('/purchasing/suppliers',{party:{legal_name:'Başka Metal Ltd.'}}),201).item;
  prBar=await purchaseRequest(bar.id,'40');
  const lines=[{item_id:bar.id,request_id:prBar,quantity:'40',unit_price:'312.5',expected_on:'2026-12-20',notes:null},{item_id:plate.id,quantity:'3',unit_price:'1450.333'}];
  const body={supplier_id:supplier.id,currency:'EUR',supplier_reference:'TKL-77',expected_on:'2026-12-18',payment_terms:'30 gün',delivery_terms:'Fabrika teslim',notes:null,lines};
  fails(await command('/purchasing/orders',{...body,lines:[]}),'LINES_REQUIRED',400);
  fails(await command('/purchasing/orders',{...body,currency:'GBP'}),'INVALID_CURRENCY',400);
  fails(await command('/purchasing/orders',{...body,lines:[lines[0],{...lines[0]}]}),'DUPLICATE_PURCHASE_REQUEST',400);
  fails(await command('/purchasing/orders',{...body,lines:[{...lines[0],quantity:'0'}]}),'INVALID_QUANTITY',400);
  fails(await command('/purchasing/orders',{...body,lines:[{...lines[0],unit_price:'-1'}]}),'INVALID_PRICE',400);
  fails(await command('/purchasing/orders',{...body,lines:[{...lines[0],item_id:plate.id}]}),'PURCHASE_REQUEST_MISMATCH',422);
  fails(await command('/purchasing/orders',{...body,extra:1}),'UNKNOWN_FIELD',400);
  const key=randomUUID();
  const created=ok(await command('/purchasing/orders',body,{key}),201);
  assert.match(created.number,/^SAS-\d{4}-0001$/);
  // Aynı anahtarla tekrar: aynı yanıt, ikinci sipariş açılmaz.
  assert.deepEqual(ok(await command('/purchasing/orders',body,{key}),201),created);
  assert.equal((await rows('SELECT count(*)::int AS n FROM purchasing.orders'))[0].n,1);
  order=await orderOf(created.id);
  assert.deepEqual([order.status,order.currency,order.line_count,order.total,order.receipt],['draft','EUR',2,'16851.00','none']);
  assert.deepEqual(order.lines.map(l=>[l.line_no,l.quantity,l.unit_price,l.line_total,l.remaining]),[[1,'40','312.5','12500.00','40'],[2,'3','1450.333','4351.00','3']]);
  assert.equal(order.lines[0].request.id,prBar);
  // Talep başka bir etkin siparişe bağlanamaz; hızlı sipariş ve iptal sipariş üzerinden yürür.
  fails(await command('/purchasing/orders',{...body,lines:[lines[0]]}),'PURCHASE_REQUEST_ON_ORDER',409);
  const pr=await requestOf(prBar);
  assert.deepEqual(pr.purchase_order,{id:order.id,number:order.number,status:'draft'});
  fails(await command(`/purchasing/requests/${prBar}/actions/order`,{version:pr.version,supplier_id:supplier.id,ordered_on:'2026-12-07'}),'PURCHASE_REQUEST_ON_ORDER',409);
  fails(await command(`/purchasing/requests/${prBar}/actions/cancel`,{version:pr.version,reason:'Gerek kalmadı'}),'PURCHASE_REQUEST_ON_ORDER',409);
  // Taslak siparişteki talebe kalemsiz mal kabul yapılmaz (lot açılmaz).
  fails(await command('/stock/lots',{item_id:bar.id,lot_no:'L-DRAFT',received_on:'2026-12-08',quantity:'1',purchase_request_id:prBar}),'PURCHASE_ORDER_LINE_REQUIRED',409);
  assert.equal((await rows('SELECT count(*)::int AS n FROM stock.lots'))[0].n,0);
  const audit=await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='purchasing.orders' AND entity_id=:id`,{id:order.id});
  assert.deepEqual(audit.map(a=>a.action),['purchasing.order.created']);
  assert.equal(audit[0].after.lines.length,2);
 });

 await t.test('Approval needs an approved supplier; approved orders are frozen until returned to draft',async()=>{
  fails(await command(`/purchasing/orders/${order.id}/actions/approve`,{version:order.version}),'SUPPLIER_NOT_APPROVED',422);
  supplier=ok(await command(`/purchasing/suppliers/${supplier.id}/actions/set-approval`,{version:supplier.version,status:'approved'})).item;
  fails(await command(`/purchasing/orders/${order.id}/actions/approve`,{version:order.version+1}),'VERSION_CONFLICT',409);
  ok(await command(`/purchasing/orders/${order.id}/actions/approve`,{version:order.version}));
  order=await orderOf(order.id);
  assert.equal(order.status,'approved');assert.ok(order.approved_at);assert.equal(order.approved_by,'Satın Alma Yöneticisi');
  fails(await command(`/purchasing/orders/${order.id}/actions/update`,draftBody(order)),'PURCHASE_ORDER_STATUS_INVALID',409);
  ok(await command(`/purchasing/orders/${order.id}/actions/return-to-draft`,{version:order.version}));
  order=await orderOf(order.id);
  assert.deepEqual([order.status,order.approved_at],['draft',null]);
  // Taslakta kalem değişir: levha adedi 2'ye iner.
  const lines=draftBody(order).lines;lines[1].quantity='2';
  ok(await command(`/purchasing/orders/${order.id}/actions/update`,draftBody(order,{lines})));
  order=await orderOf(order.id);
  assert.deepEqual([order.total,order.lines[1].quantity,order.lines[0].request.id],['15400.67','2',prBar]);
  ok(await command(`/purchasing/orders/${order.id}/actions/approve`,{version:order.version}));
  order=await orderOf(order.id);
 });

 await t.test('Sending: order date, request becomes ordered with the SAS number',async()=>{
  // Gönderilmemiş siparişin kalemi mal kabulde görünmez.
  assert.equal((await get('/purchasing/orders/receivable-lines?item_id='+bar.id)).data.items.length,0);
  fails(await command(`/purchasing/orders/${order.id}/actions/send`,{version:order.version,ordered_on:'2026-12-19'}),'INVALID_DATE',422);
  fails(await command(`/purchasing/orders/${order.id}/actions/send`,{version:order.version,ordered_on:'2026-13-01'}),'INVALID_DATE',400);
  ok(await command(`/purchasing/orders/${order.id}/actions/send`,{version:order.version,ordered_on:'2026-12-07'}));
  order=await orderOf(order.id);
  assert.deepEqual([order.status,order.ordered_on],['sent','2026-12-07']);
  const pr=await requestOf(prBar);
  assert.deepEqual([pr.status,pr.order.order_no,pr.order.supplier.id,pr.order.ordered_on,pr.order.expected_on],['ordered',order.number,supplier.id,'2026-12-07','2026-12-20']);
  fails(await command(`/purchasing/orders/${order.id}/actions/return-to-draft`,{version:order.version}),'PURCHASE_ORDER_STATUS_INVALID',409);
 });

 await t.test('Receipts: line must match item, supplier and request; quantity cannot exceed the line',async()=>{
  const [barLine,plateLine]=order.lines;
  const receivable=(await get('/purchasing/orders/receivable-lines?item_id='+bar.id)).data.items;
  assert.deepEqual(receivable.map(l=>[l.id,l.order.number,l.remaining]),[[barLine.id,order.number,'40']]);
  assert.equal(receivable[0].unit_price,undefined);
  // Malzeme verilmezse bütün bekleyen kalemler (Depo → Mal kabul bekleyenler); kalem tarihi yoksa siparişin beklenen tarihi.
  const all=(await get('/purchasing/orders/receivable-lines')).data.items;
  assert.deepEqual(all.map(l=>[l.item.code,l.due_on,l.order.supplier.code,l.order.number]).sort(),
   [['HM-AL6061-L10','2026-12-18',supplier.code,order.number],['HM-AL7075-30','2026-12-20',supplier.code,order.number]]);
  assert.equal(all.find(l=>l.id===barLine.id).remaining,'40');
  assert.ok(all.every(l=>l.unit_price===undefined));
  const receipt=(extra)=>({item_id:bar.id,lot_no:'L-'+randomUUID().slice(0,8),received_on:'2026-12-08',quantity:'15',purchase_order_line_id:barLine.id,...extra});
  fails(await command('/stock/lots',receipt({item_id:plate.id})),'PURCHASE_ORDER_LINE_MISMATCH',422);
  fails(await command('/stock/lots',receipt({supplier_id:other.id})),'PURCHASE_ORDER_SUPPLIER_MISMATCH',422);
  fails(await command('/stock/lots',receipt({quantity:'40.0001'})),'PURCHASE_ORDER_OVER_RECEIPT',409);
  // Gönderilmiş siparişteki talebe yalnız talep seçilerek kabul: reddedilir (talep kapanıp sipariş açık kalmaz).
  fails(await command('/stock/lots',receipt({purchase_order_line_id:null,purchase_request_id:prBar})),'PURCHASE_ORDER_LINE_REQUIRED',409);
  assert.equal((await requestOf(prBar)).status,'ordered');
  // Tedarikçi ve talep kalemden gelir.
  const lot=ok(await command('/stock/lots',receipt({lot_no:'L-1'})),201).item;
  assert.deepEqual([lot.status,lot.supplier.id,lot.purchase_request.id,lot.purchase_order.number,lot.purchase_order.line_no],['quarantine',supplier.id,prBar,order.number,1]);
  order=await orderOf(order.id);
  assert.deepEqual([order.status,order.receipt,order.lines[0].received_quantity,order.lines[0].remaining],['sent','partial','15','25']);
  fails(await command(`/purchasing/orders/${order.id}/actions/cancel`,{version:order.version,reason:'Vazgeçildi'}),'PURCHASE_ORDER_HAS_RECEIPTS',409);
  fails(await command('/stock/lots',receipt({quantity:'26'})),'PURCHASE_ORDER_OVER_RECEIPT',409);
  ok(await command('/stock/lots',receipt({quantity:'25'})),201);
  assert.equal((await requestOf(prBar)).status,'received');
  assert.equal((await orderOf(order.id)).status,'sent');
  ok(await command('/stock/lots',{item_id:plate.id,lot_no:'P-1',received_on:'2026-12-09',quantity:'2',purchase_order_line_id:plateLine.id}),201);
  order=await orderOf(order.id);
  assert.deepEqual([order.status,order.receipt,Boolean(order.received_at)],['received','complete',true]);
  const detail=(await get('/purchasing/orders/'+order.id)).data.item;
  assert.deepEqual(detail.receipts.map(r=>[r.line_no,r.lot_no,r.quantity,r.status]),[[1,'L-1','15','quarantine'],[1,detail.receipts[1].lot_no,'25','quarantine'],[2,'P-1','2','quarantine']]);
  // Teslim alınmış siparişe mal kabul yapılamaz.
  fails(await command('/stock/lots',{item_id:plate.id,lot_no:'P-2',received_on:'2026-12-09',quantity:'1',purchase_order_line_id:plateLine.id}),'PURCHASE_ORDER_STATUS_INVALID',409);
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='purchasing.orders' AND entity_id=:id ORDER BY id`,{id:order.id})).map(r=>r.action);
  assert.deepEqual(actions,['purchasing.order.created','purchasing.order.approved','purchasing.order.returned-to-draft','purchasing.order.updated','purchasing.order.approved','purchasing.order.sent','purchasing.order.received']);
 });

 await t.test('Cancelling a sent order without receipts reopens its requests; they can go on a new order',async()=>{
  const pr2=await purchaseRequest(plate.id,'5');
  const created=ok(await command('/purchasing/orders',{supplier_id:supplier.id,currency:'TRY',lines:[{item_id:plate.id,request_id:pr2,quantity:'5',unit_price:'0'}]}),201);
  let second=await orderOf(created.id);
  assert.equal(second.total,'0.00');
  ok(await command(`/purchasing/orders/${second.id}/actions/approve`,{version:second.version}));second=await orderOf(second.id);
  ok(await command(`/purchasing/orders/${second.id}/actions/send`,{version:second.version,ordered_on:'2026-12-07'}));second=await orderOf(second.id);
  assert.equal((await requestOf(pr2)).status,'ordered');
  fails(await command(`/purchasing/orders/${second.id}/actions/cancel`,{version:second.version,reason:' '}),'REASON_REQUIRED',400);
  ok(await command(`/purchasing/orders/${second.id}/actions/cancel`,{version:second.version,reason:'Tedarikçi teslim edemiyor'}));
  second=await orderOf(second.id);
  assert.deepEqual([second.status,second.cancel_reason],['cancelled','Tedarikçi teslim edemiyor']);
  const reopened=await requestOf(pr2);
  assert.deepEqual([reopened.status,reopened.order,reopened.purchase_order],['open',null,null]);
  // İptal edilmiş siparişin talebi yeni siparişe bağlanabilir.
  ok(await command('/purchasing/orders',{supplier_id:supplier.id,currency:'TRY',lines:[{item_id:plate.id,request_id:pr2,quantity:'5',unit_price:'100'}]}),201);
  assert.deepEqual((await get('/purchasing/orders?status=cancelled')).data.items.map(o=>o.id),[second.id]);
  assert.equal((await get('/purchasing/orders?status=active')).data.items.length,1);
  fails(await get('/purchasing/orders?status=x'),'INVALID_FILTER',400);
 });

 await t.test('Warehouse sees pending lines without prices; purchase orders themselves need their own permission',async()=>{
  const warehouse=await userWith('depo',['stock.lots.receive','stock.items.read']);
  const third=ok(await command('/purchasing/orders',{supplier_id:supplier.id,currency:'USD',lines:[{item_id:bar.id,quantity:'7',unit_price:'12'}]}),201);
  let o=await orderOf(third.id);
  ok(await command(`/purchasing/orders/${o.id}/actions/approve`,{version:o.version}));o=await orderOf(o.id);
  ok(await command(`/purchasing/orders/${o.id}/actions/send`,{version:o.version,ordered_on:'2026-12-07'}));
  const lines=ok(await get('/purchasing/orders/receivable-lines?item_id='+bar.id,warehouse)).items;
  assert.deepEqual(lines.map(l=>[l.order.number,l.remaining,'unit_price' in l,'line_total' in l]),[[o.number,'7',false,false]]);
  fails(await get('/purchasing/orders',warehouse),'FORBIDDEN',403);
  fails(await get('/purchasing/orders/'+o.id,warehouse),'FORBIDDEN',403);
  fails(await command('/purchasing/orders',{supplier_id:supplier.id,currency:'USD',lines:[{item_id:bar.id,quantity:'1',unit_price:'1'}]},{as:warehouse}),'FORBIDDEN',403);
  // Depo kalemle mal kabul yapabilir.
  ok(await command('/stock/lots',{item_id:bar.id,lot_no:'L-W',received_on:'2026-12-10',quantity:'7',purchase_order_line_id:o.lines[0].id},{as:warehouse}),201);
  assert.equal((await orderOf(o.id)).status,'received');
  fails(await get('/purchasing/orders/receivable-lines?item_id=abc',warehouse),'INVALID_FILTER',400);
 });

 await t.test('Order form: company and supplier details',async()=>{
  const doc=ok(await get(`/purchasing/orders/${order.id}/document`));
  assert.equal(doc.item.number,order.number);
  assert.equal(doc.supplier.legal_name,'Metal Tedarik A.Ş.');
  assert.ok('contact' in doc.supplier);
  assert.equal(doc.company,null);
  fails(await get('/purchasing/orders/999999/document'),'NOT_FOUND',404);
 });

 // K-110: sipariş fiyatsız açılır, onaylanır, gönderilir; gerçekleşen fiyat teslim alınınca yazılır.
 await t.test('Prices: order is sent without prices; actual prices are set after receipt',async()=>{
  const pr=await purchaseRequest(plate.id,'5');
  const created=ok(await command('/purchasing/orders',{supplier_id:supplier.id,currency:'TRY',lines:[{item_id:plate.id,request_id:pr,quantity:'5',unit_price:null},{item_id:bar.id,quantity:'2',unit_price:''}]}),201);
  let o=await orderOf(created.id);
  assert.deepEqual([o.total,o.unpriced_line_count,o.lines.map(l=>[l.unit_price,l.line_total])],['0.00',2,[[null,null],[null,null]]]);

  // Fiyatsız sipariş onaylanır, gönderilir; talep "sipariş verildi" olur. Sipariş formunda fiyatsız kalem sayısı gelir.
  ok(await command(`/purchasing/orders/${o.id}/actions/approve`,{version:o.version}));o=await orderOf(o.id);
  ok(await command(`/purchasing/orders/${o.id}/actions/send`,{version:o.version,ordered_on:'2026-12-14'}));o=await orderOf(o.id);
  assert.deepEqual([o.status,(await requestOf(pr)).status],['sent','ordered']);
  assert.equal(ok(await get(`/purchasing/orders/${o.id}/document`)).item.unpriced_line_count,2);
  // Gerçekleşen fiyat yalnız satın alma tamamlanınca (teslim alındı): gönderilmişte reddedilir.
  const priceBody=v=>({version:v,currency:'USD',lines:[{id:o.lines[0].id,unit_price:'120.5'}]});
  fails(await command(`/purchasing/orders/${o.id}/actions/set-prices`,priceBody(o.version)),'PURCHASE_ORDER_STATUS_INVALID',409);
  ok(await command('/stock/lots',{item_id:plate.id,lot_no:'L-P1',received_on:'2026-12-15',quantity:'5',purchase_order_line_id:o.lines[0].id}),201);
  ok(await command('/stock/lots',{item_id:bar.id,lot_no:'L-P2',received_on:'2026-12-15',quantity:'2',purchase_order_line_id:o.lines[1].id}),201);
  o=await orderOf(o.id);assert.equal(o.status,'received');
  fails(await command(`/purchasing/orders/${o.id}/actions/set-prices`,{...priceBody(o.version),lines:[{id:'999999',unit_price:'1'}]}),'INVALID_LINE',422);
  fails(await command(`/purchasing/orders/${o.id}/actions/set-prices`,{...priceBody(o.version),lines:[{id:o.lines[0].id,unit_price:'-1'}]}),'INVALID_PRICE',400);
  fails(await command(`/purchasing/orders/${o.id}/actions/set-prices`,{...priceBody(o.version),lines:[{id:o.lines[0].id,unit_price:'1',quantity:'9'}]}),'UNKNOWN_FIELD',400);
  const key=randomUUID(), done=ok(await command(`/purchasing/orders/${o.id}/actions/set-prices`,priceBody(o.version),{key}));
  assert.deepEqual(ok(await command(`/purchasing/orders/${o.id}/actions/set-prices`,priceBody(o.version),{key})),done);
  fails(await command(`/purchasing/orders/${o.id}/actions/set-prices`,priceBody(o.version)),'VERSION_CONFLICT',409);
  o=await orderOf(o.id);
  assert.deepEqual([o.status,o.currency,o.total,o.unpriced_line_count,o.lines.map(l=>[l.quantity,l.unit_price,l.line_total])],
   ['received','USD','602.50',1,[['5','120.5','602.50'],['2',null,null]]]);
  const audit=await rows(`SELECT before,after FROM core.audit_logs WHERE entity_id=:id AND action='purchasing.order.prices-set'`,{id:o.id});
  assert.deepEqual([audit.length,audit[0].before.currency,audit[0].after.lines],[1,'TRY',[{line_no:1,unit_price:'120.5'}]]);
  // Depo (fiyat görmez) fiyat giremez.
  const warehouse=await userWith('depo-fiyat',['stock.lots.receive','stock.items.read']);
  fails(await command(`/purchasing/orders/${o.id}/actions/set-prices`,priceBody(o.version),{as:warehouse}),'FORBIDDEN',403);
 });
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Test / entegrasyon (gerçek PostgreSQL + HTTP). Satın alma siparişi (K-099) kabul senaryoları: taslak doğrulaması ve tekrar-istek koruması,
 * talep bağı (tek etkin sipariş, hızlı sipariş / iptal engeli), onaylı tedarikçi kuralı, taslağa dönüş, gönderimde talebin "sipariş verildi" olması,
 * kaleme bağlı mal kabul (malzeme / tedarikçi / talep eşleşmesi, kalem adedi sınırı), teslim alındı geçişi, iptal ve talebin yeniden açılması,
 * depo izniyle fiyatsız bekleyen kalem okuması.
 */
