// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp,readdir,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
function iban(country,bban) {
 const digits=(bban+country+'00').replace(/[A-Z]/g,char=>String(char.charCodeAt(0)-55));
 let remainder=0; for(const digit of digits) remainder=(remainder*10+Number(digit))%97;
 return country+String(98-remainder).padStart(2,'0')+bban;
}
// Doküman yönetimi (K-130): dosya yükleme, başkasının onayı, revizyon geçişi, okuyucu kısıtı ve diğer modüllerin (parça, iş emri, müşteri, YGG) bağlantısı.
test('Documents: upload, approval, revisions, links to other modules: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const dir=await mkdtemp(join(tmpdir(),'erp-docs-'));
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();await rm(dir,{recursive:true,force:true});});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Doc-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'doc-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='doc-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission,fileStorageDir:dir};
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
 const cookie=await login('doc-admin@example.test',adminPassword);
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
 const raw=async(name,content,as=cookie,type='application/octet-stream')=>{const res=await fetch(base+'/quality/documents/files?name='+encodeURIComponent(name),{method:'POST',headers:{Origin:origin,'X-ERP-Request':'1','Content-Type':type,Cookie:as},body:content});return {res,data:await res.json()};};
 const download=(id,as=cookie)=>fetch(base+`/quality/documents/revisions/${id}/file`,{headers:{'X-ERP-Request':'1',Cookie:as}});
 const act=(id,name,body,as=cookie)=>command(`/quality/documents/${id}/actions/${name}`,body,{as});
 const detail=async(id,as=cookie)=>ok(await get('/quality/documents/'+id,as)).item;
 const linked=async(q,as=cookie)=>ok(await get('/quality/documents/linked?'+q,as)).items.map(d=>[d.code,d.current.revision]);
 const pdf=text=>Buffer.from('%PDF-1.7\n'+text);
 let writer,approver,reader,customer,wo,partRevision,doc;

 await t.test('Migration, permissions, foundation',async()=>{
  const me=(await get('/auth/me')).data.user;
  for(const code of ['read','create','release','obsolete']) assert.ok(me.permissions.includes('quality.documents.'+code),code);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  for(const table of ['core.files','quality.documents','quality.document_revisions']) assert.ok(foundation.tables.includes(table),table);
  writer=await userWith('doc_writer',['quality.documents.read','quality.documents.create','quality.documents.release']);
  approver=await userWith('doc_approver',['quality.documents.read','quality.documents.release','quality.documents.obsolete']);
  reader=await userWith('doc_reader',['quality.documents.read']);
 });
 await t.test('Setup: customer, part revision and work order',async()=>{
  ok(await command('/settings/company-profile/actions/update',{version:0,legal_name:'Örnek Havacılık Ltd. Şti.',short_name:'ÖRNEK',address:'Sanayi Mah. No:1 Ankara',
   wo_form_code:'FRM-10',wo_form_published_on:'2023-05-22',wo_form_revision:'00',bank_accounts:[{currency:'TRY',bank_name:'Örnek Bank',iban:iban('TR','0001001000000000000001')}]}));
  customer=ok(await command('/sales/customers',{code_prefix:'CMM',party:{legal_name:'CMM Savunma A.Ş.',tax_id:'3333333333',addresses:[{kind:'billing',address:'Örnek Cad. 1',city:'Ankara'}]}}),201).item;
  const created=ok(await command('/sales/quotes',{customer_id:customer.id}),201).item, detail=(await get('/sales/quotes/'+created.id)).data.item;
  const updated=ok(await command(`/sales/quotes/${created.id}/actions/update`,{version:detail.version,currency:'TRY',vat_rate:'20',validity_days:30,lead_time_value:null,lead_time_unit:null,
   delivery_place:null,freight_by:null,payment_terms:null,customer_rfq_no:null,contact_name:null,contact_email:null,notes:null,lines:[{part_no:'PRT-CMM',description:'Gövde',drawing_revision:'C',quantity:'4',unit_price:'100'}]}));
  const sent=ok(await command(`/sales/quotes/${created.id}/actions/send`,{version:updated.item.version}));
  ok(await command(`/sales/quotes/${created.id}/actions/accept`,{version:sent.item.version}));
  const converted=ok(await command(`/sales/quotes/${created.id}/actions/convert-to-order`,{customer_po:'PO-CMM-1'}),201);
  let order=(await get('/sales/orders/'+converted.item.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/update`,{version:order.version,customer_po:'PO-CMM-1',order_date:order.order_date,due_date:'2031-06-01',delivery_place:null,
   freight_by:null,payment_terms:null,notes:null,lines:[{id:order.lines[0].id,quote_line_id:order.lines[0].quote_line_id,quantity:'4',due_date:null,lot_no:'LOT-CMM',
    material_grade:null,material_size:null,processes:[]}]}));
  order=(await get('/sales/orders/'+order.id)).data.item;
  ok(await command(`/sales/orders/${order.id}/actions/confirm`,{version:order.version}));
  wo=(await get('/sales/orders/'+order.id)).data.item.lines[0].work_order;
  partRevision=(await rows('SELECT part_revision_id::text AS id FROM production.work_orders WHERE id=:id',{id:wo.id}))[0].id;
 });
 await t.test('Upload: type, content, size, permission; same file is not stored twice',async()=>{
  fails(await raw('a.exe',pdf('x'),writer),'FILE_TYPE_NOT_ALLOWED',415);
  fails(await raw('a.pdf',Buffer.from('<html>'),writer),'FILE_CONTENT_MISMATCH',415);
  fails(await raw('a.pdf',pdf('x'),reader),'FORBIDDEN',403);
  fails(await raw('a.pdf',Buffer.alloc(25*1024*1024+1,'%PDF-'),writer),'FILE_TOO_LARGE',413);
  const one=ok(await raw('Gövde.pdf',pdf('A'),writer),201).file, two=ok(await raw('Gövde.pdf',pdf('A'),writer),201).file;
  assert.equal(one.id,two.id);
  const stored=(await readdir(dir,{recursive:true,withFileTypes:true})).filter(e=>e.isFile());
  assert.equal(stored.length,1);// reddedilenlerden kalıntı yok
  await assert.rejects(db.query('UPDATE core.files SET name=\'x.pdf\''),/değişmez/);
 });
 await t.test('Create, self approval blocked, concurrent approval once, reader sees only the released revision',async()=>{
  const file=ok(await raw('Gövde.pdf',pdf('A'),writer),201).file;
  const body={code:'TR-CMM',title:'Gövde resmi',category:'drawing',part_revision_id:partRevision,review_months:12,revision:'C',file_id:file.id};
  fails(await command('/quality/documents',body,{as:approver}),'FORBIDDEN',403);
  const key=randomUUID();
  doc=ok(await command('/quality/documents',body,{as:writer,key}),201).item;
  assert.equal(ok(await command('/quality/documents',body,{as:writer,key}),201).item.id,doc.id);
  fails(await command('/quality/documents',{...body,file_id:null,location:'x'},{as:writer}),'DOCUMENT_CODE_EXISTS',409);
  fails(await command('/quality/documents',{...body,code:'TR-2'},{as:writer}),'FILE_NOT_AVAILABLE',422);
  const item=await detail(doc.id,writer), pending=item.pending;
  assert.equal(item.customer.id,customer.id);// müşteri parçadan gelir
  fails(await get('/quality/documents/'+doc.id,reader),'NOT_FOUND',404);
  assert.equal((await download(pending.id,reader)).status,404);
  assert.deepEqual(await linked('work_order_id='+wo.id),[]);
  fails(await act(doc.id,'release',{version:item.version,revision_id:pending.id},writer),'DOCUMENT_SELF_APPROVAL',403);
  const both=await Promise.all([1,2].map(()=>act(doc.id,'release',{version:item.version,revision_id:pending.id},approver)));
  assert.deepEqual(both.map(r=>r.res.status).sort(),[200,409]);
  const res=await download(pending.id,reader);
  assert.equal(res.status,200);assert.match(res.headers.get('content-disposition'),/^attachment/);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),pdf('A'));
 });
 await t.test('Links: part revision, work order and customer screens; other customers excluded',async()=>{
  const spec=ok(await command('/quality/documents',{code:'SPEC-1',title:'Kaplama şartnamesi',category:'customer_spec',customer_id:customer.id,revision:'1',location:'Arşiv'},{as:writer}),201).item;
  const other=ok(await command('/sales/customers',{code_prefix:'OTH',party:{legal_name:'Diğer A.Ş.',tax_id:'4444444444',addresses:[{kind:'billing',address:'Cad. 2',city:'Ankara'}]}}),201).item;
  fails(await command('/quality/documents',{code:'X',title:'X',category:'drawing',customer_id:other.id,part_revision_id:partRevision,revision:'1',location:'x'},{as:writer}),'DOCUMENT_CUSTOMER_MISMATCH',422);
  const foreign=ok(await command('/quality/documents',{code:'SPEC-2',title:'Diğer',category:'customer_spec',customer_id:other.id,revision:'1',location:'x'},{as:writer}),201).item;
  for(const x of [spec,foreign]) {const d=await detail(x.id);ok(await act(x.id,'release',{version:d.version,revision_id:d.pending.id},approver));}
  assert.deepEqual(await linked('part_revision_id='+partRevision,reader),[['TR-CMM','C']]);
  assert.deepEqual(await linked('work_order_id='+wo.id,reader),[['TR-CMM','C'],['SPEC-1','1']]);
  assert.deepEqual(await linked('customer_id='+customer.id,reader),[['TR-CMM','C'],['SPEC-1','1']]);
  fails(await get('/quality/documents/linked?customer_id='+customer.id,await userWith('doc_none',['quality.audits.read'])),'FORBIDDEN',403);
 });
 await t.test('New revision: old stays valid until approval; reject; then superseded and hidden from reader',async()=>{
  let item=await detail(doc.id);const old=item.current;
  const add=async revision=>{const file=ok(await raw(revision+'.step',Buffer.from('ISO-10303-21;'+revision),writer),201).file;item=await detail(doc.id);ok(await act(doc.id,'revise',{version:item.version,revision,file_id:file.id,change_note:'Delik eklendi'},writer));item=await detail(doc.id);};
  await add('D');
  assert.deepEqual(await linked('part_revision_id='+partRevision),[['TR-CMM','C']]);
  assert.equal(ok(await get('/quality/documents?view=attention',approver)).items[0].code,'TR-CMM');
  fails(await act(doc.id,'obsolete',{version:item.version,reason:'x'},approver),'DOCUMENT_REVISION_PENDING',409);
  fails(await act(doc.id,'reject',{version:item.version,revision_id:item.pending.id,note:''},approver),'INVALID_DECISION_NOTE',400);
  ok(await act(doc.id,'reject',{version:item.version,revision_id:item.pending.id,note:'Tolerans eksik'},approver));
  await add('D');// reddedilen ad yeniden kullanılabilir
  ok(await act(doc.id,'release',{version:item.version,revision_id:item.pending.id},approver));
  assert.deepEqual(await linked('work_order_id='+wo.id),[['TR-CMM','D'],['SPEC-1','1']]);
  assert.deepEqual((await detail(doc.id)).revisions.map(r=>r.status),['released','rejected','obsolete']);
  assert.deepEqual((await detail(doc.id,reader)).revisions.map(r=>r.revision),['D']);
  assert.equal((await download(old.id,reader)).status,404);assert.equal((await download(old.id,approver)).status,200);
  await assert.rejects(db.query(`UPDATE quality.document_revisions SET decided_by=created_by WHERE status='released'`),/document_revisions_other_approver/);
 });
 await t.test('Review due, management review figures, obsolete, audit',async()=>{
  await db.query(`UPDATE quality.documents SET last_reviewed_on=last_reviewed_on-400 WHERE id=:id`,{replacements:{id:doc.id}});
  assert.deepEqual(ok(await get('/quality/documents?view=attention',reader)).items.map(d=>[d.code,d.review.overdue]),[['TR-CMM',true]]);
  const staffRole=(await rows(`SELECT id::text AS id FROM system.job_titles ORDER BY id LIMIT 1`))[0];
  const [staff]=await rows(`INSERT INTO system.staff(full_name,job_title_id) VALUES('Kalite Müdürü',:id) RETURNING id::text AS id`,{id:staffRole.id});
  const made=ok(await command('/quality/management-reviews',{period_from:'2026-01-01',period_to:'2026-12-31',planned_on:'2027-01-10',agenda:null,participant_staff_ids:[staff.id]}),201).item;
  assert.deepEqual(ok(await get('/quality/management-reviews/'+made.id)).item.figures.documents,{active:3,pending:0,review_overdue:1});
  let item=await detail(doc.id);
  ok(await act(doc.id,'review',{version:item.version,note:null},writer));
  item=await detail(doc.id);assert.equal(item.review.overdue,false);
  fails(await act(doc.id,'obsolete',{version:item.version,reason:'x'},writer),'FORBIDDEN',403);
  ok(await act(doc.id,'obsolete',{version:item.version,reason:'Parça üretimden kalktı'},approver));
  assert.deepEqual(await linked('work_order_id='+wo.id),[['SPEC-1','1']]);
  assert.equal((await download(item.current.id,reader)).status,404);
  fails(await act(doc.id,'review',{version:item.version+1,note:null},writer),'DOCUMENT_OBSOLETE',409);
  const actions=(await rows(`SELECT DISTINCT action FROM core.audit_logs WHERE entity_type='quality.documents' AND entity_id=:id`,{id:doc.id})).map(r=>r.action.split('.').at(-1)).sort();
  assert.deepEqual(actions,['created','obsoleted','rejected','released','reviewed','revision-added']);
 });
 await t.test('Abandoned uploads are cleaned; missing file and disabled storage fail closed',async()=>{
  const lost=ok(await raw('eski.pdf',pdf('eski'),writer),201).file;
  await db.query('ALTER TABLE core.files DISABLE TRIGGER files_guard');await db.query(`UPDATE core.files SET created_at=now()-interval '2 days' WHERE id=:id`,{replacements:{id:lost.id}});await db.query('ALTER TABLE core.files ENABLE TRIGGER files_guard');
  ok(await raw('yeni.pdf',pdf('yeni'),writer),201);
  assert.equal((await rows('SELECT id FROM core.files WHERE id=:id',{id:lost.id})).length,0);
  const released=(await detail(doc.id)).current;
  await rm(dir,{recursive:true,force:true});
  assert.equal((await download(released.id)).status,503);
  const closed=createApp({proxySigning:{secret:null,siteOrigins:[]},qualityRouter:buildQualityRouter({...deps,fileStorageDir:''})}).listen(0,'127.0.0.1');
  await new Promise(resolve=>closed.once('listening',resolve));
  try {const res=await fetch(`http://127.0.0.1:${closed.address().port}/api/v1/quality/documents/files?name=a.pdf`,{method:'POST',headers:{Origin:origin,'X-ERP-Request':'1','Content-Type':'application/octet-stream',Cookie:writer},body:pdf('x')});
   assert.deepEqual([res.status,(await res.json()).error],[503,'FILE_STORAGE_DISABLED']);}
  finally {await new Promise(resolve=>{closed.close(resolve);closed.closeAllConnections();});}
 });
});
