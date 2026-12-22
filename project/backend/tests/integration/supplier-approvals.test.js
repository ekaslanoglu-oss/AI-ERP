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
// Tedarikçi proses onay kayıtları (K-113): talep → onay / ret → geri alma; proses türü tedarikçide olmalı; kart uyarısı; gönderimi engellemez.
test('Supplier process approvals: request, approve, reject, revoke, card warning: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Approval-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'sa-admin@example.test',fullName:'Satın Alma Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='sa-integration-secret-'.repeat(3),guard=requestGuard([origin]);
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
 const cookie=await login('sa-admin@example.test',adminPassword);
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
 const approvalOf=async id=>(await get('/purchasing/supplier-approvals/'+id)).data.item;
 const supplierOf=async id=>(await get('/purchasing/suppliers/'+id)).data.item;
 const istanbul=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
 let coating,heat,plating,first,second;

 await t.test('Migration: table, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['purchasing.supplier-approvals.read','purchasing.supplier-approvals.create','purchasing.supplier-approvals.approve','purchasing.supplier-approvals.revoke'])
   assert.ok(me.permissions.includes(code),code);
  assert.equal((await rows(`SELECT to_regclass('purchasing.supplier_approvals')::text AS t`))[0].t,'purchasing.supplier_approvals');
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('purchasing.supplier_approvals'));
  assert.deepEqual(ok(await get('/purchasing/supplier-approvals')).items,[]);
 });

 await t.test('Request: process type must be on the supplier, dates checked, card shows missing approval',async()=>{
  const types=(await get('/settings/process-types')).data.items;
  coating=types.find(x=>x.name==='Kaplama');heat=types.find(x=>x.name==='Isıl işlem');
  plating=ok(await command('/purchasing/suppliers',{party:{legal_name:'Anodik Kaplama Ltd.'},process_type_ids:[coating.id]}),201).item;
  assert.deepEqual(plating.process_types.map(x=>[x.name,x.approval.state,x.approval.pending]),[['Kaplama','missing',0]]);
  const body={supplier_id:plating.id,process_type_id:coating.id,document_no:'NADCAP-CP-001',issuer:'PRI',valid_from:istanbul(-10),valid_until:istanbul(365),notes:null};
  fails(await command('/purchasing/supplier-approvals',{...body,process_type_id:heat.id}),'PROCESS_TYPE_NOT_ON_SUPPLIER',422);
  fails(await command('/purchasing/supplier-approvals',{...body,valid_until:istanbul(-20)}),'INVALID_DATE',400);
  fails(await command('/purchasing/supplier-approvals',{...body,valid_from:'2026-02-30'}),'INVALID_DATE',400);
  fails(await command('/purchasing/supplier-approvals',{...body,document_no:' '}),'INVALID_DOCUMENT_NO',400);
  fails(await command('/purchasing/supplier-approvals',{...body,supplier_id:'999999'}),'INVALID_SUPPLIER',422);
  fails(await command('/purchasing/supplier-approvals',{...body,extra:1}),'UNKNOWN_FIELD',400);
  const key=randomUUID();
  const created=ok(await command('/purchasing/supplier-approvals',body,{key}),201);
  assert.deepEqual(ok(await command('/purchasing/supplier-approvals',body,{key}),201),created);
  assert.equal((await rows('SELECT count(*)::int AS n FROM purchasing.supplier_approvals'))[0].n,1);
  first=await approvalOf(created.id);
  assert.deepEqual([first.status,first.state,first.supplier.code,first.process_type.name,first.document_no,first.issuer],['pending','pending',plating.code,'Kaplama','NADCAP-CP-001','PRI']);
  assert.deepEqual((await supplierOf(plating.id)).process_types.map(x=>[x.approval.state,x.approval.pending]),[['missing',1]]);
  // Kısa süreli ikinci talep (bitişe 30 günden az).
  second=await approvalOf(ok(await command('/purchasing/supplier-approvals',{...body,document_no:'KAP-2026-07',valid_until:istanbul(10)}),201).id);
  const audit=await rows(`SELECT action,after FROM core.audit_logs WHERE entity_type='purchasing.supplier_approvals' ORDER BY id`);
  assert.deepEqual(audit.map(a=>[a.action,a.after.document_no]),[['purchasing.supplier-approval.requested','NADCAP-CP-001'],['purchasing.supplier-approval.requested','KAP-2026-07']]);
 });

 await t.test('Permissions: read, create, approve, revoke are separate',async()=>{
  const reader=await userWith('sa_reader',['purchasing.supplier-approvals.read']);
  assert.equal(ok(await get('/purchasing/supplier-approvals?supplier_id='+plating.id,reader)).items.length,2);
  fails(await command(`/purchasing/supplier-approvals/${first.id}/actions/approve`,{version:first.version},{as:reader}),'FORBIDDEN',403);
  const requester=await userWith('sa_requester',['purchasing.supplier-approvals.read','purchasing.supplier-approvals.create','purchasing.suppliers.read']);
  fails(await command(`/purchasing/supplier-approvals/${first.id}/actions/approve`,{version:first.version},{as:requester}),'FORBIDDEN',403);
  fails(await command(`/purchasing/supplier-approvals/${first.id}/actions/revoke`,{version:first.version,reason:'x'},{as:requester}),'FORBIDDEN',403);
  fails(await get('/purchasing/supplier-approvals',(await userWith('sa_none',['purchasing.suppliers.read']))),'FORBIDDEN',403);
 });

 await t.test('Approve, reject, revoke: state, concurrency, card warning',async()=>{
  fails(await command(`/purchasing/supplier-approvals/${first.id}/actions/revoke`,{version:first.version,reason:'x'}),'SUPPLIER_APPROVAL_STATUS_INVALID',409);
  fails(await command(`/purchasing/supplier-approvals/${first.id}/actions/approve`,{version:first.version+1}),'VERSION_CONFLICT',409);
  // Aynı anda onay ve ret: yalnız biri.
  const results=await Promise.all([command(`/purchasing/supplier-approvals/${first.id}/actions/approve`,{version:first.version,note:'Sertifika görüldü'}),
   command(`/purchasing/supplier-approvals/${first.id}/actions/reject`,{version:first.version,reason:'Belge eksik'})]);
  assert.equal(results.filter(r=>r.res.status===200).length,1,JSON.stringify(results.map(r=>r.data)));
  assert.ok(['VERSION_CONFLICT','SUPPLIER_APPROVAL_STATUS_INVALID'].includes(results.find(r=>r.res.status!==200).data.error));
  first=await approvalOf(first.id);
  if(first.status==='rejected') {
   // Ret kazandıysa yeni talep açılıp onaylanır (testin devamı için).
   assert.equal(first.decision_note,'Belge eksik');
   first=await approvalOf(ok(await command('/purchasing/supplier-approvals',{supplier_id:plating.id,process_type_id:coating.id,document_no:'NADCAP-CP-002',valid_from:istanbul(-10),valid_until:istanbul(365)}),201).id);
   ok(await command(`/purchasing/supplier-approvals/${first.id}/actions/approve`,{version:first.version,note:'Sertifika görüldü'}));
   first=await approvalOf(first.id);
  }
  assert.deepEqual([first.status,first.state,first.decision_note],['approved','valid','Sertifika görüldü']);
  assert.deepEqual((await supplierOf(plating.id)).process_types.map(x=>[x.approval.state,x.approval.valid_until,x.approval.pending]),[['approved',istanbul(365),1]]);
  // Ret gerekçe ister; kısa süreli talep onaylanır, en geç biten onay kartta görünür.
  fails(await command(`/purchasing/supplier-approvals/${second.id}/actions/reject`,{version:second.version,reason:' '}),'REASON_REQUIRED',400);
  ok(await command(`/purchasing/supplier-approvals/${second.id}/actions/approve`,{version:second.version}));
  second=await approvalOf(second.id);
  assert.deepEqual([second.state,second.decision_note],['expiring',null]);
  // Uzun süreli onay geri alınınca kart kısa süreliyi (bitiyor) gösterir.
  fails(await command(`/purchasing/supplier-approvals/${first.id}/actions/revoke`,{version:first.version}),'REASON_REQUIRED',400);
  ok(await command(`/purchasing/supplier-approvals/${first.id}/actions/revoke`,{version:first.version,reason:'NADCAP askıya alındı'}));
  first=await approvalOf(first.id);
  assert.deepEqual([first.status,first.revoke_reason,first.revoked_by!==null],['revoked','NADCAP askıya alındı',true]);
  const card=await supplierOf(plating.id);
  assert.deepEqual(card.process_types.map(x=>[x.approval.state,x.approval.valid_until]),[['expiring',istanbul(10)]]);
  // Durum filtresi.
  assert.equal(ok(await get('/purchasing/supplier-approvals?status=revoked')).items.length,1);
  fails(await get('/purchasing/supplier-approvals?status=x'),'INVALID_FILTER',400);
  const actions=(await rows(`SELECT action FROM core.audit_logs WHERE entity_type='purchasing.supplier_approvals' AND entity_id=:id ORDER BY id`,{id:first.id})).map(a=>a.action);
  assert.deepEqual(actions.slice(-2),['purchasing.supplier-approval.approved','purchasing.supplier-approval.revoked']);
  // Gönderimi engellemez: tedarikçinin genel onayı belirler (K-075; Q14).
  assert.equal(card.can_receive_work,false);
 });
});
