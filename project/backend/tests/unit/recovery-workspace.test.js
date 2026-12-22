import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import express from 'express';
import {createWorkspace,workspaceAvailable} from '../../src/modules/backups/recovery-workspace.js';
import {createRecoveryJobs} from '../../src/modules/backups/recovery-jobs.js';
import {buildBackupRouter} from '../../src/modules/backups/index.js';
import {requirePermission} from '../../src/modules/auth/policies.js';
import {HttpError} from '../../src/core/http-error.js';
const original='erp_check_'+'a'.repeat(20),sourceId='7123456789012345678',targetId='8123456789012345678';
async function fixture(t,options={}){
 const root=await fs.mkdtemp(join(tmpdir(),'recovery-workspace-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const config={RECOVERY_ENABLED:'true',RECOVERY_CLUSTER_ID:targetId,RECOVERY_SOURCE_CLUSTER_ID:sourceId,RESTORE_LOCAL_URL:'postgresql://recover:test@127.0.0.1:55432/postgres?sslmode=disable',DATABASE_URL:'postgresql://source:test@127.0.0.1:5432/erp_local',BACKUP_DIR:join(root,'backup'),BACKUP_KEY_FILE:join(root,'key'),RESTORE_DOCUMENT_DIR:join(root,'restore')};
 await fs.mkdir(config.BACKUP_DIR);await fs.mkdir(config.RESTORE_DOCUMENT_DIR);await fs.writeFile(config.BACKUP_KEY_FILE,'not-a-real-key');await fs.mkdir(join(config.RESTORE_DOCUMENT_DIR,original,'documents'),{recursive:true});await fs.writeFile(join(config.RESTORE_DOCUMENT_DIR,original,'documents','drawing.pdf'),'example');
 const calls=[],migrated=[],created=new Set([original]);
 const query=async(env,sql)=>{calls.push({env,sql});if(sql.includes('pg_control_system'))return env.PGPORT==='5432'?sourceId:targetId;if(sql.includes('rolcreatedb'))return 'ok';if(sql.includes('pg_database'))return options.unsafeOwner?'unsafe':'ok';if(sql.includes('unnest(ARRAY'))return options.missingTable?'1':'0';if(sql.includes('to_regclass'))return 'yes';if(sql.includes('count(*)'))return options.changed&&env.PGDATABASE!==original?'4':'3';if(sql.includes('json_agg'))return JSON.stringify([{code:'A',title:'Fixture',status:'active',password_hash:'not allowed'}]);throw Error('unexpected sql');};
 const check=async(env,name)=>{assert.equal(env.PGPORT,'55432');assert(created.has(name));const missing=name===original?8:0;return {tables:79+(missing?0:8),migrationCount:53-missing,missingMigrations:missing,unknownMigrations:options.unknown&&name===original?1:0,compatible:!missing};};
 const run=async(cmd,args,env)=>{calls.push({cmd,args,env});assert.equal(env.PGPORT,'55432');if(cmd==='createdb'){assert(args.includes('--template='+original));created.add(args.at(-1));}else if(cmd==='dropdb'){assert.notEqual(args.at(-1),original);created.delete(args.at(-1));}else throw Error('unexpected command');};
 const migrate=async(c,name,env)=>{assert.notEqual(name,original);assert.equal(env.PGPORT,'55432');migrated.push(name);if(options.migrationFail)throw Error('fixture migration failed');};
 const workspace=createWorkspace(config,{query,check,run,migrate});
 const job={id:randomUUID(),actor:'1',name:'manual-'+randomUUID()+'.erp',status:'restored',result:{target:original,documents:1,unknownMigrations:0}};
 return {root,config,calls,migrated,created,workspace,job};
}
test('Önizleme sabit alanlar, salt okunur PG oturumu, belge özeti; canlı DB sorgulanmaz (yalnız kimlik kontrolü)',async t=>{
 const {workspace,job,calls}=await fixture(t);const r=await workspace.preview(job);assert.equal(r.sections.length,6);assert.equal(r.sections[0].count,'3');assert.deepEqual(r.sections[0].rows,[{code:'A',title:'Fixture',status:'active'}]);assert.equal(r.documentCount,1);assert.match(r.documents[0].sha256,/^[a-f0-9]{64}$/);
 for(const {env,sql} of calls)if(env.PGPORT==='5432')assert(sql.includes('pg_control_system'));else if(env.PGDATABASE===original)assert.match(env.PGOPTIONS,/default_transaction_read_only=on/);
 await assert.rejects(workspace.preview({...job,result:{...job.result,target:'erp_local'}}));
});
test('Orijinal geri yükleme korunur, yeni DB ve belge kopyası hazırlanır, migration yalnız yeni DB',async t=>{
 const {workspace,job,config,migrated,created}=await fixture(t);const result=await workspace.prepare(job);assert.equal(result.compatible,true);assert.equal(result.migrationCount,53);assert.deepEqual(migrated,[result.target]);assert(created.has(original));assert(created.has(result.target));assert.equal(await fs.readFile(join(config.RESTORE_DOCUMENT_DIR,result.target,'documents','drawing.pdf'),'utf8'),'example');
});
test('Tanınmayan migration kopya oluşturmaz, yanlış sahip reddedilir',async t=>{
 const a=await fixture(t,{unknown:true});await assert.rejects(a.workspace.prepare(a.job),e=>e.code==='RECOVERY_MIGRATION_UNKNOWN');assert.equal(a.created.size,1);
 const b=await fixture(t,{unsafeOwner:true});await assert.rejects(b.workspace.preview(b.job),e=>e.code==='RECOVERY_WORKSPACE_INVALID');
});
test('Başarısız migration veya iş verisi farkında sadece yeni kopya temizlenir',async t=>{
 for(const options of [{migrationFail:true},{changed:true},{missingTable:true}]){const f=await fixture(t,options);await assert.rejects(f.workspace.prepare(f.job));assert.deepEqual([...f.created],[original]);assert.deepEqual(await fs.readdir(f.config.RESTORE_DOCUMENT_DIR),[original]);}
});
test('Üretimde çalışma alanı açılamaz, yalnız açık yerel seçenek',async t=>{
 const {workspace,job}=await fixture(t);assert.equal(workspaceAvailable({NODE_ENV:'production',RECOVERY_WORKSPACE_ENABLED:'true'}),false);assert.equal(workspaceAvailable({NODE_ENV:'development',RECOVERY_WORKSPACE_ENABLED:'true'}),true);await assert.rejects(workspace.open(job),e=>e.code==='RECOVERY_WORKSPACE_DISABLED');
});
async function stored(t){
 const f=await fixture(t);const folder=join(f.config.BACKUP_DIR,'.recovery-jobs',f.job.id);await fs.mkdir(folder,{recursive:true});await fs.writeFile(join(folder,'state.json'),JSON.stringify({...f.job,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}));
 const audit=[],open=async()=>({recoveryReady:async()=>true});const jobs=await createRecoveryJobs(f.config,open,{workspace:f.workspace,audit:async(event)=>audit.push(event)});return {...f,jobs,audit,open};
}
async function finish(jobs,id){for(let i=0;i<200;i++){const job=await jobs.get('1',id);if(job.preparation?.status==='prepared'||job.preparation?.status==='failed'){await new Promise(r=>setTimeout(r,15));return job;}await new Promise(r=>setTimeout(r,10));}assert.fail('prepare not finished');}
test('Hazırlık kalıcı, iş sahibi izolasyonu ve idempotent tekrar; geçmiş denetlenir',async t=>{
 const {jobs,job,audit,config,workspace,open}=await stored(t);await assert.rejects(jobs.preview('2',job.id),e=>e.status===404);await assert.rejects(jobs.prepare('2',job.id),e=>e.status===404);await jobs.preview('1',job.id);const accepted=await jobs.prepare('1',job.id);assert.equal(accepted.preparation.status,'preparing');const result=await finish(jobs,job.id);assert.equal(result.preparation.status,'prepared');assert.equal((await jobs.prepare('1',job.id)).preparation.target,result.preparation.target);const reopened=await createRecoveryJobs(config,open,{workspace});assert.equal((await reopened.get('1',job.id)).preparation.target,result.preparation.target);assert.deepEqual(audit,['previewed','preparation-started','preparation-prepared']);
});
test('HTTP önizleme özel izin ister; hazırlama ve çalışma alanı yeniden parola/onay ister',async t=>{
 const {jobs,job,open}=await stored(t);const app=express();app.use(express.json());let confirmations=0;
 app.use(buildBackupRouter({guard:(q,r,n)=>n(),authenticate:(q,r,n)=>{q.auth={id:'1',roles:['system_admin'],permissions:['audit.audit-logs.read',...(q.get('X-Allow')?['backups.recovery.execute']:[])],must_change_password:false};n();},requirePermission,confirmRecovery:async q=>{confirmations++;if(q.body.password!=='fixture')throw new HttpError(422,'CURRENT_PASSWORD_INVALID');}},open,async()=>jobs));app.use((e,q,r,n)=>r.status(e.status||500).json({error:e.code}));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>server.close());const url='http://127.0.0.1:'+server.address().port+'/recovery/jobs/'+job.id;
 assert.equal((await fetch(url+'/preview')).status,403);assert.equal((await fetch(url+'/preview',{headers:{'X-Allow':'1'}})).status,200);
 const post=(path,body,allow=true)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',...(allow?{'X-Allow':'1'}:{})},body:JSON.stringify(body)});
 assert.equal((await post('/prepare',{confirmed:true,password:'fixture'},false)).status,403);assert.equal((await post('/prepare',{confirmed:false})).status,400);assert.equal((await post('/prepare',{confirmed:true,password:'bad'})).status,422);assert.equal((await post('/prepare',{confirmed:true,password:'fixture'})).status,202);await finish(jobs,job.id);assert.equal((await post('/workspace/open',{confirmed:true,password:'bad'})).status,422);assert.equal(confirmations,3);
});
test('Migration ayarı canlı URL veya aynı küme için hiçbir bağlantı açmadan reddeder',async()=>{
 const {createRequire}=await import('node:module');const read=createRequire(import.meta.url)('../../config/recovery-migration.cjs');const keys=['RECOVERY_MIGRATION_URL','RECOVERY_MIGRATION_CLUSTER','RECOVERY_MIGRATION_SOURCE_CLUSTER'];const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{process.env.RECOVERY_MIGRATION_CLUSTER=targetId;process.env.RECOVERY_MIGRATION_SOURCE_CLUSTER=sourceId;process.env.RECOVERY_MIGRATION_URL='postgresql://source:test@127.0.0.1:5432/erp_local?sslmode=disable';await assert.rejects(read(),/RECOVERY_MIGRATION_REFUSED/);process.env.RECOVERY_MIGRATION_URL='postgresql://recover:test@127.0.0.1:55432/'+original+'?sslmode=disable';process.env.RECOVERY_MIGRATION_SOURCE_CLUSTER=targetId;await assert.rejects(read(),/RECOVERY_MIGRATION_REFUSED/);}finally{for(const k of keys)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}
});
test('İş sahibi olmayan veya başka çalışma alanı kilitliyken açma reddedilir',async t=>{
 const {jobs,job,config}=await stored(t);await jobs.prepare('1',job.id);await finish(jobs,job.id);await assert.rejects(jobs.openWorkspace('2',job.id),e=>e.status===404);await fs.mkdir(join(config.BACKUP_DIR,'.recovery-jobs','.workspace'));await assert.rejects(jobs.openWorkspace('1',job.id),e=>e.code==='RECOVERY_WORKSPACE_BUSY');
});
