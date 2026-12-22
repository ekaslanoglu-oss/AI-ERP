import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import control from '../../config/active-state.cjs';
import managed from '../../config/managed-state.cjs';
import {validateManagedRequest,executeManaged,openMaintenance} from '../../src/modules/backups/managed-supervisor.js';
import {buildBackupRouter} from '../../src/modules/backups/index.js';
import express from 'express';
import {HttpError} from '../../src/core/http-error.js';

async function setup(t){
 const root=await fs.mkdtemp(join(tmpdir(),'erp-supervisor-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const c={ERP_ACTIVE_RESTORE:'true',ERP_MANAGED_ACTIVE_RESTORE:'true',NODE_ENV:'development',DATABASE_URL:'postgresql://postgres:fake@127.0.0.1:5432/erp_local',ACTIVATION_TARGET_URL:'postgresql://activation:fake@127.0.0.1:5432/postgres',RECOVERY_SOURCE_CLUSTER_ID:'1234567890123456789',RECOVERY_CLUSTER_ID:'2234567890123456789',BACKUP_DIR:join(root,'backup'),ACTIVATION_DOCUMENT_ROOT:join(root,'active-docs'),CLIENT_URL:'http://localhost:5173',PORT:'3000'};
 await fs.mkdir(c.BACKUP_DIR);await fs.mkdir(c.ACTIVATION_DOCUMENT_ROOT);control.init(c);
 const job={id:randomUUID(),actor:'1',name:'manual-'+randomUUID()+'.erp',status:'restored',result:{target:'erp_check_'+'a'.repeat(20),unknownMigrations:0}};
 const ticket=control.issue(c,job,'1'),message={type:'managed-request',id:randomUUID(),action:'activate',generation:0,actor:'1',ticket:ticket.id};
 return {c,root,job,ticket,message};
}
test('Supervisor is opt-in and only loopback development UI is allowed',async t=>{
 const {c}=await setup(t);assert.equal(managed.validateConfig(c).port,3000);
 for(const other of [{ERP_MANAGED_ACTIVE_RESTORE:'false'},{CLIENT_URL:'https://example.org'},{NODE_ENV:'production'},{ERP_RECOVERY_WORKSPACE:'true'},{CLIENT_URL:'http://localhost:5173/path'}])assert.throws(()=>managed.validateConfig({...c,...other}));
});
test('IPC intent requires valid actor, ticket ownership, generation and no busy artifacts; duplicate rejected',async t=>{
 const {c,message}=await setup(t);assert.equal(validateManagedRequest(c,message).ticket,message.ticket);
 for(const other of [{actor:'2'},{generation:1},{id:'../evil'},{action:'shell'},{ticket:randomUUID()},{action:'rollback'}])assert.throws(()=>validateManagedRequest(c,{...message,...other}));
 await fs.mkdir(join(c.BACKUP_DIR,'.lock'));assert.throws(()=>validateManagedRequest(c,message));await fs.rmdir(join(c.BACKUP_DIR,'.lock'));
 managed.write(c,{...message,phase:'queued',apiReady:false});
 assert.throws(()=>validateManagedRequest(c,{...message,id:randomUUID()}));managed.write(c,{...message,phase:'failed',apiReady:true});assert.throws(()=>validateManagedRequest(c,message));
});
test('Managed lock blocks manual API/migration and scheduled backup during transition, permits idle backup',async t=>{
 const {c,message}=await setup(t),release=control.lock(c,'supervisor');try{
  assert.throws(()=>control.lock(c,'runtime'),/ACTIVATION_BUSY/);control.lock(c,'operation')();
  const owner={...c,ERP_SUPERVISOR_TOKEN:control.supervisorOwner(c).token};control.lock(owner,'runtime')();
  managed.write(c,{...message,phase:'switching',apiReady:false});assert.throws(()=>control.lock(c,'operation'),/ACTIVATION_BUSY/);control.lock(owner,'operation')();
 }finally{release();}
});
test('Status is generic, exact request match only, malformed state fails closed',async t=>{
 const {c,message}=await setup(t);managed.write(c,{...message,phase:'complete',apiReady:true,privatePath:'private-file'});
 const status=managed.publicStatus(c,message.id,{online:true,supervised:true});
 assert.deepEqual(status,{managed:true,busy:false,apiReady:true,phase:'complete',matched:true});
 assert.equal(managed.publicStatus(c,randomUUID(),{online:true,supervised:true}).matched,false);
 assert.equal(managed.publicStatus(c,message.id,{online:false,supervised:true}).apiReady,false);
 assert.equal(managed.publicStatus(c,message.id,{online:true,supervised:false}).managed,false);
 await fs.writeFile(join(control.root(c),'managed.json'),'not json');
 assert.equal(managed.publicStatus(c,message.id,{online:true,supervised:true}).phase,'needs_operator');
});
function fake(options={}){
 const actions=[],records=[];let generation=0,phase='ready';
 const adapter={
  record:s=>{records.push(s);actions.push(s.phase);},report:s=>actions.push(s),state:()=>({generation,phase}),stopping:()=>Boolean(options.stopping),
  drain:async()=>{actions.push('exit');if(options.drain)throw Error(options.drain);},
  maintenance:async()=>actions.push('maintenance-listener'),
  switch:async cmd=>{actions.push(cmd.action);if(options.partial){phase='maintenance';throw Error('ACTIVATION_FAILED');}if(options.failSwitch)throw Error('ACTIVATION_FAILED');generation++;if(options.ambiguous)throw Error('ACTIVATION_FAILED');return {phase,generation};},
  start:async()=>{actions.push('listen');if(options.failStart)throw Error('MANAGED_API_START_FAILED');}
 };
 return {actions,records,adapter};
}
const cmd=action=>({id:randomUUID(),action,generation:0,actor:'1'});
test('Managed activation drains API first, publishes once and verifies restarted generation',async()=>{
 const f=fake();assert.deepEqual(await executeManaged(cmd('activate'),f.adapter),{phase:'complete'});
 assert.deepEqual(f.actions,['draining','exit','maintenance-listener','switching','activate','starting','listen','complete']);
 assert.equal(f.records.at(-1).apiReady,true);
});
test('Managed rollback uses same drain and publication sequence',async()=>{
 const f=fake();assert.equal((await executeManaged(cmd('rollback'),f.adapter)).phase,'complete');assert(f.actions.includes('rollback'));
});
test('Pre-publication failure restarts the unchanged API but records failure',async()=>{
 const f=fake({failSwitch:true});assert.equal((await executeManaged(cmd('activate'),f.adapter)).phase,'failed');assert(f.actions.includes('listen'));assert.equal(f.records.at(-1).apiReady,true);
});
test('Busy/refused drain leaves existing API available; timeout never switches',async()=>{
 const f=fake({drain:'MANAGED_DRAIN_REFUSED'});assert.equal((await executeManaged(cmd('activate'),f.adapter)).phase,'failed');assert(!f.actions.includes('activate'));assert(!f.actions.includes('listen'));
 const g=fake({drain:'MANAGED_DRAIN_TIMEOUT'});assert.equal((await executeManaged(cmd('activate'),g.adapter)).phase,'needs_operator');assert(!g.actions.includes('activate'));
});
test('Interrupted publication, ambiguous commit, failed restart or operator stop are never reported successful',async()=>{
 for(const options of [{partial:true},{ambiguous:true},{failStart:true},{stopping:true}]){
  const f=fake(options);assert.equal((await executeManaged(cmd('activate'),f.adapter)).phase,'needs_operator');assert.equal(f.records.at(-1).apiReady,false);assert(!f.actions.includes('complete'));
  if(options.partial||options.ambiguous||options.stopping)assert(!f.actions.includes('listen'));
 }
});
async function freePort(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
test('Maintenance HTTP server is read-only with restricted local CORS and no identifiers',async t=>{
 const {c,message}=await setup(t);managed.write(c,{...message,phase:'switching',apiReady:false});
 const port=await freePort(),url='http://127.0.0.1:'+port,stop=await openMaintenance(c,{port,origins:['http://localhost:5173']});t.after(stop);
 const valid=await fetch(url+'/api/v1/health/maintenance?id='+message.id,{headers:{Origin:'http://localhost:5173'}});
 assert.equal(valid.headers.get('access-control-allow-origin'),'http://localhost:5173');assert.equal(valid.headers.get('cache-control'),'no-store');
 assert.deepEqual(await valid.json(),{managed:true,busy:true,apiReady:false,phase:'switching',matched:true});
 assert.equal((await fetch(url+'/api/v1/health/maintenance',{headers:{Origin:'https://evil.invalid'}})).status,403);
 assert.equal((await fetch(url+'/api/v1/backups/recovery/managed-rollback',{method:'POST'})).status,503);
 assert.equal((await fetch(url+'/api/v1/health/maintenance',{method:'POST'})).status,503);
});
// Route admission is tested with injected auth/confirmation and actual state
// directory. No DB, secret, external server or real activation is used.
test('Managed endpoints enforce role, both permissions, confirm password, job owner, generation and exact command',async t=>{
 const {c,job}=await setup(t);
 const keys=Object.keys(c),old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));Object.assign(process.env,c);
 t.after(()=>{for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}});
 const calls=[];let auth={id:'1',roles:['system_admin'],permissions:['audit.audit-logs.read','backups.recovery.execute']},enabled=true,owned=true;
 const app=express();app.use(express.json());
 app.use('/backups',buildBackupRouter({
  guard:(q,r,n)=>q.get('X-ERP-Request')==='1'?n():n(new HttpError(403,'CSRF_REJECTED')),
  authenticate:(q,r,n)=>{q.auth=auth;n();},
  requirePermission:p=>(q,r,n)=>q.auth.permissions.includes(p)?n():n(new HttpError(403,'FORBIDDEN')),
  confirmRecovery:async q=>{if(q.body.password!=='fixture')throw new HttpError(422,'CURRENT_PASSWORD_INVALID');},
  managedBridge:{supervised:()=>enabled,submission:async m=>{calls.push(m);return {id:m.id,accepted:true};}}
 },async()=>({}),async()=>({get:async(actor,id)=>{if(!owned||actor!==job.actor||id!==job.id)throw new HttpError(404,'RECOVERY_NOT_FOUND');return job;}})));
 app.use((e,q,r,n)=>r.status(e.status||e.statusCode||500).json({error:e.code}));
 const srv=app.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));t.after(()=>new Promise(r=>srv.close(r)));
 const url='http://127.0.0.1:'+srv.address().port+'/backups/recovery';
 const send=(path,over={},header=true)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',...(header?{'X-ERP-Request':'1'}:{})},body:JSON.stringify({confirmed:true,lossAccepted:true,operationId:randomUUID(),generation:0,password:'fixture',...over})});
 const endpoint='/jobs/'+job.id+'/managed-activate';
 assert.equal((await send(endpoint,{},false)).status,403);
 auth.roles=[];assert.equal((await send(endpoint)).status,403);auth.roles=['system_admin'];
 auth.permissions=['audit.audit-logs.read'];assert.equal((await send(endpoint)).status,403);auth.permissions.push('backups.recovery.execute');
 assert.equal((await send(endpoint,{password:'wrong'})).status,422);
 assert.equal((await send(endpoint,{lossAccepted:false})).status,400);
 assert.equal((await send(endpoint,{generation:1})).status,409);
 owned=false;assert.equal((await send(endpoint)).status,404);owned=true;
 enabled=false;assert.equal((await send(endpoint)).status,503);enabled=true;
 assert.equal((await send(endpoint)).status,202);assert.equal(calls.length,1);assert.equal(calls[0].action,'activate');assert.equal(calls[0].actor,'1');assert(!('password' in calls[0]));
 assert.equal((await send('/managed-rollback')).status,409);
 const s=control.read(c);control.write(c,{...s,previous:{db:'erp_live_'+'b'.repeat(20),docs:null}});
 assert.equal((await send('/managed-rollback',{password:'wrong'})).status,422);
 assert.equal((await send('/managed-rollback')).status,202);assert.equal(calls.at(-1).action,'rollback');assert.equal(calls.at(-1).generation,0);assert(!('password' in calls.at(-1)));
});

