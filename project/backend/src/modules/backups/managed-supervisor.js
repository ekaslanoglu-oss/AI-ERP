// Orchestrator independent from Express/Sequelize. A graceful child exit is a
// prerequisite, never an effect of an HTTP request running inside the API.
import {fork} from 'node:child_process';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import control from '../../../config/active-state.cjs';
import managed from '../../../config/managed-state.cjs';
import {createActivation} from './activation.js';

const fail=code=>{throw Error(code);};
const serverEntry=fileURLToPath(new URL('../../server.js',import.meta.url));
const safeCode=e=>/^(ACTIVATION_[A-Z_]+|MANAGED_[A-Z_]+|ERP_MAINTENANCE)$/.test(e?.message||'')?e.message:'MANAGED_FAILED';
function within(p,ms,code){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(code)),ms);})]).finally(()=>clearTimeout(timer));}

// An IPC message is not user input accepted over HTTP. It originates from the
// authenticated child only; revalidate the immutable, generation-bound intent.
export function validateManagedRequest(c,m){
 if(!m||m.type!=='managed-request'||!managed.isId(m.id)||!Number.isSafeInteger(m.generation)||m.generation<0||typeof m.actor!=='string'||!/^[1-9]\d{0,19}$/.test(m.actor)||!['activate','rollback'].includes(m.action))fail('MANAGED_REJECTED');
 const s=control.read(c),prior=managed.read(c);
 if(managed.busyArtifacts(c)||s.phase!=='ready'||s.generation!==m.generation||prior&&(managed.busyPhases.has(prior.phase)||prior.phase==='needs_operator'||prior.id===m.id))fail('MANAGED_REJECTED');
 if(m.action==='activate'){
  const ticket=control.ticket(c,m.ticket,s);if(ticket.actor!==m.actor)fail('MANAGED_REJECTED');
 }else if(!s.previous||m.ticket!==undefined)fail('MANAGED_REJECTED');
 return {id:m.id,action:m.action,actor:m.actor,generation:m.generation,...(m.action==='activate'?{ticket:m.ticket}:{})};
}

// Read-only API during service outage; the only successful endpoint contains
// generic status. CORS is restricted to the configured local UI, no cookies read.
export async function openMaintenance(c,{port,origins},status=managed.publicStatus){
 const server=createServer((req,res)=>{
  const origin=req.headers.origin;
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(origin&&!origins.includes(origin)){res.writeHead(403);res.end();return;}
  if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Credentials','true');}
  let url;try{url=new URL(req.url,'http://127.0.0.1');}catch{res.writeHead(400);res.end();return;}
  if(url.pathname==='/api/v1/health/maintenance'&&req.method==='OPTIONS'){
   res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS');res.setHeader('Access-Control-Allow-Headers','X-ERP-Request');res.writeHead(204);res.end();return;
  }
  res.setHeader('Content-Type','application/json; charset=utf-8');
  if(url.pathname==='/api/v1/health/maintenance'&&req.method==='GET'){
   res.end(JSON.stringify(status(c,url.searchParams.get('id'),{supervised:true,online:false})));return;
  }
  // No mutating operations (including auth, backup, rollback) in maintenance.
  res.statusCode=503;res.end(JSON.stringify({error:'ERP_MAINTENANCE'}));
 });
 server.requestTimeout=5000;server.headersTimeout=5000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.off('error',reject);resolve();});});
 return async()=>{await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections?.();});};
}

