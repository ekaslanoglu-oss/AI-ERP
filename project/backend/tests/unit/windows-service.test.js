import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:net';
import {randomUUID} from 'node:crypto';
import control from '../../config/active-state.cjs';
import managed from '../../config/managed-state.cjs';
import {hostConfig,openLocalUi,apiHealth,tickAllowed,createServiceScheduler} from '../../src/modules/backups/windows-host.js';
async function port(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function setup(t){
 const root=await fs.mkdtemp(join(tmpdir(),'erp-windows-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const ui=await port();let api=await port();while(api===ui)api=await port();
 const c={ERP_ACTIVE_RESTORE:'true',ERP_MANAGED_ACTIVE_RESTORE:'true',NODE_ENV:'development',DATABASE_URL:'postgresql://postgres:fake@127.0.0.1:5432/erp_local',ACTIVATION_TARGET_URL:'postgresql://activation:fake@127.0.0.1:5432/postgres',RECOVERY_SOURCE_CLUSTER_ID:'1234567890123456789',RECOVERY_CLUSTER_ID:'2234567890123456789',BACKUP_DIR:join(root,'backup'),ACTIVATION_DOCUMENT_ROOT:join(root,'active-docs'),CLIENT_URL:'http://127.0.0.1:'+ui,PORT:String(api)};
 await fs.mkdir(c.BACKUP_DIR);await fs.mkdir(c.ACTIVATION_DOCUMENT_ROOT);control.init(c);
 const dist=join(root,'dist');await fs.mkdir(join(dist,'assets'),{recursive:true});
 await fs.writeFile(join(dist,'index.html'),'<html><head><meta name="erp-local-service-build" content="10.6" /><meta name="erp-recovery-build" content="10.3" /></head><body>ERP</body></html>');
 await fs.writeFile(join(dist,'assets','index.js'),'console.log("test")');
 await fs.writeFile(join(dist,'.env'),'PASSWORD=fixture');
 return {c,dist,ui,api};
}
test('Windows host is opt-in loopback HTTP, uses original origin, rejects conflicts and production',async t=>{
 const {c,ui,api}=await setup(t);
 assert.equal(hostConfig(c).apiBase,'http://127.0.0.1:'+api+'/api/v1');
 for(const other of [{ERP_MANAGED_ACTIVE_RESTORE:'false'},{NODE_ENV:'production'},{ERP_SERVICE_UI_ORIGIN:'http://evil.invalid:3030'},{CLIENT_URL:'http://127.0.0.1:'+api},{RECOVERY_WORKSPACE_PORT:String(ui)},{PROXY_SIGNING_SECRET:'fixture'},{TRUST_PROXY_HOPS:'1'},{CLIENT_URL:'https://localhost:'+ui},{SESSION_SAME_SITE:'none'}])
  assert.throws(()=>hostConfig({...c,...other}));
});
test('Local UI serves stamped build and generic service status; refuses remote Host, Origin, mutations and dotfiles',async t=>{
 const {c,dist,ui,api}=await setup(t),stop=await openLocalUi(c,dist,()=>({apiReady:false,phase:'maintenance'}));t.after(stop);
 const url='http://127.0.0.1:'+ui;
 const deep=await fetch(url+'/erp/backups/archives');
 assert.equal(deep.status,200);
 assert.match(await deep.text(),/erp-local-service-api/);
 for(const path of ['/api/v1/foo','/erp/.env','/erp/assets/a.js','/assets/missing.js'])assert.equal((await fetch(url+path)).status,404);
 const r=await fetch(url);assert.equal(r.status,200);
 assert.match(await r.text(),new RegExp('erp-local-service-api" content="http://127.0.0.1:'+api+'/api/v1"'));
 assert.equal(r.headers.get('cache-control'),'no-store');
 assert.deepEqual(await fetch(url+'/service-status').then(r=>r.json()),{apiReady:false,phase:'maintenance'});
 assert.equal((await fetch(url+'/assets/index.js')).status,200);
 assert.equal((await fetch(url+'/.env')).status,404);
 assert.equal((await fetch(url+'/api/v1/backups',{method:'POST'})).status,405);
 assert.equal((await fetch(url,{headers:{Origin:'https://evil.invalid'}})).status,403);
 // Node fetch may normalize Host; use native request to check the actual header.
 const {request}=await import('node:http');
 const hostStatus=await new Promise((r,j)=>{const q=request(url,{headers:{Host:'evil.invalid'}},res=>{res.resume();r(res.statusCode)});q.on('error',j);q.end()});
 assert.equal(hostStatus,403);
});
test('Unstamped or incomplete frontend build is not served',async t=>{
 const {c,dist}=await setup(t);await fs.writeFile(join(dist,'index.html'),'<html>old</html>');
 await assert.rejects(()=>openLocalUi(c,dist,()=>({})),/SERVICE_BUILD_REQUIRED/);
});
test('Service readiness requires both supervisor and migration-ready database, not just HTTP or past success',async t=>{
 const {c}=await setup(t);
 const response=(body,ok=true)=>({ok,json:async()=>body});
 const m={managed:true,apiReady:true,busy:false,phase:'complete'},r={status:'ok',database:{connected:true,migrationsReady:true}};
 const check=async(a,b)=>apiHealth(c,url=>Promise.resolve(url.endsWith('maintenance')?a:b));
 assert.deepEqual(await check(response(m),response(r)),{apiReady:true,phase:'ready'});
 for(const other of [{...m,managed:false},{...m,apiReady:false},{...m,busy:true},{...m,phase:'needs_operator'}])
  assert.equal((await check(response(other),response(r))).apiReady,false);
 assert.equal((await check(response(m),response({...r,database:{connected:true,migrationsReady:false}}))).apiReady,false);
 assert.equal((await check(response(m),response(r,false))).apiReady,false);
 assert.equal((await apiHealth(c,async()=>{throw Error('offline')})).apiReady,false);
});
test('Service scheduler rejects maintenance, ambiguity, locks and lost readiness',async t=>{
 const {c}=await setup(t);const ok={apiReady:true,phase:'ready'};
 assert.equal(tickAllowed(c,ok),true);
 assert.equal(tickAllowed(c,{...ok,phase:'maintenance'}),false);
 for(const phase of ['queued','draining','switching','starting','needs_operator']){
  managed.write(c,{id:randomUUID(),action:'activate',generation:0,phase,apiReady:false});
  assert.equal(tickAllowed(c,ok),false);
 }
 managed.write(c,{id:randomUUID(),action:'activate',generation:0,phase:'complete',apiReady:true});
 const unlock=control.lock(c,'operation');assert.equal(tickAllowed(c,ok),false);unlock();
 assert.equal(tickAllowed(c,ok),true);
 await fs.writeFile(join(control.root(c),'managed.json'),'bad');
 assert.equal(tickAllowed(c,ok),false);
});
test('Scheduler uses one in-flight job, awaits it at stop, will never repeat after stop',async t=>{
 const {c}=await setup(t);let runs=0,done,stopped=false;const reports=[];
 const s=createServiceScheduler(c,{health:async()=>({apiReady:true,phase:'ready'}),run:()=>{runs++;return new Promise(r=>{done=r})},report:v=>reports.push(v)});
 const first=s.once();await s.once();await new Promise(r=>setImmediate(r));assert.equal(runs,1);
 const stop=s.stop().then(()=>{stopped=true;});await new Promise(r=>setImmediate(r));assert(!stopped);
 done(true);await first;await stop;assert.deepEqual(reports,['completed']);await s.once();assert.equal(runs,1);
});
test('Stop during readiness probe must not initiate a backup',async t=>{
 const {c}=await setup(t);let ready,runs=0;
 const s=createServiceScheduler(c,{health:()=>new Promise(r=>{ready=r}),run:async()=>{runs++;return true}});
 const first=s.once(),stop=s.stop();ready({apiReady:true,phase:'ready'});await first;await stop;assert.equal(runs,0);
});
test('Service abort signal drains actual supervisor child and releases its own lease', {timeout:15000},async t=>{
 const {c}=await setup(t);
 // Adapt the existing IPC fixture, so actual fork, port handoff, and stop are
 // exercised without touching any database or backup files.
 const {runSupervisor}=await import('../../src/modules/backups/managed-supervisor.js');
 const {fork}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 const a=new AbortController();let online=()=>false;
 const fixture=fileURLToPath(new URL('../fixtures/managed-child.js',import.meta.url));
 const promise=runSupervisor(c,{spawn:(_entry,_args,options)=>fork(fixture,[],options),stopSignal:a.signal,exposeOnline:x=>{online=x}});
 t.after(()=>a.abort());
 const until=Date.now()+8000;
 while(!online()&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
 assert.equal(online(),true);
 a.abort();await promise;assert.equal(online(),false);assert.equal(control.supervisorOwner(c),null);
});
test('Already-aborted service startup acquires no child and releases supervisor lock',async t=>{
 const {c}=await setup(t);
 const {runSupervisor}=await import('../../src/modules/backups/managed-supervisor.js');
 const a=new AbortController();a.abort();let started=0;
 await runSupervisor(c,{spawn:()=>{started++;throw Error('unexpected child')},stopSignal:a.signal});
 assert.equal(started,0);assert.equal(control.supervisorOwner(c),null);
});
