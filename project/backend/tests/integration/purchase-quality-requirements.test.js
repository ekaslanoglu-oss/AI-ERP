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
// Satın almada kalite şartları (K-144; AS9100 8.4.3): liste, siparişe kopyalama, eski siparişin değişmemesi, sertifika uyarısı, izin.
test('Purchase quality requirements: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Reqs-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'reqs-admin@example.test',fullName:'Satın Alma Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='reqs-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('reqs-admin@example.test',adminPassword);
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

 const list=async()=>(await get('/purchasing/quality-requirements')).data.items;
 const order=async id=>(await get('/purchasing/orders/'+id)).data.item, names=o=>o.quality_requirements.map(r=>r.name);
 const act=async(id,name,extra={})=>command(`/purchasing/orders/${id}/actions/${name}`,{version:(await order(id)).version,...extra});
 const edit=({version,name,for_material,for_part,for_subcontract,for_external_process,for_service,certificate_required,form_row,active},changes)=>
  ({version,name,for_material,for_part,for_subcontract,for_external_process,for_service,certificate_required,form_row,active,...changes});
 const find=(items,text)=>items.find(r=>r.name.includes(text));
 let supplier,item,sent;

 await t.test('Sample list: nine requirements, the unfinished one is passive and cannot be activated',async()=>{
  const items=await list();assert.equal(items.length,9);
  const keep=find(items,'___');assert.deepEqual(items.filter(r=>!r.active),[keep]);
  fails(await command(`/purchasing/quality-requirements/${keep.id}/actions/update`,edit(keep,{active:true})),'REQUIREMENT_TEXT_INCOMPLETE',422);
  fails(await command(`/purchasing/quality-requirements/${keep.id}/actions/update`,edit(keep,{form_row:'13'})),'INVALID_FORM_ROW',400);
  supplier=ok(await command('/purchasing/suppliers',{party:{legal_name:'Alüminyum Deposu A.Ş.'}}),201).item;
  supplier=ok(await command(`/purchasing/suppliers/${supplier.id}/actions/set-approval`,{version:supplier.version,status:'approved',valid_until:null})).item;
  item=ok(await command('/stock/items',{code:'HM-AL7075-30',name:'Al 7075 çubuk',kind:'raw_material',material_grade:'AL 7075-T6',dimensions:'Ø30 x 3000 mm'}),201).item;
 });
 const draft=(changes={})=>command('/purchasing/orders',{supplier_id:supplier.id,currency:'TRY',lines:[{kind:'material',item_id:item.id,quantity:'10'}],...changes});

 await t.test('Order takes the requirements of its line kinds; they can be removed and added; bad ones are refused',async()=>{
  const items=await list(), material=items.filter(r=>r.active&&r.for_material), service=items.filter(r=>r.active&&r.for_service);
  const a=ok(await draft(),201);
  assert.deepEqual(names(await order(a.id)),material.map(r=>r.name));assert.equal((await order(a.id)).lines[0].certificate_expected,true);
  const s=ok(await draft({lines:[{kind:'service',description:'Kalibrasyon',quantity:'1'}]}),201);
  assert.deepEqual(names(await order(s.id)),service.map(r=>r.name));assert.ok(!names(await order(s.id)).some(n=>n.includes('sertifika')));
  const subcontract=find(items,'alt tedarikçiye');
  const b=ok(await draft({requirement_ids:[subcontract.id]}),201);
  assert.deepEqual(names(await order(b.id)),[subcontract.name]);assert.equal((await order(b.id)).lines[0].certificate_expected,false);
  fails(await draft({requirement_ids:[subcontract.id,subcontract.id]}),'INVALID_QUALITY_REQUIREMENT',400);
  fails(await draft({requirement_ids:['999999']}),'INVALID_QUALITY_REQUIREMENT',422);
  fails(await draft({requirement_ids:[find(items,'___').id]}),'INVALID_QUALITY_REQUIREMENT',422);
  // Güncellemede şart listesi gönderilmezse siparişteki şartlar kalır.
  ok(await act(b.id,'update',{supplier_id:supplier.id,currency:'TRY',lines:[{kind:'material',item_id:item.id,quantity:'20'}]}));
  assert.deepEqual(names(await order(b.id)),[subcontract.name]);
 });

 await t.test('Changing the list does not change a sent order; a used requirement is not deleted; a passive one stays only where it was',async()=>{
  const a=ok(await draft(),201);ok(await act(a.id,'approve'));ok(await act(a.id,'send',{ordered_on:'2026-12-01'}));
  const before=names(await order(a.id)), cert=find(await list(),'Malzeme sertifikası'), waiting=ok(await draft(),201);
  fails(await command(`/purchasing/quality-requirements/${cert.id}/actions/delete`,{version:cert.version}),'DEFINITION_IN_USE',409);
  ok(await command(`/purchasing/quality-requirements/${cert.id}/actions/update`,edit(cert,{name:'Malzeme sertifikası 3.2 gönderilecek',active:false})));
  assert.deepEqual(names(await order(a.id)),before);
  assert.deepEqual((await get(`/purchasing/orders/${a.id}/document`)).data.item.quality_requirements.map(r=>r.name),before);
  const old=(await order(waiting.id)).quality_requirements.map(r=>r.id);
  ok(await act(waiting.id,'update',{supplier_id:supplier.id,currency:'TRY',lines:[{kind:'material',item_id:item.id,quantity:'5'}],requirement_ids:old}));
  assert.deepEqual(names(await order(waiting.id)),before);
  fails(await draft({requirement_ids:[cert.id]}),'INVALID_QUALITY_REQUIREMENT',422);
  sent=a.id;
 });

 await t.test('Missing certificate only warns: receipt is accepted and marked; an order without requirements can be approved',async()=>{
  const line=(await get('/purchasing/orders/receivable-lines?item_id='+item.id)).data.items.find(l=>l.order.id===sent);assert.equal(line.certificate_expected,true);
  const receipt=(lot,certificate_no)=>command('/stock/lots',{item_id:item.id,lot_no:lot,heat_no:null,certificate_no,supplier_id:supplier.id,waybill_no:null,received_on:'2026-12-10',quantity:'5',
   location_id:null,purchase_request_id:null,purchase_order_line_id:line.id,notes:null});
  ok(await receipt('L1',null),201);ok(await receipt('L2','S-9'),201);
  assert.deepEqual((await order(sent)).receipts.map(r=>[r.lot_no,r.certificate_missing]),[['L1',true],['L2',false]]);
  const none=ok(await draft({requirement_ids:[]}),201);assert.deepEqual((await order(none.id)).quality_requirements,[]);ok(await act(none.id,'approve'));
  const [log]=await rows(`SELECT after FROM core.audit_logs WHERE action='purchasing.order.approved' AND entity_id=:id`,{id:none.id});assert.equal(log.after.quality_requirement_count,0);
 });

 await t.test('Order from before the requirements keeps its old form until the draft is saved again',async()=>{
  const a=ok(await draft(),201);await db.query('DELETE FROM purchasing.order_requirements WHERE order_id='+Number(a.id));await db.query('UPDATE purchasing.orders SET requirements_set=false WHERE id='+Number(a.id));
  assert.equal((await order(a.id)).quality_requirements,null);
  ok(await act(a.id,'update',{supplier_id:supplier.id,currency:'TRY',lines:[{kind:'material',item_id:item.id,quantity:'5'}]}));
  assert.ok((await order(a.id)).quality_requirements.length>3);
 });

 await t.test('Permissions: reading comes with orders, editing the list needs its own permission',async()=>{
  const reader=await userWith('req-reader',['purchasing.orders.read','purchasing.orders.create']), other=await userWith('req-other',['stock.items.read']);
  const body={name:'Yeni şart',for_material:true,for_part:false,for_subcontract:false,for_external_process:false,for_service:false,certificate_required:false,form_row:null};
  ok(await get('/purchasing/quality-requirements',reader.cookie));
  assert.equal((await get('/purchasing/quality-requirements',other.cookie)).res.status,403);
  assert.equal((await command('/purchasing/quality-requirements',body,{as:reader.cookie})).res.status,403);
  const key=randomUUID(), first=ok(await command('/purchasing/quality-requirements',body,{key}),201), again=ok(await command('/purchasing/quality-requirements',body,{key}),201);
  assert.equal(first.item.id,again.item.id);fails(await command('/purchasing/quality-requirements',{...body,name:'yeni ŞART'.toLowerCase()}),'DUPLICATE_NAME',409);
  ok(await command(`/purchasing/quality-requirements/${first.item.id}/actions/delete`,{version:first.item.version}));
 });
});
