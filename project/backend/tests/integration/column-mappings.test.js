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
import { buildMachinesRouter } from '../../src/modules/machines/index.js';
import { url,resetTestDatabase } from './test-db.js';
// CMM sütun eşleme şablonları (K-120).
test('CMM column mappings: templates, validation, replay, version, permissions, shop floor list: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Map-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'map-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='map-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission};
 server=createApp({proxySigning:{secret:null,siteOrigins:[]},authRouter:buildAuthRouter({db,models,secret,origins:[origin]}),auditRouter:buildAuditRouter(deps),
  usersRouter:buildUsersRouter({...deps,secret}),settingsRouter:buildSettingsRouter(deps),accountingRouter:buildAccountingRouter(deps),salesRouter:buildSalesRouter(deps),
  productionRouter:buildProductionRouter({...deps,secret}),qualityRouter:buildQualityRouter(deps),machinesRouter:buildMachinesRouter(deps)}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1';
 async function request(path,{method='GET',body,cookie,key}={}){
  const res=await fetch(base+path,{method,headers:{Origin:origin,'X-ERP-Request':'1',...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:body?JSON.stringify(body):undefined});
  return {res,data:res.status===204?null:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 const login=async(email,password)=>(await request('/auth/login',{method:'POST',body:{email,password}})).cookie;
 const cookie=await login('map-admin@example.test',adminPassword);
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

 const calypso={name:'Calypso tablo raporu',software:'Calypso',delimiter:'auto',decimal_separator:'comma',header_row:2,balloon_column:'Özellik',value_column:'Ölçülen',balloon_prefix:'B',notes:null};
 let reader,mapping;

 await t.test('Migration: table, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['read','manage']) assert.ok(me.permissions.includes('quality.column-mappings.'+code),code);
  assert.equal((await rows(`SELECT to_regclass('quality.column_mappings')::text AS t`))[0].t,'quality.column_mappings');
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('quality.column_mappings'));
  reader=await userWith('mapping_reader',['quality.column-mappings.read']);
 });

 await t.test('Create: validation, replay, duplicate name (also concurrent), DB check',async()=>{
  fails(await command('/quality/column-mappings',{...calypso,header_row:null}),'COLUMN_NUMBER_REQUIRED',400);
  fails(await command('/quality/column-mappings',{...calypso,value_column:'özellik'}),'SAME_COLUMN',400);
  fails(await command('/quality/column-mappings',{...calypso,delimiter:'pipe'}),'INVALID_DELIMITER',400);
  fails(await command('/quality/column-mappings',{...calypso,header_row:'2'}),'INVALID_HEADER_ROW',400);
  fails(await command('/quality/column-mappings',{...calypso,extra:1}),'UNKNOWN_FIELD',400);
  fails(await command('/quality/column-mappings',calypso,{as:reader}),'FORBIDDEN',403);
  const key=randomUUID();
  mapping=ok(await command('/quality/column-mappings',calypso,{key}),201).item;
  assert.deepEqual([mapping.name,mapping.header_row,mapping.balloon_column,mapping.value_column,mapping.balloon_prefix,mapping.active,mapping.version],
   ['Calypso tablo raporu',2,'Özellik','Ölçülen','B',true,0]);
  assert.equal(ok(await command('/quality/column-mappings',calypso,{key}),201).item.id,mapping.id,'tekrar istek aynı kaydı döner');
  fails(await command('/quality/column-mappings',{...calypso,name:'CALYPSO TABLO RAPORU'}),'DUPLICATE_MAPPING_NAME',409);
  const both=await Promise.all([1,2].map(()=>command('/quality/column-mappings',{...calypso,name:'PC-DMIS CSV',software:null,delimiter:'comma',decimal_separator:'dot',header_row:null,balloon_column:'1',value_column:'4',balloon_prefix:null})));
  assert.deepEqual(both.map(r=>r.res.status).sort(),[201,409]);
  await assert.rejects(db.query(`INSERT INTO quality.column_mappings(name,delimiter,decimal_separator,header_row,balloon_column,value_column) VALUES('x','tab','dot',NULL,'Balon','Değer')`),/column_mappings_positions/);
 });

 await t.test('Read and update: list, detail, version conflict, deactivate; audit',async()=>{
  const list=ok(await get('/quality/column-mappings',reader)).items;
  assert.deepEqual(list.map(m=>m.name),['Calypso tablo raporu','PC-DMIS CSV']);
  assert.equal(ok(await get(`/quality/column-mappings/${mapping.id}`,reader)).item.software,'Calypso');
  fails(await get('/quality/column-mappings?active=maybe',reader),'INVALID_FILTER',400);
  const update={...calypso,version:mapping.version,header_row:1,value_column:'Gerçek',active:false};
  fails(await command(`/quality/column-mappings/${mapping.id}/actions/update`,update,{as:reader}),'FORBIDDEN',403);
  const updated=ok(await command(`/quality/column-mappings/${mapping.id}/actions/update`,update)).item;
  assert.deepEqual([updated.header_row,updated.value_column,updated.active,updated.version],[1,'Gerçek',false,1]);
  fails(await command(`/quality/column-mappings/${mapping.id}/actions/update`,update),'VERSION_CONFLICT',409);
  fails(await get('/quality/column-mappings/999999',reader),'NOT_FOUND',404);
  assert.deepEqual(ok(await get('/quality/column-mappings?active=false',reader)).items.map(m=>m.id),[mapping.id]);
  const audit=await rows(`SELECT action,after->>'value_column' AS value FROM core.audit_logs WHERE entity_type='quality.column_mappings' AND entity_id=:id ORDER BY id`,{id:mapping.id});
  assert.deepEqual(audit.map(a=>[a.action,a.value]),[['quality.column-mapping.created','Ölçülen'],['quality.column-mapping.updated','Gerçek']]);
 });

 await t.test('Shop floor staff list carries active templates only',async()=>{
  const data=ok(await get('/production/shop-floor/staff'));
  assert.deepEqual(data.cmm_mappings.map(m=>m.name),['PC-DMIS CSV']);
  assert.deepEqual(Object.keys(data.cmm_mappings[0]).sort(),['balloon_column','balloon_prefix','decimal_separator','delimiter','header_row','id','name','software','value_column']);
 });
});