// Testable state machine. The adapter writes state *before* each side effect.
// If a committed pointer cannot be started, do not rollback automatically; the
// prior or new DB may contain new writes, and the operator must inspect.
export async function executeManaged(command,adapter){
 const stage=(phase,extra={})=>adapter.record({id:command.id,action:command.action,generation:command.generation,phase,apiReady:false,...extra});
 let drained=false,changed=false,switched=false;
 try{
  stage('draining');await adapter.drain();drained=true;
  await adapter.maintenance();
  if(adapter.stopping())fail('MANAGED_STOPPING');
  stage('switching');
  const result=await adapter.switch(command);
  if(result?.phase!=='ready'||result.generation!==command.generation+1)fail('MANAGED_RESULT_INVALID');
  changed=true;switched=true;
 }catch(e){
  adapter.report(safeCode(e));
  let state;try{state=adapter.state();}catch{}
  // A drain failure or ambiguous/partially committed transition cannot be
  // treated as success. Do not attempt an alternate database.
  if(!drained&&e?.message==='MANAGED_DRAIN_REFUSED'&&state?.phase==='ready'&&state.generation===command.generation){
   stage('failed',{apiReady:true,error:'MANAGED_DRAIN_REFUSED'});return {phase:'failed'};
  }
  if(!drained||!state||state.phase!=='ready'||state.generation!==command.generation){
   stage('needs_operator',{error:safeCode(e)});return {phase:'needs_operator'};
  }
 }
 if(adapter.stopping()){stage('needs_operator',{error:'MANAGED_STOPPING'});return {phase:'needs_operator'};}
 try{
  stage('starting');await adapter.start();
  const state=adapter.state();
  if(state.phase!=='ready'||state.generation!==command.generation+(changed?1:0))fail('MANAGED_RESULT_INVALID');
  const phase=switched?'complete':'failed';stage(phase,{apiReady:true});return {phase};
 }catch(e){
  adapter.report(safeCode(e));stage('needs_operator',{error:safeCode(e)});return {phase:'needs_operator'};
 }
}