test('Actual child IPC, HTTP port handoff and process restart for activation and rollback (mocked database)',{timeout:25000},async t=>{
 const {c,message}=await setup(t);c.PORT=String(await freePort());
 const {fork}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 const child=fork(fileURLToPath(new URL('../fixtures/managed-parent.js',import.meta.url)),[],{env:{...process.env,...c},execArgv:[],stdio:['ignore','ignore','ignore','ipc']});
 let ended=false;const exit=new Promise(r=>child.once('exit',(code,signal)=>{ended=true;r({code,signal});}));
 t.after(async()=>{if(!ended){try{child.send('stop');}catch{}await Promise.race([exit,new Promise(r=>{const timer=setTimeout(r,6000);timer.unref();})]);if(!ended)child.kill();}});
 const url='http://127.0.0.1:'+c.PORT;
 const wait=async fn=>{const until=Date.now()+10000;while(Date.now()<until){try{const v=await fn();if(v)return v;}catch{}await new Promise(r=>setTimeout(r,60));}throw Error('fixture timeout');};
 const getState=()=>fetch(url+'/fixture-state',{signal:AbortSignal.timeout(1000)}).then(r=>r.ok?r.json():null);
 await wait(async()=>{const s=await getState();return s?.generation===0;});
 const submit=async m=>fetch(url+'/fixture-submit',{method:'POST',body:JSON.stringify(m),signal:AbortSignal.timeout(3000)}).then(r=>r.json());
 assert.equal((await submit(message)).ok,true);
 const watch=async m=>fetch(url+'/api/v1/health/maintenance?id='+m.id,{signal:AbortSignal.timeout(1000)}).then(r=>r.json());
 await wait(async()=>{const s=await watch(message);return s.busy&&s.phase==='switching'&&!s.apiReady;});
 await wait(async()=>{const s=await watch(message);return s.phase==='complete'&&s.apiReady&&s.matched;});
 assert.equal((await getState()).generation,1);
 const rollback={type:'managed-request',id:randomUUID(),action:'rollback',generation:1,actor:'1'};
 assert.equal((await submit(rollback)).ok,true);
 await wait(async()=>{const s=await watch(rollback);return s.phase==='complete'&&s.apiReady&&s.matched;});
 assert.equal((await getState()).activeDatabase,'erp_local');assert.equal((await getState()).generation,2);
 child.send('stop');assert.equal((await exit).code,0);assert.equal(control.supervisorOwner(c),null);
});

test('Orphaned managed API fails closed on business routes while public maintenance health remains readable',async t=>{
 const keys=['ERP_ACTIVE_RESTORE','ERP_MANAGED_ACTIVE_RESTORE','ERP_MANAGED_CHILD','ERP_RECOVERY_WORKSPACE'];
 const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));t.after(()=>{for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}});
 const {createApp}=await import('../../src/app.js');
 Object.assign(process.env,{ERP_ACTIVE_RESTORE:'true',ERP_MANAGED_ACTIVE_RESTORE:'true',ERP_MANAGED_CHILD:'true',ERP_RECOVERY_WORKSPACE:'false'});
 const app=createApp({proxySigning:{secret:null,siteOrigins:[]}});
 const srv=app.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));t.after(()=>new Promise(r=>srv.close(r)));
 const url='http://127.0.0.1:'+srv.address().port;
 const health=await fetch(url+'/api/v1/health/maintenance').then(r=>r.json());
 assert.equal(health.phase,'needs_operator');assert.equal(health.apiReady,false);
 const login=await fetch(url+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(login.status,503);assert.equal((await login.json()).error,'ERP_MAINTENANCE');
});
