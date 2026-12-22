import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import express from 'express';
import {vault,pgOptions} from '../../src/modules/backups/service.js';
import {recoveryTarget} from '../../src/modules/backups/recovery-isolation.js';
import {createRecoveryJobs} from '../../src/modules/backups/recovery-jobs.js';
import {buildBackupRouter} from '../../src/modules/backups/index.js';
import {requirePermission} from '../../src/modules/auth/policies.js';
import {HttpError} from '../../src/core/http-error.js';
import {createAuthService} from '../../src/modules/auth/service.js';
import {hashPassword} from '../../src/modules/auth/password.js';
const sourceId='7123456789012345678',targetId='8123456789012345678';
const data=Buffer.from('PGDMP'+ 'fixture '.repeat(1000));
const migrations=(await readdir(new URL('../../migrations/',import.meta.url))).filter(x=>/^\d{14}-.+\.js$/.test(x)).sort();
async function setup(t,{failRestore=false}={}){
 const root=await mkdtemp(join(tmpdir(),'recovery-test-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const config={BACKUP_DIR:join(root,'backup'),BACKUP_KEY_FILE:join(root,'key'),BACKUP_DOCUMENT_DIR:join(root,'docs'),RESTORE_DOCUMENT_DIR:join(root,'restore'),DATABASE_URL:'postgres://source@127.0.0.1:5432/live',RESTORE_LOCAL_URL:'postgres://recover@127.0.0.1:5544/postgres',RECOVERY_ENABLED:'true',RECOVERY_CLUSTER_ID:targetId,RECOVERY_SOURCE_CLUSTER_ID:sourceId};
 for(const path of [config.BACKUP_DIR,config.BACKUP_DOCUMENT_DIR,config.RESTORE_DOCUMENT_DIR])await mkdir(path);
 await writeFile(config.BACKUP_KEY_FILE,'ab'.repeat(32));await writeFile(join(config.BACKUP_DOCUMENT_DIR,'A.pdf'),'fixture A');await writeFile(join(config.BACKUP_DOCUMENT_DIR,'B.pdf'),'fixture B');
 const calls=[];
 const query=async(env,sql)=>{if(sql.includes('pg_control_system'))return env.PGPORT==='5432'?sourceId:targetId;if(sql.includes('rolcreatedb'))return 'ok';if(sql.includes('SequelizeMeta'))return migrations.join('\n');if(sql.includes('information_schema.tables'))return '79';throw Error('UNEXPECTED_QUERY');};
 const run=async(cmd,args,env,streams)=>{calls.push({cmd,args,port:env.PGPORT});if(cmd==='pg_dump')await pipeline(Readable.from([data]),...streams.output);if(cmd==='pg_restore'){assert.deepEqual(await readFile(args.at(-1)),data);if(failRestore)throw Error('PG_FAILURE');}};
 const open=()=>vault(config,run,query),v=await open();
 const name=await v.create('1');
 const audit=[];const jobs=await createRecoveryJobs(config,open,{audit:async(event,job)=>audit.push([event,job.id])});
 return {config,query,run,v,name,open,calls,jobs,audit};
}
async function terminal(jobs,id,actor='1'){
 for(let i=0;i<250;i++){const j=await jobs.get(actor,id);if(['restored','failed'].includes(j.status)){await new Promise(r=>setTimeout(r,15));return j;}await new Promise(r=>setTimeout(r,10));}assert.fail('job did not finish');
}
test('Küme kimliği aynı, yanlış veya yetkili rol tehlikeli ise reddet',async t=>{
 const {config,query}=await setup(t);
 assert.equal((await recoveryTarget(config,pgOptions,query)).PGPORT,'5544');
 await assert.rejects(recoveryTarget({...config,RECOVERY_ENABLED:'false'},pgOptions,query));
 await assert.rejects(recoveryTarget({...config,RECOVERY_CLUSTER_ID:sourceId},pgOptions,query));
 await assert.rejects(recoveryTarget({...config,RECOVERY_SOURCE_CLUSTER_ID:targetId},pgOptions,query));
 await assert.rejects(recoveryTarget(config,pgOptions,async(env,sql)=>sql.includes('rolcreatedb')?'unsafe':query(env,sql)));
 await assert.rejects(recoveryTarget({...config,RESTORE_LOCAL_URL:'postgres://recover@remote/postgres'},pgOptions,query));
 const {DATABASE_URL,...offline}=config;assert.equal((await recoveryTarget(offline,pgOptions,query)).PGPORT,'5544');
 await assert.rejects(recoveryTarget({...offline,RECOVERY_SOURCE_CLUSTER_ID:''},pgOptions,query));
});
test('Gerçek şifreli arşiv sunucu yedeğinden yalnız izole hedefe açılır, 2 belge çıkar',async t=>{
 const {v,name,calls,config}=await setup(t);
 const result=await v.restoreIsolated('1',name);
 assert.equal(result.documents,2);assert.equal(result.tables,79);assert.equal(result.compatible,true);
 assert.match(result.target,/^erp_check_[a-f0-9]{20}$/);
 assert.equal(calls.filter(x=>x.cmd==='createdb'||x.cmd==='pg_restore').every(x=>x.port==='5544'),true);
 assert.equal(await readFile(join(config.RESTORE_DOCUMENT_DIR,result.target,'documents','A.pdf'),'utf8'),'fixture A');
 assert.equal(await readFile(join(config.RESTORE_DOCUMENT_DIR,result.target,'documents','B.pdf'),'utf8'),'fixture B');
 await assert.rejects(readFile(join(config.RESTORE_DOCUMENT_DIR,result.target,'database.dump')));
});
test('Kurtarma PG hatasında yalnız oluşturulan izole DB temizlenir',async t=>{
 const {v,name,calls,config}=await setup(t,{failRestore:true});await assert.rejects(v.restoreIsolated('1',name));
 const create=calls.find(x=>x.cmd==='createdb'),drop=calls.find(x=>x.cmd==='dropdb');assert.equal(drop.args.at(-1),create.args.at(-1));assert.equal(drop.port,'5544');assert.deepEqual(await readdir(config.RESTORE_DOCUMENT_DIR),[]);
});
test('Bozuk GCM arşivi ve yanlış orijinal ad PG işlemine ulaşmaz',async t=>{
 const {v,name,config,calls}=await setup(t);const path=join(config.BACKUP_DIR,name),bytes=await readFile(path);bytes[50]^=1;await writeFile(path,bytes);
 await assert.rejects(v.restoreIsolated('1',name));assert.equal(calls.length,1);
});
test('Kurtarma işi kalıcı, tekrar aynı iş ve aktör izolasyonu',async t=>{
 const {jobs,name,calls,audit}=await setup(t);const id=randomUUID(),body={id,source:'server',name};
 const accepted=await jobs.start('1',body);assert.equal(accepted.status,'running');
 await assert.rejects(jobs.get('2',id),e=>e.status===404);await assert.rejects(jobs.start('2',body),e=>e.status===404);
 const result=await terminal(jobs,id);assert.equal(result.status,'restored');assert.equal((await jobs.start('1',body)).result.target,result.result.target);
 assert.equal(calls.filter(x=>x.cmd==='createdb').length,1);assert.deepEqual(audit.map(x=>x[0]),['started','restored']);
});
test('Yüklenen dosya orijinal adı ile doğrulanır, geri yüklenir, özel geçici dosya silinir',async t=>{
 const {jobs,name,config}=await setup(t);const id=randomUUID(),bytes=await readFile(join(config.BACKUP_DIR,name));
 await assert.rejects(jobs.upload('1',id,'../key',Readable.from([bytes]),bytes.length));
 await assert.rejects(jobs.upload('1',id,name,Readable.from([bytes]),29),e=>e.status===413);
 const job=await jobs.upload('1',id,name,Readable.from([bytes]),bytes.length);assert.equal(job.status,'uploaded');
 await assert.rejects(jobs.verify('2',{id,name,source:'upload'}),e=>e.status===404);
 assert.equal((await jobs.verify('1',{id,name,source:'upload'})).documents,2);
 await jobs.start('1',{id,name,source:'upload'});assert.equal((await terminal(jobs,id)).status,'restored');
 await assert.rejects(readFile(join(config.BACKUP_DIR,'.recovery-jobs',id,'archive.erp')));
 assert.deepEqual(await readFile(join(config.BACKUP_DIR,name)),bytes);
});
test('Sahip olmadığı yükleme silinemez; iptal edilen yükleme ana yedeği silmez',async t=>{
 const {jobs,name,config}=await setup(t),bytes=await readFile(join(config.BACKUP_DIR,name)),id=randomUUID();
 await jobs.upload('1',id,name,Readable.from([bytes]),bytes.length);
 await assert.rejects(jobs.removeUpload('2',id),e=>e.status===404);await jobs.removeUpload('1',id);
 assert.equal((await jobs.list('1')).length,0);assert.deepEqual(await readFile(join(config.BACKUP_DIR,name)),bytes);
});
test('Kurtarma eşzamanlı işlerden yalnız birini kabul eder',async t=>{
 const {jobs,name}=await setup(t);const a=randomUUID(),b=randomUUID();
 const result=await Promise.allSettled([jobs.start('1',{id:a,source:'server',name}),jobs.start('1',{id:b,source:'server',name})]);
 assert.equal(result.filter(x=>x.status==='fulfilled').length,1);assert.equal(result.filter(x=>x.reason?.status===409).length,1);
 await terminal(jobs,result.find(x=>x.status==='fulfilled').value.id);
});
test('HTTP kurtarma: ayrı izin, onay ve parola zorunlu; kabul edilen iş 202',async t=>{
 const {jobs,name,v}=await setup(t);const app=express();app.use(express.json());
 const pass=(req,res,next)=>next();let passwordChecks=0;
 app.use(buildBackupRouter({guard:pass,authenticate:(req,res,next)=>{req.auth={id:'1',roles:['system_admin'],permissions:['audit.audit-logs.read',...(req.get('X-Allow')?['backups.recovery.execute']:[])],must_change_password:false};next();},requirePermission,confirmRecovery:async(req)=>{passwordChecks++;if(req.body.password!=='fixture-password')throw new HttpError(422,'CURRENT_PASSWORD_INVALID');}},async()=>v,async()=>jobs));
 app.use((e,req,res,next)=>res.status(e.status||500).json({error:e.code}));const server=app.listen(0,'127.0.0.1');await new Promise(ok=>server.once('listening',ok));t.after(()=>server.close());const url='http://127.0.0.1:'+server.address().port+'/recovery/jobs';
 const id=randomUUID(),body={id,name,source:'server',confirmed:true,password:'fixture-password'};
 const post=(value,allow=true)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...(allow?{'X-Allow':'1'}:{})},body:JSON.stringify(value)});
 assert.equal((await post(body,false)).status,403);assert.equal((await post({...body,confirmed:false})).status,400);assert.equal(passwordChecks,0);
 assert.equal((await post({...body,password:'bad'})).status,422);assert.equal((await post(body)).status,202);assert.equal(passwordChecks,2);await terminal(jobs,id);
});
test('Parola doğrulaması mevcut auth deneme sınırını ve izinleri tekrar kontrol eder',async()=>{
 const password='fixture-password-123',hash=await hashPassword(password),events=[];
 const user={active:true,password_hash:hash,must_change_password:false};let allowed=true,rate=true;
 const repo={reserveAttempt:async()=>rate,findCredentialsById:async()=>user,transaction:fn=>fn({}),findUserById:async()=>user,access:async()=>({roles:['system_admin'],permissions:allowed?['audit.audit-logs.read','backups.recovery.execute']:[]}),recordOutcome:async(...args)=>events.push(args[2]),audit:async entry=>events.push(entry.action)};
 const auth=createAuthService(repo,'fixture-secret-not-production'),confirm=()=>auth.confirmRecovery({id:'1'},password,'127.0.0.1','test-request',randomUUID());
 await confirm();assert.deepEqual(events,['success','backup.recovery.authorized']);allowed=false;await assert.rejects(confirm(),e=>e.status===422);rate=false;await assert.rejects(confirm(),e=>e.status===429);
});
test('Dosya adı değiştirilmiş şifreli arşiv doğrulanmaz, doğru adla yükleme yapılabilir',async t=>{
 const {jobs,name,config,calls}=await setup(t),bytes=await readFile(join(config.BACKUP_DIR,name));const wrong='manual-'+randomUUID()+'.erp',id=randomUUID();
 await jobs.upload('1',id,wrong,Readable.from([bytes]),bytes.length);
 await assert.rejects(jobs.verify('1',{id,name:wrong,source:'upload'}));
 await jobs.start('1',{id,name:wrong,source:'upload'});assert.equal((await terminal(jobs,id)).status,'failed');assert.equal(calls.filter(x=>x.cmd==='createdb').length,0);
});
test('Eski yedek kurtarılabilir fakat migration farkı uyumlu diye gösterilmez',async t=>{
 const {config,run,query,name}=await setup(t);const changed=await vault(config,run,async(env,sql)=>sql.includes('SequelizeMeta')?migrations.slice(0,-1).join('\n'):query(env,sql));
 const result=await changed.restoreIsolated('1',name);assert.equal(result.compatible,false);assert.equal(result.missingMigrations,1);
});
test('Bekleyen yükleme kotası ve disk tabanlı geçmiş yeniden açılışta korunur',async t=>{
 const {jobs,name,config,open}=await setup(t),bytes=await readFile(join(config.BACKUP_DIR,name));
 const ids=Array.from({length:4},()=>randomUUID());for(const id of ids.slice(0,3))await jobs.upload('1',id,name,Readable.from([bytes]),bytes.length);
 await assert.rejects(jobs.upload('1',ids[3],name,Readable.from([bytes]),bytes.length),e=>e.code==='RECOVERY_UPLOAD_QUOTA');
 const reopened=await createRecoveryJobs(config,open);assert.equal((await reopened.list('1')).length,3);
 await reopened.removeUpload('1',ids[0]);await reopened.upload('1',ids[3],name,Readable.from([bytes]),bytes.length);
});
test('HTTP ham .erp yüklemesi JSON ayrıştırıcıdan etkilenmez; yetkisiz istek reddedilir',async t=>{
 const {jobs,name,v,config}=await setup(t),bytes=await readFile(join(config.BACKUP_DIR,name)),app=express();app.use(express.json({limit:'1mb'}));
 const pass=(req,res,next)=>next();app.use(buildBackupRouter({guard:pass,authenticate:(req,res,next)=>{req.auth={id:'1',roles:['system_admin'],permissions:['audit.audit-logs.read',...(req.get('X-Allow')?['backups.recovery.execute']:[])],must_change_password:false};next();},requirePermission},async()=>v,async()=>jobs));
 app.use((e,req,res,next)=>res.status(e.status||500).json({error:e.code}));const server=app.listen(0,'127.0.0.1');await new Promise(ok=>server.once('listening',ok));t.after(()=>server.close());
 const id=randomUUID(),url='http://127.0.0.1:'+server.address().port+'/recovery/jobs/'+id+'/upload/'+name;
 const put=(allowed,type='application/octet-stream')=>fetch(url,{method:'PUT',headers:{'Content-Type':type,...(allowed?{'X-Allow':'1'}:{})},body:bytes});
 assert.equal((await put(false)).status,403);assert.equal((await put(true,'text/plain')).status,400);assert.equal((await put(true)).status,201);
 assert.equal((await jobs.verify('1',{id,name,source:'upload'})).documents,2);
});

