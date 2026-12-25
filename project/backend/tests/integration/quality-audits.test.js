// Node'un yerleşik test çalıştırıcısı.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp,rm } from 'node:fs/promises';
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
import { buildPurchasingRouter } from '../../src/modules/purchasing/index.js';
import { buildExternalRouter } from '../../src/modules/external/index.js';
import { buildStockRouter } from '../../src/modules/stock/index.js';
import { url,resetTestDatabase } from './test-db.js';
// Denetimler (K-118): plan → yapıldı → bulgular → (majör / minör DÖF ile) → kapanış; bağımsızlık uyarısı; DÖF kapanınca bulgu kapanır.
test('Quality audits: plan, perform, findings, CAPA from finding, close: SQL and HTTP integration',async t=>{
 await resetTestDatabase();
 const dir=await mkdtemp(join(tmpdir(),'erp-audit-'));
 const db=new Sequelize(url,{...settings.connectionOptions(process.env.DB_SSL==='true'),pool:{max:12,min:0}});
 const models=initModels(db);let server;
 t.after(async()=>{if(server) await new Promise(resolve=>{server.close(resolve);server.closeIdleConnections();});await db.close();await rm(dir,{recursive:true,force:true});});
 const rows=(sql,replacements={})=>db.query(sql,{replacements,type:Sequelize.QueryTypes.SELECT});
 const adminPassword='Audit-admin-password-2026!';
 await bootstrapAdmin(db,models,{email:'qa-admin@example.test',fullName:'Kalite Yöneticisi',password:adminPassword});
 const origin='http://localhost:5173',secret='qa-integration-secret-'.repeat(3),guard=requestGuard([origin]);
 const authenticate=buildAuthenticator({db,models,secret}),deps={db,guard,authenticate,requirePermission,fileStorageDir:dir};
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
 const cookie=await login('qa-admin@example.test',adminPassword);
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
 const auditOf=async id=>ok(await get('/quality/audits/'+id)).item;
 const act=(id,name,body,options)=>command(`/quality/audits/${id}/actions/${name}`,body,options);
 const istanbul=offset=>new Date(Date.now()+offset*86400000).toLocaleDateString('en-CA',{timeZone:'Europe/Istanbul'});
 let me,qualityStaff,productionStaff,inactiveStaff,reader,audit;

 await t.test('Migration: tables, permissions, foundation; CAPA source constraint',async()=>{
  me=(await get('/auth/me')).data.user;
  for(const code of ['read','create','record-finding','close']) assert.ok(me.permissions.includes('quality.audits.'+code),code);
  for(const table of ['quality.audits','quality.audit_findings']) assert.equal((await rows(`SELECT to_regclass(:table)::text AS t`,{table}))[0].t,table);
  const foundation=JSON.parse(readFileSync(new URL('../../src/config/foundation.json',import.meta.url),'utf8'));
  assert.equal((await rows(`SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1`))[0].name,foundation.migration);
  assert.ok(foundation.tables.includes('quality.audits') && foundation.tables.includes('quality.audit_findings'));
  assert.deepEqual(ok(await get('/quality/audits')).items,[]);
  // DÖF kaynağı UYG ya da bulgu: ikisi de boş olamaz.
  await assert.rejects(rows(`INSERT INTO quality.corrective_actions(number,source_type,method,title,owner_user_id) VALUES('X-1','audit_finding','8d','x',CAST(:me AS bigint)) RETURNING id`,{me:me.id}),
   /corrective_actions_source/);
  const titles=(await get('/users/job-titles')).data.items;
  qualityStaff=ok(await command('/users/staff',{full_name:'Kalite Denetçisi',employee_no:'K-10',job_title_id:titles.find(x=>x.name==='Kalite mühendisi').id}),201).item;
  productionStaff=ok(await command('/users/staff',{full_name:'Üretim Denetçisi',employee_no:'U-10',job_title_id:titles.find(x=>x.name==='Üretim müdürü').id}),201).item;
  inactiveStaff=ok(await command('/users/staff',{full_name:'Ayrılan Personel',employee_no:'A-10',job_title_id:titles.find(x=>x.name==='Operatör').id}),201).item;
  await rows(`UPDATE system.staff SET active=false WHERE id=CAST(:id AS bigint) RETURNING id`,{id:inactiveStaff.id});
  reader=await userWith('audit_reader',['quality.audits.read']);
 });

 await t.test('Plan: validation, idempotent replay, independence warning, update and permissions',async()=>{
  const body={audit_type:'internal',department:'quality',scope:'Kalite kontrol ve ölçüm cihazları',clauses:'7.1.5, 8.6',planned_on:istanbul(10),auditor_staff_id:qualityStaff.id};
  fails(await command('/quality/audits',{...body,auditor_name:'Ayşe'}),'AUDITOR_REQUIRED',400);
  fails(await command('/quality/audits',{...body,audit_type:'customer'}),'ORGANIZATION_REQUIRED',400);
  fails(await command('/quality/audits',{...body,auditor_staff_id:inactiveStaff.id}),'AUDITOR_NOT_ACTIVE',422);
  fails(await command('/quality/audits',{...body,planned_on:'2027-13-01'}),'INVALID_PLANNED_ON',400);
  assert.equal((await command('/quality/audits',body,{as:reader})).res.status,403);
  const key=randomUUID();
  const created=ok(await command('/quality/audits',body,{key}),201);
  assert.deepEqual(ok(await command('/quality/audits',body,{key}),201),created);
  audit=created.item;
  assert.match(audit.number,/^DNT-20[0-9]{2}-0001$/);
  assert.deepEqual([audit.status,audit.auditor.name,audit.auditor.department,audit.independence_warning,audit.findings],['planned','Kalite Denetçisi','quality',true,[]]);
  // Denetçi başka bölümden: uyarı kalkar. Eski sürüm reddedilir.
  fails(await act(audit.id,'update',{...body,version:audit.version+1,auditor_staff_id:productionStaff.id}),'VERSION_CONFLICT',409);
  audit=ok(await act(audit.id,'update',{...body,version:audit.version,auditor_staff_id:productionStaff.id})).item;
  assert.deepEqual([audit.auditor.name,audit.independence_warning,audit.version],['Üretim Denetçisi',false,1]);
  // Dış denetim: kuruluş ve elle yazılan denetçi adı; bağımsızlık uyarısı yok.
  const external=ok(await command('/quality/audits',{audit_type:'certification',organization:'Belgelendirme A.Ş.',department:null,scope:'AS9100D gözetim denetimi',
   planned_on:istanbul(30),auditor_name:'Baş denetçi M. Kaya'}),201).item;
  assert.deepEqual([external.auditor.staff_id,external.auditor.name,external.organization,external.independence_warning],[null,'Baş denetçi M. Kaya','Belgelendirme A.Ş.',false]);
  // Okuma izni olan görür, komut veremez.
  assert.equal(ok(await get('/quality/audits',reader)).total,2);
  assert.equal(ok(await get('/quality/audits/auditors',reader)).items.some(x=>x.id===inactiveStaff.id),false);
  assert.equal((await act(audit.id,'perform',{version:audit.version,performed_on:istanbul(0)},{as:reader})).res.status,403);
  // Planlıyken iptal (gerekçeli); iptal edilen değişmez.
  const cancelled=ok(await act(external.id,'cancel',{version:external.version,reason:'Denetim kuruluşu tarihi değiştirdi'})).item;
  assert.deepEqual([cancelled.status,cancelled.cancelled.reason],['cancelled','Denetim kuruluşu tarihi değiştirdi']);
  fails(await act(external.id,'perform',{version:cancelled.version,performed_on:istanbul(0)}),'AUDIT_NOT_PLANNED',409);
  assert.deepEqual(ok(await get('/quality/audits')).items.map(x=>x.id),[audit.id]);
  assert.equal(ok(await get('/quality/audits?status=all&type=certification')).items[0].id,external.id);
 });

 await t.test('Perform: no findings before, future date refused, plan locked after',async()=>{
  fails(await act(audit.id,'record-finding',{version:audit.version,kind:'minor',description:'x'}),'AUDIT_NOT_PERFORMED',409);
  fails(await act(audit.id,'perform',{version:audit.version,performed_on:istanbul(2)}),'PERFORMED_IN_FUTURE',422);
  audit=ok(await act(audit.id,'perform',{version:audit.version,performed_on:istanbul(0),summary:'Ölçüm cihazları ve kontrol kayıtları incelendi.'})).item;
  assert.deepEqual([audit.status,audit.performed.on,audit.performed.by],['performed',istanbul(0),'Kalite Yöneticisi']);
  fails(await act(audit.id,'update',{version:audit.version,audit_type:'internal',scope:'x',planned_on:istanbul(1),auditor_name:'x'}),'AUDIT_NOT_PLANNED',409);
  fails(await act(audit.id,'cancel',{version:audit.version,reason:'x'}),'AUDIT_NOT_PLANNED',409);
 });

 let major,minor,observation;
 await t.test('Findings: sequence, concurrent entry, manual close only for observations, audit close blocked while open',async()=>{
  audit=ok(await act(audit.id,'record-finding',{version:audit.version,kind:'major',clause:'7.1.5',description:'Kalibrasyonu geçmiş mikrometre üretimde kullanılıyor'}),201).item;
  // Aynı sürümle iki eşzamanlı giriş: biri kaydolur, diğeri sürüm çakışması alır.
  const [a,b]=await Promise.all([
   act(audit.id,'record-finding',{version:audit.version,kind:'minor',clause:'8.5.1',description:'Föyde revizyon tarihi eksik'}),
   act(audit.id,'record-finding',{version:audit.version,kind:'minor',clause:'8.5.1',description:'Föyde revizyon tarihi eksik'})]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  audit=await auditOf(audit.id);
  audit=ok(await act(audit.id,'record-finding',{version:audit.version,kind:'observation',description:'Takım dolabı etiketleri soluk'}),201).item;
  [major,minor,observation]=audit.findings;
  assert.deepEqual(audit.findings.map(f=>[f.sequence,f.kind,f.capa_required,f.status]),[[1,'major',true,'open'],[2,'minor',true,'open'],[3,'observation',false,'open']]);
  fails(await act(audit.id,'close-finding',{version:audit.version,finding_id:major.id,note:'Düzeltildi'}),'FINDING_NEEDS_CAPA',422);
  fails(await act(audit.id,'close',{version:audit.version,note:null}),'FINDINGS_OPEN',422);
  fails(await act(audit.id,'close-finding',{version:audit.version,finding_id:'999999',note:'x'}),'INVALID_FINDING',422);
  audit=ok(await act(audit.id,'close-finding',{version:audit.version,finding_id:observation.id,note:'Etiketler yenilendi'})).item;
  assert.deepEqual([audit.findings[2].status,audit.findings[2].closed.note],['closed','Etiketler yenilendi']);
  fails(await act(audit.id,'update-finding',{version:audit.version,finding_id:observation.id,kind:'observation',description:'x'}),'FINDING_CLOSED',409);
  audit=ok(await act(audit.id,'update-finding',{version:audit.version,finding_id:minor.id,kind:'minor',clause:'7.5.3',description:'Föyde revizyon tarihi ve onay eksik'})).item;
  assert.deepEqual([audit.findings[1].clause,audit.findings[1].description],['7.5.3','Föyde revizyon tarihi ve onay eksik']);
  assert.deepEqual(ok(await get('/quality/audits')).items[0].findings,{total:3,open:2,major:1,minor:1});
 });

 await t.test('CAPA from finding: one per finding, finding locked; closing the CAPA closes the finding; cancelled CAPA leaves it open',async()=>{
  const open=(findingId,title)=>command('/quality/corrective-actions',{audit_finding_id:findingId,title,owner_user_id:me.id});
  fails(await command('/quality/corrective-actions',{audit_finding_id:major.id,nonconformance_id:'1',title:'x',owner_user_id:me.id}),'INVALID_SOURCE',400);
  fails(await open(observation.id,'x'),'FINDING_CLOSED',409);
  fails(await open('999999','x'),'FINDING_NOT_FOUND',422);
  // Eşzamanlı iki DÖF açılışı: yalnız biri açılır.
  const [a,b]=await Promise.all([open(major.id,'Kalibrasyon takibi'),open(major.id,'Kalibrasyon takibi')]);
  assert.deepEqual([a.res.status,b.res.status].sort(),[201,409]);
  let capa=(a.res.status===201?a:b).data.item;
  assert.deepEqual([capa.source_type,capa.audit_finding.audit.number,capa.audit_finding.sequence,capa.steps.find(s=>s.code==='D2').content],
   ['audit_finding',audit.number,1,'Kalibrasyonu geçmiş mikrometre üretimde kullanılıyor']);
  assert.equal(ok(await get('/quality/corrective-actions?q='+audit.number)).items[0].id,capa.id);
  audit=await auditOf(audit.id);
  assert.deepEqual([audit.findings[0].capa.number,audit.findings[0].capa.status],[capa.number,'open']);
  fails(await act(audit.id,'update-finding',{version:audit.version,finding_id:major.id,kind:'observation',description:'x'}),'FINDING_HAS_CAPA',409);
  // 8D adımları, etkin kararı ve kapanış: bulgu kapanır, denetimin sürümü artar.
  for(const s of capa.steps) capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/save-step`,{version:capa.version,code:s.code,content:s.code+' içeriği',completed:true})).item;
  capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/verify-effectiveness`,{version:capa.version,result:'effective',note:'Cihazlar takipte'})).item;
  const before=(await auditOf(audit.id)).version;
  capa=ok(await command(`/quality/corrective-actions/${capa.id}/actions/close`,{version:capa.version,note:null})).item;
  assert.equal(capa.audit_finding.status,'closed');
  audit=await auditOf(audit.id);
  assert.deepEqual([audit.findings[0].status,audit.findings[0].closed.note,audit.version],['closed',`DÖF ${capa.number} kapandı.`,before+1]);
  // Minör bulgunun DÖF'ü iptal edilirse bulgu açık kalır, yeni DÖF açılabilir.
  let second=ok(await open(minor.id,'Föy onayı'),201).item;
  ok(await command(`/quality/corrective-actions/${second.id}/actions/cancel`,{version:second.version,reason:'Yanlış sorumlu'}));
  audit=await auditOf(audit.id);
  assert.deepEqual([audit.findings[1].status,audit.findings[1].capa],['open',null]);
  second=ok(await open(minor.id,'Föy onayı'),201).item;
  for(const s of second.steps) second=ok(await command(`/quality/corrective-actions/${second.id}/actions/save-step`,{version:second.version,code:s.code,content:'tamam',completed:true})).item;
  second=ok(await command(`/quality/corrective-actions/${second.id}/actions/verify-effectiveness`,{version:second.version,result:'effective',note:'Föyler onaylı'})).item;
  ok(await command(`/quality/corrective-actions/${second.id}/actions/close`,{version:second.version,note:null}));
  const audits=await rows(`SELECT action FROM core.audit_logs WHERE entity_type='quality.audits' AND entity_id=:id ORDER BY id`,{id:audit.id});
  assert.equal(audits.filter(x=>x.action==='quality.audit.finding-closed').length,3);
 });

 await t.test('Files (K-131): upload, attach, download, remove, permissions; attention view',async()=>{
  const upload=(name,content,as=cookie)=>fetch(base+'/quality/audits/files?name='+encodeURIComponent(name),{method:'POST',headers:{Origin:origin,'X-ERP-Request':'1','Content-Type':'application/octet-stream',Cookie:as},body:content});
  const pdf='%PDF-1.4 rapor';
  assert.equal((await upload('rapor.pdf',pdf,reader)).status,403);
  assert.equal((await upload('rapor.pdf','değil')).status,415);
  const uploaded=await upload('Denetim raporu.pdf',pdf);assert.equal(uploaded.status,201);
  const file=(await uploaded.json()).file;
  audit=await auditOf(audit.id);
  assert.deepEqual([audit.files,audit.uploads_enabled],[[],true]);
  fails(await act(audit.id,'add-file',{version:audit.version,description:'x'}),'DOCUMENT_FILE_REQUIRED');
  assert.equal((await act(audit.id,'add-file',{version:audit.version,file_id:file.id},{as:reader})).res.status,403);
  const key=randomUUID(),body={version:audit.version,file_id:file.id,description:'Kuruluşun raporu'};
  audit=ok(await act(audit.id,'add-file',body,{key}),201).item;
  assert.equal((await act(audit.id,'add-file',body,{key})).res.status,201);// tekrar istek ikinci kayıt açmaz
  audit=await auditOf(audit.id);
  assert.deepEqual(audit.files.map(f=>[f.file.name,f.description,f.created_by]),[['Denetim raporu.pdf','Kuruluşun raporu','Kalite Yöneticisi']]);
  fails(await act(audit.id,'add-file',{version:audit.version,file_id:file.id}),'FILE_NOT_AVAILABLE',422);// bağlı dosya ikinci kez bağlanmaz
  const download=await fetch(base+'/quality/audits/files/'+audit.files[0].id+'/file',{headers:{Origin:origin,'X-ERP-Request':'1',Cookie:reader}});
  assert.deepEqual([download.status,await download.text()],[200,pdf]);
  // Eski yüklemelerin temizliği denetime bağlı dosyayı silmez, bağlanmamışı siler.
  const orphan=(await (await upload('bos.pdf','%PDF-1.4 sahipsiz')).json()).file;
  await db.query('ALTER TABLE core.files DISABLE TRIGGER files_guard');
  await db.query(`UPDATE core.files SET created_at=now()-interval '2 days'`);
  await db.query('ALTER TABLE core.files ENABLE TRIGGER files_guard');
  assert.equal((await upload('yeni.pdf','%PDF-1.4 yeni')).status,201);
  assert.deepEqual((await rows(`SELECT id::text AS id FROM core.files WHERE id IN (CAST(:a AS bigint),CAST(:b AS bigint))`,{a:file.id,b:orphan.id})).map(x=>x.id),[file.id]);
  audit=ok(await act(audit.id,'add-file',{version:audit.version,location:'Kalite dolabı, klasör 3'}),201).item;
  assert.equal((await get('/quality/audits/files/'+audit.files[1].id+'/file')).res.status,404);
  const removed=audit.files[0].id;
  audit=ok(await act(audit.id,'remove-file',{version:audit.version,audit_file_id:removed})).item;
  assert.deepEqual(audit.files.map(f=>f.location),['Kalite dolabı, klasör 3']);
  fails(await act(audit.id,'remove-file',{version:audit.version,audit_file_id:removed}),'INVALID_FILE',422);
  assert.equal((await get('/quality/audits/files/'+removed+'/file')).res.status,404);
  assert.equal((await rows(`SELECT count(*)::int AS n FROM core.audit_logs WHERE action IN ('quality.audit.file-added','quality.audit.file-removed')`))[0].n,3);
  // Kalite ana ekranı: geciken, 30 gün içindeki ve kapanmamış denetim görünür; daha uzak plan ve iptal görünmez.
  const plan=async offset=>ok(await command('/quality/audits',{audit_type:'internal',scope:'Plan '+offset,planned_on:istanbul(offset),auditor_name:'Denetçi'}),201).item;
  const late=await plan(-3),near=await plan(30),far=await plan(31);
  assert.deepEqual(ok(await get('/quality/audits?status=attention',reader)).items.map(x=>x.id).sort(),[audit.id,late.id,near.id].sort());
  for(const x of [late,near,far]) ok(await act(x.id,'cancel',{version:x.version,reason:'Deneme'}));
  assert.deepEqual(ok(await get('/quality/audits?status=attention')).items.map(x=>x.id),[audit.id]);
  fails(await act(far.id,'add-file',{version:far.version+1,location:'x'}),'AUDIT_FILES_LOCKED',409);
 });

 await t.test('Close: all findings closed; closed audit is read-only',async()=>{
  audit=await auditOf(audit.id);
  assert.ok(audit.findings.every(f=>f.status==='closed'));
  assert.equal((await act(audit.id,'close',{version:audit.version,note:null},{as:reader})).res.status,403);
  audit=ok(await act(audit.id,'close',{version:audit.version,note:'Bütün bulgular kapandı'})).item;
  assert.deepEqual([audit.status,audit.closed.note],['closed','Bütün bulgular kapandı']);
  fails(await act(audit.id,'record-finding',{version:audit.version,kind:'minor',description:'x'}),'AUDIT_NOT_PERFORMED',409);
  fails(await act(audit.id,'add-file',{version:audit.version,location:'x'}),'AUDIT_FILES_LOCKED',409);
  assert.equal((await auditOf(audit.id)).files.length,1);// kapanan denetimin dosyaları okunur
  assert.deepEqual(ok(await get('/quality/audits')).items,[]);
  assert.equal(ok(await get('/quality/audits?status=closed')).items[0].id,audit.id);
  // Planlanan diğer kalite kaynakları hâlâ 501.
  assert.equal((await get('/quality/inspections')).res.status,501);
 });
});
