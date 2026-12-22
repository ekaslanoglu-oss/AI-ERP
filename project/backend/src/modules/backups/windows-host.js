// Paket 10.6: local deployment only. Windows SCM owns the host; the existing
// supervisor remains the sole authority for active database transitions.
import {readFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import express from 'express';
import managed from '../../../config/managed-state.cjs';
import control from '../../../config/active-state.cjs';

// Only one owner schedules automatic backups. Task mode deliberately keeps
// the existing Windows backup task and cannot start the SCM timer.
export function backupSchedulerMode(launchMode){
 if(launchMode==='task')return 'external';
 if(launchMode==='service')return 'internal';
 throw Error('SERVICE_LAUNCH_MODE');
}

export function hostConfig(c){
 const {origins,port}=managed.validateConfig(c);
 const web=new URL(c.ERP_SERVICE_UI_ORIGIN||origins[0]);
 if(!origins.includes(web.origin)||web.href!==web.origin+'/'||
    web.protocol!=='http:'||!['127.0.0.1','localhost'].includes(web.hostname)||!web.port)
  throw Error('SERVICE_UI_CONFIG');
 const uiPort=Number(web.port),workspacePort=Number(c.RECOVERY_WORKSPACE_PORT||4174);
 if(uiPort<1024||uiPort>65535||uiPort===port||uiPort===workspacePort)throw Error('SERVICE_UI_CONFIG');
 if(c.PROXY_SIGNING_SECRET||Number(c.TRUST_PROXY_HOPS||0)!==0||c.SESSION_SAME_SITE==='none')throw Error('SERVICE_LOCAL_ONLY');
 return {origin:web.origin,host:web.host,uiPort,apiPort:port,apiBase:'http://'+web.hostname+':'+port+'/api/v1'};
}

export async function openLocalUi(c,root,status){
 const s=hostConfig(c),folder=resolve(root),raw=await readFile(join(folder,'index.html'),'utf8');
 if(!raw.includes('name="erp-local-service-build" content="10.6"')||!raw.includes('</head>')||!raw.includes('name="erp-recovery-build" content="10.3"')||
    !(await stat(join(folder,'assets'))).isDirectory())throw Error('SERVICE_BUILD_REQUIRED');
 const html=raw.replace('</head>','<meta name="erp-local-service-api" content="'+s.apiBase+'"></head>');
 const app=express();app.disable('x-powered-by');
 app.use((req,res,next)=>{
  if(req.get('host')!==s.host||(req.get('origin')&&req.get('origin')!==s.origin))return res.sendStatus(403);
  if(!['GET','HEAD'].includes(req.method))return res.sendStatus(405);
  res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','no-referrer');res.set('X-Frame-Options','DENY');
  res.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' "+s.apiBase.replace('/api/v1','')+"; worker-src 'self' blob:; frame-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  next();
 });
 app.get('/service-status',(_req,res)=>res.json(status()));
 app.get(['/','/index.html',/^\/erp(?:\/[A-Za-z0-9_%:-]+){0,2}\/?$/],(_req,res)=>res.type('html').send(html));
 // Only public build assets, no source, secrets or arbitrary filesystem paths.
 app.use('/assets',express.static(join(folder,'assets'),{index:false,redirect:false,dotfiles:'deny',fallthrough:false}));
 app.use(express.static(folder,{index:false,redirect:false,dotfiles:'deny',extensions:false}));
 app.use((_req,res)=>res.sendStatus(404));
 app.use((_error,_req,res,_next)=>res.sendStatus(404));
 const server=app.listen(s.uiPort,'127.0.0.1');
 await new Promise((ok,no)=>{server.once('listening',ok);server.once('error',no);});
 return async()=>{await new Promise(r=>{server.close(r);server.closeAllConnections?.();});};
}

// Status requires two independent checks: live DB migrations and supervisor
// availability. A stale successful operation or an open TCP port isn't ready.
export async function apiHealth(c,get=fetch){
 try{
  const p=hostConfig(c).apiPort,u='http://127.0.0.1:'+p+'/api/v1/health/';
  const m=await get(u+'maintenance',{signal:AbortSignal.timeout(5000),cache:'no-store'});
  if(!m.ok)return {apiReady:false,phase:'unavailable'};
  const v=await m.json();
  if(v.managed!==true||v.apiReady!==true||v.busy===true||v.phase==='needs_operator')
   return {apiReady:false,phase:v.phase==='needs_operator'?'needs_operator':v.busy===true?'maintenance':'unavailable'};
  const r=await get(u+'ready',{signal:AbortSignal.timeout(5000),cache:'no-store'});
  const body=await r.json();
  const ok=r.ok&&body.status==='ok'&&body.database?.connected===true&&body.database?.migrationsReady===true;
  return {apiReady:ok,phase:ok?'ready':'unavailable'};
 }catch{return {apiReady:false,phase:'unavailable'};}
}

export function tickAllowed(c,health){
 if(health?.apiReady!==true||health.phase!=='ready')return false;
 try{
  const s=control.read(c),m=managed.read(c);
  return s.phase==='ready'&&(!m||['complete','failed'].includes(m.phase))&&!managed.busyArtifacts(c);
 }catch{return false;}
}

// Service-side scheduler. At most one backup process; stop waits for it.
// Locking and daily archive selection stay inside the existing backup CLI.
export function createServiceScheduler(c,{health,run,report=()=>{},interval=15*60*1000}){
 let timer=null,pending=null,stopped=false;
 const once=async()=>{
  if(stopped||pending)return;
  // Install the in-flight marker before awaiting any probe.
  pending=(async()=>{
   try{
    const state=await health();
    if(stopped||!tickAllowed(c,state))return;
    const ok=await run();report(ok?'completed':'failed');
   }catch{report('failed');}
  })();
  try{await pending;}finally{pending=null;}
 };
 return {
  start(){if(timer||stopped)return;timer=setInterval(()=>void once(),interval);void once();},
  once,
  async stop(){stopped=true;clearInterval(timer);timer=null;await pending;}
 };
}