test('10.10.11 chunk upload persists offset, refuses other actors, wrong fingerprints and incomplete sources',async t=>{
 const {config,open,jobs,name}=await setup(t);
 const {chunkBytes}=await jobs.ready(),id=randomUUID(),length=chunkBytes+64;
 const spec={name,length,fingerprint:'a'.repeat(64)};
 await jobs.beginUpload('1',id,spec);
 await assert.rejects(jobs.beginUpload('2',id,spec),e=>e.code==='RECOVERY_NOT_FOUND');
 await assert.rejects(jobs.beginUpload('1',id,{...spec,fingerprint:'b'.repeat(64)}),e=>e.code==='RECOVERY_CONFLICT');
 await assert.rejects(jobs.start('1',{id,name,source:'upload'}),e=>e.code==='RECOVERY_CONFLICT');
 await assert.rejects(jobs.verify('1',{id,name,source:'upload'}),e=>e.code==='RECOVERY_CONFLICT');
 await assert.rejects(jobs.appendChunk('1',id,1,Readable.from([Buffer.alloc(chunkBytes)]),chunkBytes),e=>e.code==='RECOVERY_CONFLICT');
 await assert.rejects(jobs.appendChunk('1',id,0,Readable.from([Buffer.alloc(16)]),chunkBytes),e=>e.code==='INVALID_INPUT');
 assert.equal((await jobs.get('1',id)).received,0);
 await jobs.appendChunk('1',id,0,Readable.from([Buffer.alloc(chunkBytes,3)]),chunkBytes);
 const reopened=await createRecoveryJobs(config,open);
 assert.equal((await reopened.beginUpload('1',id,spec)).received,chunkBytes);
 await assert.rejects(reopened.appendChunk('2',id,chunkBytes,Readable.from([Buffer.alloc(64)]),64),e=>e.code==='RECOVERY_NOT_FOUND');
 await reopened.appendChunk('1',id,chunkBytes,Readable.from([Buffer.alloc(64,7)]),64);
 assert.equal((await reopened.get('1',id)).status,'uploaded');
 const bytes=await readFile(join(config.BACKUP_DIR,'.recovery-jobs',id,'archive.erp'));
 assert.equal(bytes.length,length);assert.equal(bytes[0],3);assert.equal(bytes[chunkBytes],7);
 await assert.rejects(reopened.verify('1',{id,name,source:'upload'}));
 await reopened.removeUpload('1',id);
});

test('10.10.11 real encrypted archive uploaded via chunk path and authenticated',async t=>{
 const {config,jobs,name}=await setup(t),id=randomUUID(),bytes=await readFile(join(config.BACKUP_DIR,name));
 await jobs.beginUpload('1',id,{name,length:bytes.length,fingerprint:'c'.repeat(64)});
 await jobs.appendChunk('1',id,0,Readable.from([bytes]),bytes.length);
 assert.equal((await jobs.verify('1',{id,name,source:'upload'})).documents,2);
});
