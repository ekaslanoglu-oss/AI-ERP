// Dedicated Windows service entry. No .env update, migrations, database
// selection, replay, lock removal or privilege elevation is performed here.
import {readFileSync,existsSync} from 'node:fs';
import {isAbsolute,join,dirname,delimiter} from 'node:path';
import taskState from '../config/task-host-state.cjs';
import {fileURLToPath} from 'node:url';
import {spawn,fork} from 'node:child_process';
import dotenv from 'dotenv';
import control from '../config/active-state.cjs';
import managed from '../config/managed-state.cjs';
import {hostConfig,openLocalUi,apiHealth,createServiceScheduler,backupSchedulerMode} from '../src/modules/backups/windows-host.js';
import {pgOptions,vault} from '../src/modules/backups/service.js';
import {queryRecovery,recoveryTarget} from '../src/modules/backups/recovery-isolation.js';
import {runSupervisor} from '../src/modules/backups/managed-supervisor.js';

async function main(){
const backend=fileURLToPath(new URL('../',import.meta.url));
const frontend=fileURLToPath(new URL('../../frontend/dist/',import.meta.url));
const c=process.env;
const mode=process.argv[2],taskMode=mode==='--task';
if(taskMode){
 // ScheduledTasks directly launches installed Node; no SCM executable or
 // script-policy change. Match the service wrapper's limited child environment.
 const pg=process.argv[3];
 if(process.platform!=='win32'||!pg||!isAbsolute(pg)||!existsSync(join(pg,'psql.exe')))throw Error('SERVICE_TASK_PG_PATH');
 const keep=/^(SystemRoot|WINDIR|TEMP|TMP|USERPROFILE|APPDATA|LOCALAPPDATA|HOMEDRIVE|HOMEPATH|COMPUTERNAME|USERNAME|USERDOMAIN|ProgramData|ProgramFiles|SystemDrive)$/i;
 for(const k of Object.keys(c))if(!keep.test(k))delete c[k];
 if(!c.SystemRoot&&!c.WINDIR)throw Error('SERVICE_TASK_SYSTEM_PATH');
 c.PATH=[pg,dirname(process.execPath),join(c.SystemRoot||c.WINDIR,'System32')].join(delimiter);
 process.chdir(backend);
}
const identitySql='SELECT system_identifier::text FROM pg_catalog.pg_control_system()';
const config=dotenv.parse(readFileSync(new URL('../.env',import.meta.url)));
// Machine executable search path and Node preload variables are not ERP settings.
if(Object.keys(config).some(k=>/^(PATH|NODE_OPTIONS|NODE_PATH|COMSPEC|SYSTEMROOT|WINDIR|PGHOST|PGPORT|PGDATABASE|PGUSER|PGPASSWORD|PGSERVICE|PGSERVICEFILE|PGOPTIONS)$/i.test(k)))throw Error('SERVICE_ENV_RESERVED');
Object.assign(c,config);
delete c.ERP_SUPERVISOR_TOKEN;delete c.ERP_MANAGED_CHILD;
if(c.ERP_RECOVERY_WORKSPACE==='true')throw Error('SERVICE_CONFIG');
const settings=hostConfig(c);
if(mode==='--task-status'){console.log(JSON.stringify(taskState.status(c)));return;}
if(mode==='--task-stop'){console.log(JSON.stringify({requested:taskState.requestStop(c)}));return;}
if(mode==='--read-status'){
 const raw=JSON.parse(readFileSync(control.root(c)+'/windows-service.json','utf8'));
 const phases=['starting','ready','unavailable','maintenance','needs_operator','stopping','stopped'];
 const ticks=['not_checked','completed','failed'];
 if(!phases.includes(raw.phase)||!ticks.includes(raw.backupTick)||!Number.isFinite(Date.parse(raw.updatedAt)))throw Error('SERVICE_STATUS_INVALID');
 console.log(JSON.stringify({lastRecorded:true,phase:raw.phase,apiReady:raw.apiReady===true,recoveryReady:raw.recoveryReady===true,storageReadable:raw.storageReadable===true,journalWritable:raw.journalWritable===true,backupTick:raw.backupTick,launchMode:raw.launchMode==='task'?'task':'service',backupScheduler:raw.launchMode==='task'?'external':'internal',updatedAt:new Date(raw.updatedAt).toISOString()}));
 return;
}
const source=pgOptions(c.DATABASE_URL,true),recovery=pgOptions(c.RESTORE_LOCAL_URL,true);
if(c.RECOVERY_ENABLED!=='true'||recovery.PGDATABASE!=='postgres'||recovery.PGHOST!=='127.0.0.1'||source.PGPORT===recovery.PGPORT||
 !/^\d{10,20}$/.test(c.RECOVERY_CLUSTER_ID||'')||c.RECOVERY_CLUSTER_ID===c.RECOVERY_SOURCE_CLUSTER_ID)
 throw Error('SERVICE_RECOVERY_CONFIG');

if(mode==='--preflight'||mode==='--task-preflight'){
 // Only safe, non-secret setup data. Refuse a running owner or unfinished
 // transition, without changing any state. Operator can inspect/reap separately.
 const a=control.read(c),m=managed.read(c);
 if(a.phase!=='ready'||m&&(managed.busyPhases.has(m.phase)||m.phase==='needs_operator')||
  control.supervisorOwner(c)||managed.busyArtifacts(c))throw Error('SERVICE_OPERATOR_REVIEW');
 // Runtime lock must not remain, even if a previous PID is dead.
 if(taskState.status(c).lockPresent)throw Error('SERVICE_TASK_LOCK_PRESENT');
 if(existsSync(control.root(c)+'/runtime.lock'))throw Error('SERVICE_RUNTIME_LOCK');
 if(await queryRecovery(source,identitySql)!==c.RECOVERY_SOURCE_CLUSTER_ID)throw Error('SERVICE_SOURCE_CLUSTER');
 if(mode==='--task-preflight')await recoveryTarget(c,pgOptions);
 const raw=readFileSync(new URL('../../frontend/dist/index.html',import.meta.url),'utf8');
 if(!raw.includes('name="erp-local-service-build" content="10.6"'))throw Error('SERVICE_BUILD_REQUIRED');
 console.log(JSON.stringify({sourceCluster:c.RECOVERY_SOURCE_CLUSTER_ID,recoveryCluster:c.RECOVERY_CLUSTER_ID,
  recoveryPort:Number(recovery.PGPORT),sourcePort:Number(source.PGPORT),uiPort:settings.uiPort,apiPort:settings.apiPort,uiOrigin:settings.origin}));
}else{
 if(mode!=='--scm'&&!taskMode)throw Error('SERVICE_SCM_REQUIRED');
 // The installer refuses a running SCM service; also protect the task
 // against duplicate starts independently of the Task Scheduler setting.
 if(taskMode&&control.supervisorOwner(c))throw Error('SERVICE_OPERATOR_REVIEW');
 if(!taskMode&&taskState.status(c).lockPresent)throw Error('SERVICE_TASK_LOCK_PRESENT');
 const taskLease=taskMode?taskState.acquire(c):null;
 const launchMode=taskMode?'task':'service',backupScheduler=backupSchedulerMode(launchMode);
 const abort=new AbortController();
 let stopping=false,stopUi=null,monitor=null,taskPoll=null,work=null,scheduler=null,supervisor=null,stoppingScheduler=null;
 let status={phase:'starting',apiReady:false,recoveryReady:false,storageReadable:false,backupTick:'not_checked',launchMode,backupScheduler,updatedAt:new Date().toISOString()};
 let online=()=>false;
 const health=async()=>{const h=await apiHealth(c);return !h.apiReady||online()?h:{apiReady:false,phase:'unavailable'};};
 const set=(patch)=>{status={...status,...patch,updatedAt:new Date().toISOString()};};
 const persist=()=>{
  try{status.journalWritable=true;control.atomic(control.root(c)+'/windows-service.json',status);return true;}
  catch{status.journalWritable=false;console.error('SERVICE_STATUS_WRITE_FAILED');return false;}
 };
 // The SCM wrapper closes its private stdin pipe to request stop. No HTTP
 // endpoint, password or arbitrary command can stop or control this service.
 const stop=()=>{if(stopping)return;stopping=true;set({phase:'stopping',apiReady:false});persist();stoppingScheduler=Promise.resolve(scheduler?.stop()).finally(()=>abort.abort());};
 if(!taskMode){process.stdin.once('end',stop);process.stdin.once('error',stop);process.stdin.resume();}
 else{
  taskPoll=setInterval(()=>{
   try{if(taskState.stopRequested(c,taskLease.token))stop();}
   catch{process.exitCode=1;stop();}
  },1000);
 }
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
 async function refresh(){
  if(stopping||work)return;
  work=(async()=>{
   const api=await health();
   let recoveryReady=false,storageReadable=false;
   try{const active=control.resolve(c);await recoveryTarget(active,pgOptions);recoveryReady=true;}catch{}
   try{const v=await vault(control.resolve(c));const s=await v.status();storageReadable=s.configured===true&&s.mirrorState==='reachable';}catch{}
   if(!stopping){set({...api,recoveryReady,storageReadable});persist();}
  })();
  try{await work;}finally{work=null;}
 }
 // Boot can precede PostgreSQL readiness. Read only, limited retry;
 // identity mismatch is not retried as if it were a transient outage.
 async function sourceReady(){
  for(let attempt=0;attempt<12&&!stopping;attempt++){
   let id;try{id=await queryRecovery(source,identitySql);}catch{}
   if(id!==undefined){if(id!==c.RECOVERY_SOURCE_CLUSTER_ID)throw Error('SERVICE_SOURCE_CLUSTER');return;}
   await new Promise(r=>setTimeout(r,5000));
  }
  if(!stopping)throw Error('SERVICE_SOURCE_UNAVAILABLE');
 }
 async function runTick(){
  const childEnv={...c};delete childEnv.ERP_SUPERVISOR_TOKEN;delete childEnv.ERP_MANAGED_CHILD;
  const child=spawn(process.execPath,['scripts/backup.js','tick'],{cwd:backend,env:childEnv,stdio:['ignore','ignore','ignore'],windowsHide:true});
  return new Promise(r=>{child.once('error',()=>r(false));child.once('exit',(code,signal)=>r(code===0&&!signal));});
 }
 try{
  stopUi=await openLocalUi(c,frontend,()=>status);if(!persist())throw Error('SERVICE_STATUS_WRITE_FAILED');
  await sourceReady();
  if(!stopping){
   supervisor=runSupervisor(c,{stopSignal:abort.signal,exposeOnline:fn=>{online=fn;},
    // Scheduled tasks need no console. Retain IPC but do not inherit absent
    // console handles or write arbitrary application output to a task log.
    ...(taskMode?{spawn:(entry,args,options)=>fork(entry,args,{...options,stdio:['ignore','ignore','ignore','ipc']})}:{})});
   // Catch immediately; avoid unhandled promise while the health monitor runs.
   supervisor.catch(()=>{if(!stopping){process.exitCode=1;stop();}});
   monitor=setInterval(()=>void refresh(),30000);void refresh();
   // In task mode keep the already validated backup scheduled task.
   // Do not create a second backup timer.
   if(backupScheduler==='internal'){
    scheduler=createServiceScheduler(c,{health,run:runTick,report:x=>{if(!stopping){set({backupTick:x});persist();}}});
    scheduler.start();
   }
   await supervisor;
  }
 }catch{
  set({phase:'needs_operator',apiReady:false});persist();process.exitCode=1;
 }finally{
  stopping=true;clearInterval(monitor);clearInterval(taskPoll);await (stoppingScheduler||scheduler?.stop());abort.abort();await supervisor?.catch(()=>{});await work;
  await stopUi?.();
  if(supervisor){try{const {existsSync}=await import('node:fs');if(control.supervisorOwner(c)||existsSync(control.root(c)+'/runtime.lock'))process.exitCode=1;}catch{process.exitCode=1;}}
  set({phase:process.exitCode?'needs_operator':'stopped',apiReady:false,recoveryReady:false,storageReadable:false});persist();
  if(!taskMode){process.stdin.pause();process.stdin.removeListener('end',stop);process.stdin.removeListener('error',stop);}
  try{taskLease?.release();}catch{process.exitCode=1;console.error('SERVICE_TASK_LOCK_REMAINS');}
  process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);
 }
}

}
await main().catch(e=>{const code=/^SERVICE_[A-Z_]+$/.test(e?.message||'')?e.message:'SERVICE_CONFIG_OR_STATE_FAILED';console.error(code);process.exitCode=1;});