export async function runSupervisor(c=process.env,{spawn=fork,activation=createActivation,maintenance=openMaintenance,stopSignal,exposeOnline=()=>{}}={}){
 const settings=managed.validateConfig(c);
 const release=control.lock(c,'supervisor');
 // Includes parent lock identity in child config. This prevents accidental
 // concurrent manual server/CLI starts. It isn't an OS security boundary.
 const owner=control.supervisorOwner(c);c.ERP_SUPERVISOR_TOKEN=owner.token;
 let child=null,stopMaintenance=null,operation=null,stopping=false,starting=false,boot=null,shutdownPromise=null;
 const report=code=>console.error(code+' — Yerel ERP hizmet yöneticisi.');
 exposeOnline(()=>Boolean(child?.ready&&!child.ended&&!starting&&!stopping));
 const state=()=>control.publicState(c);
 const record=s=>managed.write(c,s);
 async function maintenanceOn(){
  if(!stopMaintenance)stopMaintenance=await maintenance(c,settings);
 }
 async function maintenanceOff(){if(stopMaintenance){const stop=stopMaintenance;stopMaintenance=null;await stop();}}
 async function drain({shutdown=false}={}){
  if(!child)fail('MANAGED_CHILD_MISSING');
  const current=child;
  if(current.ended){child=null;fail('MANAGED_CHILD_EXITED');}
  let refused;
  const refusal=new Promise((_,reject)=>{refused=m=>{if(m?.type==='managed-drain-refused')reject(Error('MANAGED_DRAIN_REFUSED'));};current.proc.on('message',refused);});
  let result;try{
   current.proc.send({type:shutdown?'managed-stop':'managed-drain'});
   result=await within(Promise.race([current.exit,refusal]),45000,'MANAGED_DRAIN_TIMEOUT');
  }finally{current.proc.off('message',refused);}
  if(child===current)child=null;
  if(result.code!==0||result.signal)fail('MANAGED_DRAIN_FAILED');
 }
 async function accept(current,m){
  if(current!==child||!current.ready||operation||starting||stopping){if(managed.isId(m?.id)&&current.proc.connected)current.proc.send({type:'managed-ack',id:m.id,ok:false},()=>{});return;}
  let command;
  try{
   command=validateManagedRequest(c,m);
   // Persist the fact accepted before any shutdown/ack.
   record({id:command.id,action:command.action,generation:command.generation,phase:'queued',apiReady:false});
   control.audit(c,'managed-accepted',{operation:command.id,action:command.action,generation:command.generation,actor:command.actor});
  }catch(e){
   report(safeCode(e));if(command){try{record({id:command.id,action:command.action,generation:command.generation,phase:'failed',apiReady:true});}catch{}}
   if(managed.isId(m?.id)&&current.proc.connected)current.proc.send({type:'managed-ack',id:m.id,ok:false},()=>{});return;
  }
  operation=(async()=>{
   try{
    if(current.proc.connected)current.proc.send({type:'managed-ack',id:command.id,ok:true},()=>{});
    // Let the accepted response flush; server.close also drains accepted requests.
    await new Promise(r=>setTimeout(r,250));
    const result=await executeManaged(command,{
     record,report,state,drain,maintenance:maintenanceOn,stopping:()=>stopping,
     switch:cmd=>{const a=activation(c);return cmd.action==='activate'?a.activate(cmd.ticket):a.rollback({generation:cmd.generation,actor:cmd.actor});},
     start:startChild
    });
    if(child?.ended)child=null;
    if(result.phase==='needs_operator'&&!child&&!stopping)await maintenanceOn();
   }catch(e){report(safeCode(e));try{record({id:command.id,action:command.action,generation:command.generation,phase:'needs_operator',apiReady:false,error:safeCode(e)});}catch{}if(!child&&!stopping)try{await maintenanceOn();}catch{}}
   finally{operation=null;}
  })();
 }
 async function startChild(){
  if(child||starting||stopping)fail('MANAGED_CHILD_BUSY');
  starting=true;
  try{
   await maintenanceOff();
   if(stopping)fail('MANAGED_STOPPING');
   const proc=spawn(serverEntry,[],{env:{...c,ERP_MANAGED_CHILD:'true'},stdio:['ignore','inherit','inherit','ipc'],execArgv:[],windowsHide:true});
   const current={proc,ready:false,ended:false};
   child=current;
   current.exit=new Promise(resolve=>{
    const end=(code,signal)=>{if(current.ended)return;current.ended=true;resolve({code,signal});};
    proc.once('exit',end);proc.once('error',()=>end(null,'spawn-error'));
   });
   const ready=new Promise((resolve,reject)=>{
    const on=m=>{if(m?.type==='managed-ready'){current.ready=true;resolve();}else if(m?.type==='managed-request')void accept(current,m);};
    proc.on('message',on);current.exit.then(()=>reject(Error('MANAGED_API_START_FAILED')));
   });
   // Unexpected exit outside a transition never silently switches DB or restarts in a loop.
   void current.exit.then(async()=>{
    if(child===current&&!operation&&!starting&&!stopping){child=null;report('MANAGED_API_EXITED');try{await maintenanceOn();}catch(e){report(safeCode(e));}}
   });
   try{await within(ready,60000,'MANAGED_API_START_TIMEOUT');}
   catch(e){if(current.ended&&child===current)child=null;throw e;}
  }finally{starting=false;}
 }
 let finished;
 const done=new Promise(resolve=>{finished=resolve;});
 function shutdown(){
  if(shutdownPromise)return shutdownPromise;
  stopping=true;
  shutdownPromise=(async()=>{
   // If the service is stopped during initial startup, wait for the child
   // handshake before asking it to drain. Never kill a database writer.
   try{
    if(boot)await boot.catch(()=>{});
    if(operation)await operation;
    if(child&&!child.ended){try{await drain({shutdown:true});}catch(e){report(safeCode(e));if(child&&!child.ended){await child.exit;child=null;}}}
    await maintenanceOff();
   }finally{try{release();}catch{report('MANAGED_LOCK_REMAINS');}delete c.ERP_SUPERVISOR_TOKEN;finished();}
  })();
  return shutdownPromise;
 }
 process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
 try{
  boot=(async()=>{
   if(stopSignal?.aborted)return;
   const previous=managed.read(c),active=state();
   if(active.phase!=='ready'||previous&&(managed.busyPhases.has(previous.phase)||previous.phase==='needs_operator')){
    if(previous)record({...previous,phase:'needs_operator',apiReady:false});
    report('MANAGED_REVIEW_REQUIRED');if(!stopping)await maintenanceOn();
   }else{
    try{await startChild();}catch(e){report(safeCode(e));if(!child&&!stopping)await maintenanceOn();}
   }
   console.log('ADMASOL yerel hizmet yöneticisi hazır. Açık bırakın.');
  })();
  stopSignal?.addEventListener('abort',shutdown,{once:true});
  if(stopSignal?.aborted)void shutdown();
  await boot;await done;
 }catch(e){await shutdown();throw e;}
 finally{process.off('SIGINT',shutdown);process.off('SIGTERM',shutdown);stopSignal?.removeEventListener('abort',shutdown);}

}
