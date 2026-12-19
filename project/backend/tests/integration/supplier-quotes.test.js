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
// Tedarikçi teklifi (K-112): talepten teklif isteği → cevap (fiyat) → karşılaştırma → seçilen teklif fiyatsız SAS siparişine; diğerleri "seçilmedi".
test('Supplier quotes: request, answer, compare, select into purchase order: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Quote-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'sq-admin@example.test',fullName:'Satın Alma Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='sq-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('sq-admin@example.test',adminPassword);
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
 const quoteOf=async id=>(await get('/purchasing/supplier-quotes/'+id)).data.item;
 const orderOf=async id=>(await get('/purchasing/orders/'+id)).data.item;
 const requestOf=async id=>(await get('/purchasing/requests/'+id)).data.item;
 let requestNo=0;
 async function purchaseRequest(itemId,quantity) {
  const [row]=await rows(`INSERT INTO purchasing.requests(number,item_id,quantity,source) VALUES(:number,CAST(:itemId AS bigint),CAST(:quantity AS numeric),'transfer') RETURNING id::text AS id`,
   {number:`ST-2026-${String(900+(++requestNo)).padStart(4,'0')}`,itemId,quantity});
  return row.id;
 }
 // Fiyat: yalnız birinci kalem fiyatlı (ikinci kaleme teklif verilmedi) veya hepsi.
 const answerBody=(q,prices,extra={})=>({version:q.version,currency:'EUR',supplier_reference:'Q-'+q.supplier.code,valid_until:'2030-12-31',payment_terms:'30 gün',delivery_terms:null,
  lines:q.lines.map((l,i)=>({id:l.id,unit_price:prices[i]??null,lead_days:prices[i]==null?null:10+i})),...extra});
 let bar,plate,s1,s2,s3,s4,prBar,prPlate,group,quotes,q4;

 await t.test('Migration: tables, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['purchasing.supplier-quotes.read','purchasing.supplier-quotes.create','purchasing.supplier-quotes.select']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema='purchasing'`)).map(r=>r.name);
  for(const name of ['supplier_quotes','supplier_quote_lines']) assert.ok(tables.includes(name),name);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['purchasing.supplier_quotes','purchasing.supplier_quote_lines']) assert.ok(foundation.tables.includes(table),table);
  assert.deepEqual(ok(await get('/purchasing/supplier-quotes')).items,[]);
 });

 await t.test('Create: one draft per supplier in one group, order line rules, idempotent replay',async()=>{
  bar=ok(await command('/stock/items',{code:'HM-AL7075-30',name:'Al 7075 çubuk',kind:'raw_material',material_grade:'AL 7075-T6',dimensions:'Ø30 x 3000 mm'}),201).item;
  plate=ok(await command('/stock/items',{code:'HM-AL6061-L10',name:'Al 6061 levha',kind:'raw_material'}),201).item;
  // Tedarikçinin onaylı olması gerekmez (onay siparişin onayında aranır, K-075).
  const made=[];
  for(const name of ['Metal Bir A.Ş.','Metal İki Ltd.','Metal Üç Ltd.','Metal Dört A.Ş.']) made.push(ok(await command('/purchasing/suppliers',{party:{legal_name:name}}),201).item);
  [s1,s2,s3,s4]=made;
  prBar=await purchaseRequest(bar.id,'40');prPlate=await purchaseRequest(plate.id,'3');
  const lines=[{kind:'material',item_id:bar.id,request_id:prBar,quantity:'40',expected_on:'2027-01-10'},{kind:'service',description:'Malzeme sertifikası (3.1)',quantity:'1'}];
  const body={supplier_ids:[s1.id,s2.id,s3.id],reply_by:'2027-01-05',notes:'Fiyat ve termin bildiriniz.',lines};
  fails(await command('/purchasing/supplier-quotes',{...body,supplier_ids:[]}),'SUPPLIERS_REQUIRED',400);
  fails(await command('/purchasing/supplier-quotes',{...body,lines:[{...lines[0],unit_price:'5'}]}),'LINE_FIELD_NOT_ALLOWED',400);
  fails(await command('/purchasing/supplier-quotes',{...body,supplier_ids:[s1.id,'999999']}),'INVALID_SUPPLIER',422);
  fails(await command('/purchasing/supplier-quotes',{...body,lines:[{...lines[0],item_id:plate.id}]}),'PURCHASE_REQUEST_MISMATCH',422);
  fails(await command('/purchasing/supplier-quotes',{...body,lines:[{kind:'external_process',operation_id:'999999',quantity:'1'}]}),'INVALID_OPERATION',422);
  // Etkin siparişe bağlı talep teklife konmaz.
  const blocking=ok(await command('/purchasing/orders',{supplier_id:s4.id,currency:'TRY',lines:[{item_id:plate.id,request_id:prPlate,quantity:'3'}]}),201);
  fails(await command('/purchasing/supplier-quotes',{...body,lines:[{kind:'material',item_id:plate.id,request_id:prPlate,quantity:'3'}]}),'PURCHASE_REQUEST_ON_ORDER',409);
  const b=await orderOf(blocking.id);
  ok(await command(`/purchasing/orders/${b.id}/actions/cancel`,{version:b.version,reason:'Teklif alınacak'}));
  assert.equal((await rows('SELECT count(*)::int AS n FROM purchasing.supplier_quotes'))[0].n,0);
  const key=randomUUID();
  const created=ok(await command('/purchasing/supplier-quotes',body,{key}),201);
  assert.equal(created.items.length,3);
  assert.match(created.group_no,/^TT-\d{4}-0001$/);
  assert.deepEqual(created.items.map(i=>[i.number.slice(-4),i.status,i.version]),[['0001','draft',0],['0002','draft',0],['0003','draft',0]]);
  assert.deepEqual(ok(await command('/purchasing/supplier-quotes',body,{key}),201),created);
  assert.equal((await rows('SELECT count(*)::int AS n FROM purchasing.supplier_quotes'))[0].n,3);
  group=created.group_no;
  quotes=await Promise.all(created.items.map(i=>quoteOf(i.id)));
  assert.deepEqual(quotes.map(q=>[q.group_no,q.supplier.id,q.status,q.line_count,q.priced_line_count,q.total,q.reply_by]),
   [[group,s1.id,'draft',2,0,null,'2027-01-05'],[group,s2.id,'draft',2,0,null,'2027-01-05'],[group,s3.id,'draft',2,0,null,'2027-01-05']]);
  assert.deepEqual(quotes[0].lines.map(l=>[l.line_no,l.kind,l.item?.code??null,l.request?.id??null,l.description,l.quantity,l.unit_price]),
   [[1,'material','HM-AL7075-30',prBar,null,'40',null],[2,'service',null,null,'Malzeme sertifikası (3.1)','1',null]]);
  assert.equal(quotes[0].group.length,3);
  // Liste: varsayılan açık teklifler, grup filtresi; geçersiz filtre 400.
  assert.equal(ok(await get('/purchasing/supplier-quotes?group='+group)).items.length,3);
  assert.equal(ok(await get('/purchasing/supplier-quotes?status=selected')).items.length,0);
  fails(await get('/purchasing/supplier-quotes?group=x'),'INVALID_FILTER',400);
  fails(await get('/purchasing/supplier-quotes?status=x'),'INVALID_FILTER',400);
  fails(await get('/purchasing/supplier-quotes/999999'),'NOT_FOUND',404);
  const audit=await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='purchasing.supplier_quotes' ORDER BY id`);
  assert.deepEqual(audit.map(a=>[a.action,a.after.group_no]),[['purchasing.supplier-quote.created',group],['purchasing.supplier-quote.created',group],['purchasing.supplier-quote.created',group]]);
 });

 await t.test('Add supplier, request, form without prices',async()=>{
  fails(await command(`/purchasing/supplier-quotes/${quotes[0].id}/actions/add-supplier`,{supplier_id:s2.id}),'SUPPLIER_ALREADY_IN_GROUP',409);
  const added=ok(await command(`/purchasing/supplier-quotes/${quotes[0].id}/actions/add-supplier`,{supplier_id:s4.id}),201);
  assert.equal(added.group_no,group);
  q4=await quoteOf(added.id);
  assert.deepEqual(q4.lines.map(l=>[l.kind,l.request?.id??null,l.quantity,l.description]),[['material',prBar,'40',null],['service',null,'1','Malzeme sertifikası (3.1)']]);
  // İstek: ileri tarih ve cevap tarihinden sonra 422; sürüm çakışması 409; taslağa cevap girilmez.
  fails(await command(`/purchasing/supplier-quotes/${quotes[0].id}/actions/answer`,answerBody(quotes[0],['300'])),'SUPPLIER_QUOTE_STATUS_INVALID',409);
  fails(await command(`/purchasing/supplier-quotes/${quotes[0].id}/actions/request`,{version:quotes[0].version,requested_on:'2099-01-01'}),'INVALID_DATE',422);
  fails(await command(`/purchasing/supplier-quotes/${quotes[0].id}/actions/request`,{version:quotes[0].version+1,requested_on:'2026-12-01'}),'VERSION_CONFLICT',409);
  for(const q of quotes) ok(await command(`/purchasing/supplier-quotes/${q.id}/actions/request`,{version:q.version,requested_on:'2026-12-01'}));
  quotes=await Promise.all(quotes.map(q=>quoteOf(q.id)));
  assert.deepEqual(quotes.map(q=>[q.status,q.requested_on,q.version]),[['requested','2026-12-01',1],['requested','2026-12-01',1],['requested','2026-12-01',1]]);
  // Teklif talebi formu: firma, tedarikçi; fiyat / tutar basılmaz.
  const doc=ok(await get(`/purchasing/supplier-quotes/${quotes[0].id}/document`));
  assert.equal(doc.supplier.legal_name,'Metal Bir A.Ş.');
  assert.equal(doc.item.kind,'quote');
  assert.ok(doc.item.lines.every(l=>l.unit_price===null&&l.line_total===null));
 });

 await t.test('Answer: prices per line, validity, correction; compare',async()=>{
  const q=quotes[0];
  fails(await command(`/purchasing/supplier-quotes/${q.id}/actions/answer`,{...answerBody(q,['300']),lines:[answerBody(q,['300']).lines[0]]}),'INVALID_LINE',422);
  fails(await command(`/purchasing/supplier-quotes/${q.id}/actions/answer`,answerBody(q,[null,null])),'QUOTE_PRICE_REQUIRED',400);
  fails(await command(`/purchasing/supplier-quotes/${q.id}/actions/answer`,answerBody(q,['300'],{valid_until:'2026-11-30'})),'INVALID_DATE',422);
  ok(await command(`/purchasing/supplier-quotes/${q.id}/actions/answer`,answerBody(q,['300'])));
  let a=await quoteOf(q.id);
  // 40 × 300 = 12000.00; hizmete teklif verilmedi.
  assert.deepEqual([a.status,a.currency,a.supplier_reference,a.priced_line_count,a.total,a.max_lead_days],['answered','EUR','Q-'+s1.code,1,'12000.00',10]);
  // Düzeltme (cevaplandı → cevaplandı): önceki fiyat audit'te kalır.
  ok(await command(`/purchasing/supplier-quotes/${q.id}/actions/answer`,answerBody(a,['295.5','150'])));
  a=await quoteOf(q.id);
  assert.deepEqual([a.total,a.lines.map(l=>[l.unit_price,l.line_total,l.lead_days])],['11970.00',[['295.5','11820.00',10],['150','150.00',11]]]);
  const corrected=(await rows(`SELECT before,after FROM core.audit_logs WHERE action='purchasing.supplier-quote.answer-corrected' AND entity_id=:id`,{id:q.id}))[0];
  assert.deepEqual([corrected.before.lines[0].unit_price,corrected.after.lines[0].unit_price],['300','295.5']);
  ok(await command(`/purchasing/supplier-quotes/${quotes[1].id}/actions/answer`,answerBody(quotes[1],['280','200'])));
  // Üçüncünün geçerliliği geçmiş (istek ve geçerlilik geçmişte).
  await rows(`UPDATE purchasing.supplier_quotes SET requested_on='2026-01-05' WHERE id=CAST(:id AS bigint)`,{id:quotes[2].id});
  ok(await command(`/purchasing/supplier-quotes/${quotes[2].id}/actions/answer`,answerBody(quotes[2],['250','100'],{valid_until:'2026-01-10'})));
  const compare=ok(await get('/purchasing/supplier-quotes/compare?group='+group));
  assert.deepEqual(compare.items.map(i=>[i.supplier.id,i.status,i.total,i.expired,i.lines.length]),
   [[s1.id,'answered','11970.00',false,2],[s2.id,'answered','11400.00',false,2],[s3.id,'answered','10100.00',true,2],[s4.id,'draft',null,false,2]]);
  fails(await get('/purchasing/supplier-quotes/compare?group=TT-2026-9999'),'NOT_FOUND',404);
  quotes=await Promise.all(quotes.map(x=>quoteOf(x.id)));
 });

 await t.test('Permissions: read only, create without select, select needs order creation',async()=>{
  const reader=await userWith('sq_reader',['purchasing.supplier-quotes.read']);
  assert.equal(ok(await get('/purchasing/supplier-quotes?group='+group,reader)).items.length,4);
  fails(await command('/purchasing/supplier-quotes',{supplier_ids:[s1.id],lines:[{kind:'service',description:'x',quantity:'1'}]},{as:reader}),'FORBIDDEN',403);
  const buyer=await userWith('sq_buyer',['purchasing.supplier-quotes.read','purchasing.supplier-quotes.create','purchasing.orders.create']);
  fails(await command(`/purchasing/supplier-quotes/${quotes[1].id}/actions/select`,{version:quotes[1].version},{as:buyer}),'FORBIDDEN',403);
  const selector=await userWith('sq_selector',['purchasing.supplier-quotes.read','purchasing.supplier-quotes.select']);
  fails(await command(`/purchasing/supplier-quotes/${quotes[1].id}/actions/select`,{version:quotes[1].version},{as:selector}),'FORBIDDEN',403);
  fails(await get('/purchasing/supplier-quotes',(await userWith('sq_none',['purchasing.orders.read']))),'FORBIDDEN',403);
 });

 await t.test('Select: expired rejected, concurrent selects yield one order, others not selected, order has no prices',async()=>{
  fails(await command(`/purchasing/supplier-quotes/${quotes[2].id}/actions/select`,{version:quotes[2].version}),'SUPPLIER_QUOTE_EXPIRED',409);
  fails(await command(`/purchasing/supplier-quotes/${q4.id}/actions/select`,{version:q4.version}),'SUPPLIER_QUOTE_STATUS_INVALID',409);
  // Aynı gruptan iki teklif aynı anda seçilir: yalnız biri kazanır.
  const results=await Promise.all([quotes[0],quotes[1]].map(q=>command(`/purchasing/supplier-quotes/${q.id}/actions/select`,{version:q.version})));
  const won=results.filter(r=>r.res.status===200);
  assert.equal(won.length,1,JSON.stringify(results.map(r=>r.data)));
  assert.equal(results.find(r=>r.res.status!==200).data.error,'SUPPLIER_QUOTE_GROUP_CLOSED');
  const winner=won[0].data;
  assert.match(winner.order.number,/^SAS-\d{4}-0002$/);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM purchasing.orders WHERE status<>'cancelled'`))[0].n,1);
  const all=await Promise.all([...quotes,q4].map(q=>quoteOf(q.id)));
  const chosen=all.find(q=>q.id===winner.id);
  assert.deepEqual([chosen.status,chosen.order.id,chosen.order.status],['selected',winner.order.id,'draft']);
  for(const q of all.filter(x=>x.id!==winner.id)) {
   assert.equal(q.status,'not_selected');
   assert.equal(q.close_reason,`${chosen.number} seçildi (${winner.order.number}).`);
  }
  // Sipariş: fiyatsız (K-110), teklifin para birimi / teklif no / şartları, talep bağı; kaynak teklif görünür.
  const order=await orderOf(winner.order.id);
  assert.deepEqual([order.status,order.supplier.id,order.currency,order.supplier_reference,order.payment_terms,order.supplier_quote],
   ['draft',chosen.supplier.id,'EUR',chosen.supplier_reference,'30 gün',{id:chosen.id,number:chosen.number}]);
  assert.deepEqual(order.lines.map(l=>[l.kind,l.quantity,l.unit_price,l.request?.id??null]),[['material','40',null,prBar],['service','1',null,null]]);
  assert.equal((await requestOf(prBar)).purchase_order.id,order.id);
  // Tekrar istek: aynı yanıt; seçilmiş gruba tedarikçi eklenmez; kapalı teklif iptal / seçilemez.
  const winnerQuote=quotes.find(q=>q.id===winner.id);
  const loser=all.find(q=>q.id!==winner.id&&q.status==='not_selected');
  fails(await command(`/purchasing/supplier-quotes/${winner.id}/actions/add-supplier`,{supplier_id:s1.id}),'SUPPLIER_QUOTE_GROUP_CLOSED',409);
  fails(await command(`/purchasing/supplier-quotes/${loser.id}/actions/cancel`,{version:loser.version,reason:'x'}),'SUPPLIER_QUOTE_STATUS_INVALID',409);
  fails(await command(`/purchasing/supplier-quotes/${winner.id}/actions/select`,{version:chosen.version}),'SUPPLIER_QUOTE_GROUP_CLOSED',409);
  assert.ok(winnerQuote);
  // Talep artık siparişte: yeni teklif isteğine konmaz.
  fails(await command('/purchasing/supplier-quotes',{supplier_ids:[s1.id],lines:[{kind:'material',item_id:bar.id,request_id:prBar,quantity:'40'}]}),'PURCHASE_REQUEST_ON_ORDER',409);
  const audit=await rows(`SELECT action FROM core.audit_logs WHERE entity_type IN ('purchasing.supplier_quotes','purchasing.orders') AND request_id=(SELECT request_id FROM core.audit_logs WHERE action='purchasing.supplier-quote.selected')`);
  assert.deepEqual(audit.map(a=>a.action).sort(),['purchasing.order.created','purchasing.supplier-quote.not-selected','purchasing.supplier-quote.not-selected','purchasing.supplier-quote.not-selected','purchasing.supplier-quote.selected']);
 });

 await t.test('Cancel: reason required, other quotes unaffected; replayed select returns same order',async()=>{
  const created=ok(await command('/purchasing/supplier-quotes',{supplier_ids:[s1.id,s2.id],lines:[{kind:'material',item_id:plate.id,request_id:prPlate,quantity:'3'}]}),201);
  const [a,b]=await Promise.all(created.items.map(i=>quoteOf(i.id)));
  fails(await command(`/purchasing/supplier-quotes/${a.id}/actions/cancel`,{version:a.version,reason:' '}),'REASON_REQUIRED',400);
  ok(await command(`/purchasing/supplier-quotes/${a.id}/actions/cancel`,{version:a.version,reason:'Tedarikçi çalışmıyor'}));
  assert.deepEqual([(await quoteOf(a.id)).status,(await quoteOf(b.id)).status],['cancelled','draft']);
  ok(await command(`/purchasing/supplier-quotes/${b.id}/actions/request`,{version:b.version,requested_on:'2026-12-10'}));
  const rb=await quoteOf(b.id);
  ok(await command(`/purchasing/supplier-quotes/${b.id}/actions/answer`,answerBody(rb,['1500'],{currency:'TRY'})));
  const ab=await quoteOf(b.id), key=randomUUID();
  const first=ok(await command(`/purchasing/supplier-quotes/${b.id}/actions/select`,{version:ab.version},{key}));
  assert.deepEqual(ok(await command(`/purchasing/supplier-quotes/${b.id}/actions/select`,{version:ab.version},{key})),first);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM purchasing.supplier_quotes WHERE order_id IS NOT NULL`))[0].n,2);
  // İptal edilen teklif seçimde "seçilmedi"ye dönmez.
  assert.equal((await quoteOf(a.id)).status,'cancelled');
  assert.equal((await orderOf(first.order.id)).currency,'TRY');
 });
});
