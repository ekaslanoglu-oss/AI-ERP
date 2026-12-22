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
import { buildPurchasingRouter } from '../../src/modules/purchasing/index.js';
import { buildStockRouter } from '../../src/modules/stock/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Tedarikçi değerlendirme ve sertifikaları (K-100; admasol-erp-mes aktarımı Adım 22).
test('Supplier evaluations and certificates: metrics from receipts, scoring, lifecycle, permissions: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Evaluation-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'eval-admin@example.test',fullName:'Satın Alma Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='eval-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),
  purchasingRouter:buildPurchasingRouter(deps),stockRouter:buildStockRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('eval-admin@example.test',adminPassword);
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
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'}), year=Number(today.slice(0,4));
 const plusDays=days=>new Date(Date.parse(today+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
 const supplierOf=async id=>(await get('/purchasing/suppliers/'+id)).data.item;
 const evaluationOf=async id=>(await get('/purchasing/evaluations/'+id)).data.item;
 const lotOf=async id=>(await get('/stock/lots/'+id)).data.item;
 let metal,other,bar,plate,evaluation;
 const lots={};

 await t.test('Migration: tables, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['purchasing.evaluations.read','purchasing.evaluations.record']) assert.ok(me.permissions.includes(code),code);
  const tables=(await rows(`SELECT table_name AS name FROM information_schema.tables WHERE table_schema='purchasing'`)).map(r=>r.name);
  for(const name of ['supplier_evaluations','supplier_certificates']) assert.ok(tables.includes(name),name);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['purchasing.supplier_evaluations','purchasing.supplier_certificates']) assert.ok(foundation.tables.includes(table),table);
  // Satın alma mal kabul kaynağı hâlâ planlı (mal kabul stock modülünde) (sahte başarı yok).
  fails(await get('/purchasing/goods-receipts'),'NOT_IMPLEMENTED',501);
 });

 await t.test('Setup: approved supplier, sent purchase order, receipts on time / late / without date, GKK decisions',async()=>{
  bar=ok(await command('/stock/items',{code:'HM-TI64-20',name:'Ti-6Al-4V çubuk',kind:'raw_material'}),201).item;
  plate=ok(await command('/stock/items',{code:'HM-AL2024-L5',name:'Al 2024 levha',kind:'raw_material'}),201).item;
  metal=ok(await command('/purchasing/suppliers',{party:{legal_name:'Metal Tedarik A.Ş.'}}),201).item;
  other=ok(await command('/purchasing/suppliers',{party:{legal_name:'Kaplama Hizmet Ltd.'}}),201).item;
  metal=ok(await command(`/purchasing/suppliers/${metal.id}/actions/set-approval`,{version:metal.version,status:'approved'})).item;
  // Kalem 1 beklenen 20 Kasım; kalem 2'nin tarihi yok → siparişin beklenen tarihi (25 Kasım).
  const created=ok(await command('/purchasing/orders',{supplier_id:metal.id,currency:'EUR',expected_on:`${year}-11-25`,
   lines:[{item_id:bar.id,quantity:'40',unit_price:'95',expected_on:`${year}-11-20`},{item_id:plate.id,quantity:'10',unit_price:'40'}]}),201);
  let order=(await get('/purchasing/orders/'+created.id)).data.item;
  ok(await command(`/purchasing/orders/${order.id}/actions/approve`,{version:order.version}));
  order=(await get('/purchasing/orders/'+order.id)).data.item;
  ok(await command(`/purchasing/orders/${order.id}/actions/send`,{version:order.version,ordered_on:`${year}-11-01`}));
  const [barLine,plateLine]=order.lines;
  lots.onTime=ok(await command('/stock/lots',{item_id:bar.id,lot_no:'T-1',received_on:`${year}-11-18`,quantity:'30',purchase_order_line_id:barLine.id}),201).item;
  lots.late=ok(await command('/stock/lots',{item_id:bar.id,lot_no:'T-2',received_on:`${year}-11-22`,quantity:'10',purchase_order_line_id:barLine.id}),201).item;
  lots.byOrderDate=ok(await command('/stock/lots',{item_id:plate.id,lot_no:'P-1',received_on:`${year}-11-25`,quantity:'10',purchase_order_line_id:plateLine.id}),201).item;
  lots.noDate=ok(await command('/stock/lots',{item_id:plate.id,lot_no:'P-2',received_on:`${year}-11-30`,quantity:'5',supplier_id:metal.id}),201).item;
  lots.lastYear=ok(await command('/stock/lots',{item_id:plate.id,lot_no:'P-0',received_on:`${year-1}-06-01`,quantity:'7',supplier_id:metal.id}),201).item;
  // GKK kararı kalite personeline bağlı hesap ister.
  const titles=(await get('/users/job-titles')).data.items, me=(await get('/auth/me')).data.user;
  ok(await command('/users/staff',{full_name:'Giriş Kalite',employee_no:'K-22',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id,user_id:me.id}),201);
  const decide=async(lot,result)=>{const current=await lotOf(lot.id);
   return ok(await command(`/stock/lots/${lot.id}/actions/decide-quality`,{version:current.version,result,certificate_no:result==='released'?'CERT-'+lot.lot_no:null,note:result==='rejected'?'Sertifika uyumsuz':null})).item;};
  await decide(lots.onTime,'released');await decide(lots.late,'rejected');await decide(lots.noDate,'released');await decide(lots.lastYear,'rejected');
 });

 await t.test('Metrics: on-time and quality rates for the year; quarantine and other years excluded; validation and 404',async()=>{
  const m=ok(await get(`/purchasing/evaluations/metrics?supplier_id=${metal.id}&year=${year}`));
  assert.deepEqual(m.supplier,{id:metal.id,code:metal.code,legal_name:'Metal Tedarik A.Ş.'});
  // Tarihli 3 kabul: 18 Kasım (≤20) zamanında, 22 Kasım geç, 25 Kasım (≤ sipariş tarihi 25) zamanında; 30 Kasım'ın beklenen tarihi yok.
  assert.deepEqual(m.delivery,{deliveries:3,on_time:2,late:1,rate:'66.67'});
  // Kalite: karar verilen 30 + 10 + 5 = 45, kabul 35; karantinadaki 10 ve geçen yılın 7'si sayılmaz.
  assert.deepEqual(m.quality,{decided_quantity:'45',accepted_quantity:'35',rejected_quantity:'10',rate:'77.78'});
  assert.deepEqual(m.receipts,{material:4,external:0,pending_quality:1});
  assert.equal(m.evaluation_id,null);
  const previous=ok(await get(`/purchasing/evaluations/metrics?supplier_id=${metal.id}&year=${year-1}`));
  assert.deepEqual([previous.delivery.rate,previous.quality.rate,previous.receipts.material],[null,'0.00',1]);
  fails(await get(`/purchasing/evaluations/metrics?supplier_id=${metal.id}&year=${year+1}`),'INVALID_YEAR',400);
  fails(await get(`/purchasing/evaluations/metrics?supplier_id=999999&year=${year}`),'NOT_FOUND',404);
  fails(await get(`/purchasing/evaluations/metrics?supplier_id=${metal.id}&year=${year}&x=1`),'INVALID_FILTER',400);
 });

 await t.test('Create: score from metrics + manual scores, idempotent replay, one per supplier and year, concurrent creates',async()=>{
  const body={supplier_id:metal.id,year,price_score:4,communication_score:3,notes:'Teslimde gecikme oldu'};
  fails(await command('/purchasing/evaluations',{...body,price_score:6}),'INVALID_PRICE_SCORE',400);
  fails(await command('/purchasing/evaluations',{...body,grade:'A'}),'UNKNOWN_FIELD',400);
  fails(await command('/purchasing/evaluations',{...body,supplier_id:'999999'}),'INVALID_SUPPLIER',422);
  fails(await command('/purchasing/evaluations',{...body,year:year+1}),'INVALID_YEAR',400);
  const key=randomUUID();
  const created=ok(await command('/purchasing/evaluations',body,{key}),201);
  // (77.78×40 + 66.67×30 + 75×15 + 50×15) / 100 = 69.86 → B.
  assert.deepEqual([created.status,created.score,created.grade,created.version],['draft','69.86','B',0]);
  assert.deepEqual(ok(await command('/purchasing/evaluations',body,{key}),201),created);
  fails(await command('/purchasing/evaluations',body),'EVALUATION_EXISTS',409);
  assert.equal((await rows('SELECT count(*)::int AS n FROM purchasing.supplier_evaluations'))[0].n,1);
  evaluation=await evaluationOf(created.id);
  assert.deepEqual([evaluation.supplier.code,evaluation.year,evaluation.price_score,evaluation.communication_score,evaluation.notes],[metal.code,year,4,3,'Teslimde gecikme oldu']);
  assert.deepEqual([evaluation.criteria.delivery.rate,evaluation.criteria.quality.rate,evaluation.criteria.weights],['66.67','77.78',{quality:40,delivery:30,price:15,communication:15}]);
  assert.equal(ok(await get(`/purchasing/evaluations/metrics?supplier_id=${metal.id}&year=${year}`)).evaluation_id,created.id);
  // Aynı tedarikçi + yıl için eşzamanlı iki kayıt: biri 201, diğeri 409.
  const otherBody={supplier_id:other.id,year,price_score:3,communication_score:3};
  const [a,b]=await Promise.all([command('/purchasing/evaluations',otherBody),command('/purchasing/evaluations',otherBody)]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  assert.equal([a,b].find(r=>r.res.status===409).data.error,'EVALUATION_EXISTS');
  // Kabulü olmayan tedarikçi: yalnız elle puanlar (50 ve 50 → 50.00, C). Onay durumu değerlendirmeden etkilenmez.
  const otherEval=await evaluationOf([a,b].find(r=>r.res.status===201).data.id);
  assert.deepEqual([otherEval.score,otherEval.grade,otherEval.criteria.applied_weights],['50',"C",{price:15,communication:15}]);
  assert.equal((await supplierOf(other.id)).approval.status,'not_approved');
  // Geçen yıl: teslim ölçülemez, kalite 0 → (0×40 + 100×15 + 100×15)/70 = 42.86, C.
  const previous=ok(await command('/purchasing/evaluations',{supplier_id:metal.id,year:year-1,price_score:5,communication_score:5}),201);
  assert.deepEqual([previous.score,previous.grade],['42.86','C']);
 });

 await t.test('Draft update recalculates after new GKK decision; version lock; complete freezes; list filters',async()=>{
  // Karantinadaki 10 serbest bırakılır: kalite 45/55 = 81.82.
  const current=await lotOf(lots.byOrderDate.id);
  ok(await command(`/stock/lots/${current.id}/actions/decide-quality`,{version:current.version,result:'released',certificate_no:'CERT-P-1'}));
  fails(await command(`/purchasing/evaluations/${evaluation.id}/actions/update`,{version:evaluation.version+1,price_score:5,communication_score:3,notes:null}),'VERSION_CONFLICT',409);
  const changed=ok(await command(`/purchasing/evaluations/${evaluation.id}/actions/update`,{version:evaluation.version,price_score:5,communication_score:3,notes:null}));
  // (81.82×40 + 66.67×30 + 100×15 + 50×15) / 100 = 75.23.
  assert.deepEqual([changed.status,changed.version,changed.score,changed.grade],['draft',1,'75.23','B']);
  evaluation=await evaluationOf(evaluation.id);
  assert.deepEqual([evaluation.notes,evaluation.criteria.quality.rate,evaluation.criteria.receipts.pending_quality,evaluation.updated_by],[null,'81.82',0,'Satın Alma Yöneticisi']);
  fails(await command(`/purchasing/evaluations/${evaluation.id}/actions/complete`,{version:0}),'VERSION_CONFLICT',409);
  fails(await command(`/purchasing/evaluations/${evaluation.id}/actions/complete`,{version:evaluation.version,score:'99'}),'UNKNOWN_FIELD',400);
  // Eşzamanlı iki tamamlama: biri geçer.
  const [x,y]=await Promise.all([command(`/purchasing/evaluations/${evaluation.id}/actions/complete`,{version:evaluation.version}),
   command(`/purchasing/evaluations/${evaluation.id}/actions/complete`,{version:evaluation.version})]);
  assert.deepEqual([x.res.status,y.res.status].sort(),[200,409]);
  evaluation=await evaluationOf(evaluation.id);
  assert.deepEqual([evaluation.status,evaluation.score,evaluation.completed_by],['completed','75.23','Satın Alma Yöneticisi']);
  assert.ok(evaluation.completed_at);
  fails(await command(`/purchasing/evaluations/${evaluation.id}/actions/update`,{version:evaluation.version,price_score:1,communication_score:1,notes:null}),'EVALUATION_COMPLETED',409);
  fails(await command(`/purchasing/evaluations/${evaluation.id}/actions/complete`,{version:evaluation.version}),'EVALUATION_COMPLETED',409);
  // Tamamlanan değerlendirme sonradan gelen kabullerle değişmez.
  ok(await command('/stock/lots',{item_id:plate.id,lot_no:'P-3',received_on:today,quantity:'2',supplier_id:metal.id}),201);
  assert.equal((await evaluationOf(evaluation.id)).criteria.receipts.material,4);
  // Liste: yıl, tedarikçi, durum, sınıf süzgeçleri; geçersiz süzgeç 400.
  const list=ok(await get(`/purchasing/evaluations?year=${year}`));
  assert.deepEqual(list.items.map(e=>[e.supplier.code,e.status,e.grade]),[[metal.code,'completed','B'],[other.code,'draft','C']]);
  assert.equal(ok(await get(`/purchasing/evaluations?supplier_id=${metal.id}`)).total,2);
  assert.equal(ok(await get('/purchasing/evaluations?status=completed')).total,1);
  assert.equal(ok(await get('/purchasing/evaluations?grade=C')).total,2);
  fails(await get('/purchasing/evaluations?grade=D'),'INVALID_FILTER',400);
  fails(await get('/purchasing/evaluations/999999'),'NOT_FOUND',404);
 });

 await t.test('Certificates: add, duplicate, expiry warnings in list and detail, update, remove; scoped to supplier',async()=>{
  const add=(supplier,body,options)=>command(`/purchasing/suppliers/${supplier.id}/certificates`,body,options);
  fails(await add(metal,{kind:'other',document_no:'X-1'}),'INVALID_CERTIFICATE_NAME',400);
  fails(await add({id:'999999'},{kind:'as9100',document_no:'AS-1'}),'NOT_FOUND',404);
  const key=randomUUID(), as9100={kind:'as9100',document_no:'AS-2026-77',issuer:'TÜV',valid_until:plusDays(400),notes:null};
  const created=ok(await add(metal,as9100,{key}),201);
  assert.deepEqual(ok(await add(metal,as9100,{key}),201),created);
  // Aynı tür + belge no (büyük/küçük harf farkı) ikinci kez etkin olamaz.
  fails(await add(metal,{...as9100,document_no:'as-2026-77'}),'CERTIFICATE_EXISTS',409);
  const nadcap=ok(await add(metal,{kind:'nadcap',document_no:'NC-9',valid_until:plusDays(-1)}),201);
  ok(await add(metal,{kind:'iso9001',document_no:'ISO-5',valid_until:plusDays(10)}),201);
  ok(await add(metal,{kind:'other',name:'Malzeme onayı',document_no:'MO-1'}),201);
  let detail=await supplierOf(metal.id);
  assert.deepEqual(detail.certificates.map(c=>[c.kind,c.state]),[['nadcap','expired'],['iso9001','expiring'],['as9100','valid'],['other','no_expiry']]);
  assert.deepEqual(detail.certificate_summary,{count:4,expired:1,expiring:1});
  const listed=ok(await get('/purchasing/suppliers?q=Metal')).items[0];
  assert.deepEqual(listed.certificate_summary,{count:4,expired:1,expiring:1});
  // Belgeler onay durumunu değiştirmez.
  assert.equal(detail.approval.status,'approved');
  // Güncelleme: süresi uzatılır; eski sürüm 409; başka tedarikçinin yolu 404.
  const update=(supplier,certificate,body)=>command(`/purchasing/suppliers/${supplier.id}/certificates/${certificate.id}/actions/update`,body);
  const renewed={version:nadcap.version,kind:'nadcap',document_no:'NC-9',issuer:'PRI',valid_until:plusDays(365),notes:'Yenilendi'};
  fails(await update(other,nadcap,renewed),'NOT_FOUND',404);
  ok(await update(metal,nadcap,renewed));
  fails(await update(metal,nadcap,renewed),'VERSION_CONFLICT',409);
  detail=await supplierOf(metal.id);
  assert.deepEqual(detail.certificate_summary,{count:4,expired:0,expiring:1});
  assert.deepEqual(detail.certificates.find(c=>c.kind==='nadcap').issuer,'PRI');
  // Kaldırma: listeden çıkar; kaldırılan belge değişmez; aynı belge no yeniden eklenebilir.
  const asCurrent=detail.certificates.find(c=>c.kind==='as9100');
  ok(await command(`/purchasing/suppliers/${metal.id}/certificates/${asCurrent.id}/actions/remove`,{version:asCurrent.version,reason:'Yeni belge geldi'}));
  fails(await command(`/purchasing/suppliers/${metal.id}/certificates/${asCurrent.id}/actions/remove`,{version:asCurrent.version+1}),'CERTIFICATE_REMOVED',409);
  fails(await update(metal,asCurrent,{...as9100,version:asCurrent.version+1}),'CERTIFICATE_REMOVED',409);
  assert.equal((await supplierOf(metal.id)).certificates.length,3);
  ok(await add(metal,as9100),201);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM purchasing.supplier_certificates WHERE supplier_id=CAST(:id AS bigint)`,{id:metal.id}))[0].n,5);
 });

 await t.test('Permissions: read-only evaluator, supplier reader, no access',async()=>{
  const reader=await userWith('eval_reader',['purchasing.evaluations.read']);
  assert.equal(ok(await get('/purchasing/evaluations',reader)).total,3);
  fails(await command('/purchasing/evaluations',{supplier_id:metal.id,year:year-2,price_score:3,communication_score:3},{as:reader}),'FORBIDDEN',403);
  fails(await command(`/purchasing/evaluations/${evaluation.id}/actions/complete`,{version:evaluation.version},{as:reader}),'FORBIDDEN',403);
  const supplierReader=await userWith('supplier_reader',['purchasing.suppliers.read']);
  assert.equal(ok(await get('/purchasing/suppliers/'+metal.id,supplierReader)).item.certificates.length,4);
  fails(await get('/purchasing/evaluations',supplierReader),'FORBIDDEN',403);
  fails(await get(`/purchasing/evaluations/metrics?supplier_id=${metal.id}&year=${year}`,supplierReader),'FORBIDDEN',403);
  fails(await command(`/purchasing/suppliers/${metal.id}/certificates`,{kind:'iso14001',document_no:'E-1'},{as:supplierReader}),'FORBIDDEN',403);
  const recorder=await userWith('eval_recorder',['purchasing.evaluations.read','purchasing.evaluations.record']);
  ok(await command('/purchasing/evaluations',{supplier_id:other.id,year:year-1,price_score:2,communication_score:4},{as:recorder}),201);
 });

 await t.test('Audit: evaluation and certificate actions in order',async()=>{
  const evaluationAudit=(await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='purchasing.supplier_evaluations' AND entity_id=:id ORDER BY id`,{id:evaluation.id}));
  assert.deepEqual(evaluationAudit.map(a=>a.action),['purchasing.supplier-evaluation.created','purchasing.supplier-evaluation.updated','purchasing.supplier-evaluation.completed']);
  assert.deepEqual([evaluationAudit[0].after.score,evaluationAudit[0].after.delivery_rate,evaluationAudit[2].after.status],['69.86','66.67','completed']);
  const certificateAudit=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='purchasing.supplier_certificates' ORDER BY id`)).map(a=>a.action);
  for(const action of ['purchasing.supplier-certificate.added','purchasing.supplier-certificate.updated','purchasing.supplier-certificate.removed']) assert.ok(certificateAudit.includes(action),action);
 });
});
