import {bundle,inspect} from './bundle.js';
import {tmpdir} from 'node:os';
import {separate,inside,replicate,expired,planned,notify,alertConfigured} from './protection.js';
import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto';
import * as fs from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {join,isAbsolute,relative,resolve} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {spawn} from 'node:child_process';
import {HttpError} from '../../core/http-error.js';

const pattern=/^(manual|daily|weekly|monthly|release)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.erp$/;
const bad=()=>{throw new HttpError(400,'INVALID_INPUT');};
export function pgOptions(source,local=false){
 const u=new URL(source);
 const database=decodeURIComponent(u.pathname.slice(1));
 if(!['postgres:','postgresql:'].includes(u.protocol)||!u.hostname||!u.username||!/^[-a-zA-Z0-9_.]+$/.test(database))bad();
 if(local&&!['127.0.0.1','localhost'].includes(u.hostname))bad();
 if([...u.searchParams.keys()].some(k=>!['sslmode','channel_binding'].includes(k)))bad();
 const env={};
 for(const key of ['PATH','Path','SystemRoot','TEMP','TMP','HOME','APPDATA','USERPROFILE','LANG','PGSSLROOTCERT'])if(process.env[key])env[key]=process.env[key];
 const loopback=['localhost','127.0.0.1'].includes(u.hostname);
 return {...env,PGHOST:u.hostname,PGPORT:u.port||'5432',PGDATABASE:database,PGUSER:decodeURIComponent(u.username),
  PGPASSWORD:decodeURIComponent(u.password),PGCONNECT_TIMEOUT:'15',PGCHANNELBINDING:u.searchParams.get('channel_binding')||'prefer',
  PGSSLMODE:loopback&&process.env.DB_SSL!=='true'&&['disable',null].includes(u.searchParams.get('sslmode'))?'disable':'verify-full'};
}
export async function tool(command,args,env,streams){
 const child=spawn(command,args,{env,windowsHide:true,timeout:3600000,stdio:[streams?.input?'pipe':'ignore',streams?.output?'pipe':'ignore','ignore']});
 const done=new Promise((ok,fail)=>{
  child.once('error',fail);
  child.once('close',code=>code===0?ok():fail(Error('PG_TOOL_FAILED')));
 });
 const io=streams?.input?pipeline(...streams.input,child.stdin):streams?.output?pipeline(child.stdout,...streams.output):Promise.resolve();
 try{await Promise.all([io,done]);}catch(e){child.kill();await Promise.allSettled([done,io]);throw e;}
}
export function schedule(date,at='02:00'){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(at))bad();
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
 const {year,month,day,hour,minute}=parts;
 const d=new Date(Date.UTC(+year,+month-1,+day));
 return {day:year+month+day,due:hour+':'+minute>=at,kind:new Date(d.getTime()+86400000).getUTCDate()===1?'monthly':d.getUTCDay()===0?'weekly':'daily'};
}
export async function vault(config=process.env,run=tool){
 const dir=config.BACKUP_DIR,keyPath=config.BACKUP_KEY_FILE;
 if(!dir||!keyPath||!isAbsolute(dir)||!isAbsolute(keyPath))throw new HttpError(503,'BACKUP_CONFIG');
 const root=await fs.realpath(dir),secret=await fs.realpath(keyPath);
 const within=inside;
 if(within(root,secret)||within(resolve('.'),root)||!(await fs.stat(root)).isDirectory())throw Error('CONFIG');
 const hex=(await fs.readFile(secret,'utf8')).trim();
 if(!/^[a-fA-F0-9]{64}$/.test(hex))throw Error('KEY');
 const key=Buffer.from(hex,'hex'),lock=join(root,'.lock'),log=join(root,'events.jsonl');
 const docs=config.BACKUP_DOCUMENT_DIR?await separate(config.BACKUP_DOCUMENT_DIR,[root,secret,resolve('.')]):null;
 const mirror=()=>separate(config.BACKUP_MIRROR_DIR,[root,secret,resolve('.'),...(docs?[docs]:[])]);
 schedule(new Date(),config.BACKUP_TIME);
 const file=name=>typeof name==='string'&&pattern.test(name)?join(root,name):bad();
 const record=(actor,event,name)=>fs.appendFile(log,JSON.stringify({at:new Date().toISOString(),actor,event,name})+'\n',{mode:0o600});
 async function exclusive(actor,event,name,fn){
  file(name);
  try{await fs.mkdir(lock,{mode:0o700});}catch(e){if(e.code==='EEXIST')throw new HttpError(409,'BACKUP_BUSY');throw e;}
  try{
   await record(actor,event+'.start',name);
   const result=await fn();
  await record(
  actor,
  event+'.ok',
  typeof result==='string' && result ? result : name
);
   return result;
  }catch(e){
   await record(actor,event+'.failed',name);
   if(actor!=='scheduler'&&actor!=='cli')await notify(config,event+'.failed').catch(()=>record(actor,'alert.failed',name));
   throw e;
  }
  finally{await fs.rmdir(lock);}
 }
 async function list(){
  const items=[];
  for(const entry of await fs.readdir(root,{withFileTypes:true})){
   if(!entry.isFile()||!pattern.test(entry.name))continue;
   const st=await fs.stat(file(entry.name));
   items.push({name:entry.name,bytes:st.size,at:st.mtime.toISOString()});
  }
  return items.sort((a,b)=>b.at.localeCompare(a.at));
 }
 async function input(path,name){
  const st=await fs.lstat(path);
  if(!st.isFile()||st.size<=28)bad();
  const fd=await fs.open(path,'r');
  const iv=Buffer.alloc(12),tag=Buffer.alloc(16);
  try{await fd.read(iv,0,12,0);await fd.read(tag,0,16,st.size-16);}finally{await fd.close();}
  const dec=createDecipheriv('aes-256-gcm',key,iv);
  dec.setAAD(Buffer.from(name));dec.setAuthTag(tag);
  return [createReadStream(path,{start:12,end:st.size-17}),dec];
 }
 // pg_restore --list arşivin tamamını okumaz. GCM etiketi için son bayta kadar tüket.
 async function check(path,name){
  return inspect(await input(path,name));
 }
 async function copy(name,actor){
  if(config.BACKUP_MIRROR_DIR){
   try{
    await replicate(root,await mirror(),name,check);
    await record(actor,'copy.ok',name);
   }catch(e){await record(actor,'copy.failed',name);throw e;}
  }
  return name;
 }
 async function create(actor,kind='manual',id=randomUUID()){
  const name=kind+'-'+id+'.erp',path=file(name);
  return exclusive(actor,'create',name,async()=>{
   if((await list()).some(i=>i.name===name)){await check(path,name);return await copy(name,actor);}
   const tmp=path+'.partial',iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',key,iv);
   enc.setAAD(Buffer.from(name));
   await fs.writeFile(tmp,iv,{flag:'wx',mode:0o600});
   try{
    await run('pg_dump',['--format=custom','--no-password'],pgOptions(config.DATABASE_URL),{output:[...(docs?[bundle(docs)]:[]),enc,createWriteStream(tmp,{flags:'a'})]});
    await fs.appendFile(tmp,enc.getAuthTag());
    await check(tmp,name);
    await fs.rename(tmp,path);
    return await copy(name,actor);
   }finally{await fs.rm(tmp,{force:true});}
  });
 }
 async function tick(now=new Date()){
  const plan=schedule(now,config.BACKUP_TIME);
  if(!plan.due)return;
  const id='00000000-0000-4000-8000-0000'+plan.day;
  const name=plan.kind+'-'+id+'.erp';
  const existing=(await list()).find(i=>i.name===name);
  const health=join(root,'.last-check.json');
  const last=await fs.readFile(health,'utf8').then(JSON.parse).catch(()=>null);
  if(existing&&last?.name===name&&last.at>now.getTime()-3600000&&last.at<=now.getTime()&&last.mirror===(config.BACKUP_MIRROR_DIR||'')&&existing.at===last.modified){
   const dest=config.BACKUP_MIRROR_DIR?join(await mirror(),name):null;
   if(!dest||await fs.lstat(dest).then(x=>x.isFile()&&x.size===existing.bytes).catch(()=>false))return;
  }
  await create('scheduler',plan.kind,id);
  await fs.writeFile(health,JSON.stringify({name,at:now.getTime(),mirror:config.BACKUP_MIRROR_DIR||'',modified:(await fs.stat(file(name))).mtime.toISOString()}),{mode:0o600});
  if(config.BACKUP_AUTO_PRUNE==='true')await prune(true,now);
  return existing?undefined:name;
 }
 async function prune(apply=false,now=new Date()){
  const day=schedule(now).day;
  const rows=await list();
  const old=rows.filter(i=>expired(i.name,day)).map(i=>i.name);
  if(!apply||!old.length)return old;
  const today=rows.find(i=>planned.test(i.name)&&i.name.endsWith(day+'.erp'));
  if(!today||!config.BACKUP_MIRROR_DIR)throw Error('NO_CURRENT_COPY');
  await exclusive('scheduler','prune',today.name,async()=>{
   const dest=await mirror();
   await replicate(root,dest,today.name,check);
   for(const name of old){
    await replicate(root,dest,name,check);
    await record('scheduler','expire.start',name);
    await fs.unlink(file(name));
    await record('scheduler','expire.ok',name);
   }
  });
  return old;
 }
 async function status(){
  const items=await list();
  let mirrorState='off';
  if(config.BACKUP_MIRROR_DIR){
   try{
    const dir=await mirror();
    const entries=new Set((await fs.readdir(dir,{withFileTypes:true})).filter(e=>e.isFile()).map(e=>e.name));
    for(const item of items)item.copyPresent=entries.has(item.name);
    mirrorState='reachable';
   }catch{mirrorState='unavailable';}
  }
  const last=await fs.readFile(join(root,'.last-check.json'),'utf8').then(JSON.parse).catch(()=>null);
  const scheduled=items.find(i=>i.name===last?.name&&i.at===last.modified);
  const space=await fs.statfs(root).catch(()=>null);
  const lines=await fs.readFile(log,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});
  const events=lines.trim().split('\n').filter(Boolean).slice(-30).map(l=>JSON.parse(l)).reverse();
  return {configured:true,items,events,mirrorState,documents:Boolean(docs),alertConfigured:alertConfigured(config),
   lastCheck:scheduled?new Date(last.at).toISOString():null,overdue:!scheduled||Date.now()-last.at>26*3600000,
   free:space?space.bavail*space.bsize:null,autoPrune:config.BACKUP_AUTO_PRUNE==='true',time:config.BACKUP_TIME||'02:00',busy:(await fs.readdir(root)).includes('.lock')};
 }
 async function reconcile(){
  if(!config.BACKUP_MIRROR_DIR)throw Error('NO_MIRROR');
  const items=await list();
  for(const {name} of items)await exclusive('cli','copy',name,async()=>{
   await replicate(root,await mirror(),name,check);
   return name;
  });
  return items.length;
 }
 return {create,tick,status,prune,reconcile,verify:(actor,name)=>exclusive(actor,'verify',name,async()=>{const documents=await check(file(name),name);return {name,documents};}),
  async download(actor,name){
   const path=file(name);
   if(!(await fs.lstat(path)).isFile())bad();
   await record(actor,'download.request',name);return path;
  },
  restore:name=>exclusive('cli','restore',name,async()=>{
   const env=pgOptions(config.RESTORE_LOCAL_URL,true);
   const count=await check(file(name),name);
   const target='erp_check_'+randomBytes(10).toString('hex');
   if(count&&!config.RESTORE_DOCUMENT_DIR)throw Error('RESTORE_DIRECTORY_REQUIRED');
   const parent=count?await separate(config.RESTORE_DOCUMENT_DIR,[root,secret,resolve('.'),...(docs?[docs]:[]),...(config.BACKUP_MIRROR_DIR?[await mirror()]:[])]):tmpdir();
   const work=join(parent,target),dump=join(work,'database.dump');
   await fs.mkdir(work,{mode:0o700});
   let success=false;
   try{
    if(await inspect(await input(file(name),name),work)!==count)throw Error('CHANGED');
    await run('createdb',['--no-password','--template=template0','--maintenance-db=postgres',target],env);
    const args=['--exit-on-error','--single-transaction','--no-owner','--no-privileges','--no-password','--dbname='+target];
    await run('pg_restore',[...args,dump],env);
    success=true;
    return target;
   }finally{
    await fs.rm(dump,{force:true});
    if(!count||!success)await fs.rm(work,{recursive:true,force:true});
   }
  })};
}
