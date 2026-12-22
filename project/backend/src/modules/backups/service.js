import control from '../../../config/active-state.cjs';
import {bundle,inspect} from './bundle.js';
import {tmpdir} from 'node:os';
import {separate,inside,replicate,expired,planned,notify,alertConfigured,diskPolicy,diskState,requireSpace,digest} from './protection.js';
import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto';
import * as fs from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {join,isAbsolute,relative,resolve} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import {spawn} from 'node:child_process';
import {HttpError} from '../../core/http-error.js';
import {recoveryTarget,checkRecoveredDatabase,queryRecovery} from './recovery-isolation.js';
import {tailJson,journalError} from './history.js';
import {documentManifest} from '../../../pitr/documents.mjs';

export const backupNamePattern=/^(manual|daily|weekly|monthly|release)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.erp$/;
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
  PGSSLMODE:loopback&&['disable',null].includes(u.searchParams.get('sslmode'))&&(process.env.DB_SSL!=='true'||(local&&u.searchParams.get('sslmode')==='disable'))?'disable':'verify-full'};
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
export async function vault(config=control.resolve(process.env),run=tool,query=queryRecovery){
 const dir=config.BACKUP_DIR,keyPath=config.BACKUP_KEY_FILE;
 if(!dir||!keyPath||!isAbsolute(dir)||!isAbsolute(keyPath))throw new HttpError(503,'BACKUP_CONFIG');
 const root=await fs.realpath(dir),secret=await fs.realpath(keyPath);
 const within=inside;
 if(within(root,secret)||within(resolve('.'),root)||!(await fs.stat(root)).isDirectory())throw Error('CONFIG');
 const hex=(await fs.readFile(secret,'utf8')).trim();
 if(!/^[a-fA-F0-9]{64}$/.test(hex))throw Error('KEY');
 const key=Buffer.from(hex,'hex'),lock=join(root,'.lock'),log=join(root,'events.jsonl');
 const docs=config.BACKUP_DOCUMENT_DIR?await separate(config.BACKUP_DOCUMENT_DIR,[root,secret,resolve('.')]):null;
 const otherPaths=[root,secret,resolve('.'),...(docs?[docs]:[]),...await Promise.all([config.RESTORE_DOCUMENT_DIR,config.ACTIVATION_DOCUMENT_ROOT].filter(Boolean).map(async p=>await fs.realpath(p).catch(e=>{if(e.code!=='ENOENT')throw e;return resolve(p);})))];
 const mirror=()=>separate(config.BACKUP_MIRROR_DIR,otherPaths);
 const offsite=async()=>{
  const paths=[...otherPaths];
  // An unavailable mirror must not prevent an independent third copy. Validate
  // its configured absolute path and also its real target whenever reachable.
  if(config.BACKUP_MIRROR_DIR){
   if(!isAbsolute(config.BACKUP_MIRROR_DIR))throw Error('ABSOLUTE_PATH');
   paths.push(resolve(config.BACKUP_MIRROR_DIR));
   try{paths.push(await fs.realpath(config.BACKUP_MIRROR_DIR));}catch(e){if(!['ENOENT','ENOTDIR','EIO','ENODEV','ENETUNREACH','EHOSTUNREACH','ETIMEDOUT','EACCES','EPERM','UNKNOWN'].includes(e.code))throw e;}
  }
  return separate(config.BACKUP_OFFSITE_DIR,paths);
 };
 const policy=diskPolicy(config);
 schedule(new Date(),config.BACKUP_TIME);
 const file=name=>typeof name==='string'&&backupNamePattern.test(name)?join(root,name):bad();
 const record=(actor,event,name,detail={})=>fs.appendFile(log,JSON.stringify({at:new Date().toISOString(),actor,event,name,...detail})+'\n',{mode:0o600});
 async function exclusive(actor,event,name,fn){
  file(name);
  try{await fs.mkdir(lock,{mode:0o700});}catch(e){if(e.code==='EEXIST')throw new HttpError(409,'BACKUP_BUSY');throw e;}
  const operationId=randomUUID();
  try{
   await record(actor,event+'.start',name,{operationId});
   const result=await fn();
  await record(
  actor,
  event+'.ok',
  typeof result==='string' && result ? result : name,{operationId}
);
   return result;
  }catch(e){
   await record(actor,event+'.failed',name,{operationId,error:journalError(e)});
   if(actor!=='scheduler'&&actor!=='cli')await notify(config,event+'.failed').catch(()=>record(actor,'alert.failed',name));
   throw e;
  }
  finally{await fs.rmdir(lock);}
 }
 const receiptRoot=join(root,'.verification');
 async function receiptDirectory(create=false){
  if(create)await fs.mkdir(receiptRoot,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
  if(!(await fs.lstat(receiptRoot)).isDirectory())throw Error('BACKUP_VERIFY_RECEIPT');
  return receiptRoot;
 }
 const statBinding=st=>[st.size,st.mtimeMs,st.ctimeMs,st.ino];
 async function remembered(name,st){
  try{
   const path=join(await receiptDirectory(),name+'.json');
   const info=await fs.lstat(path);if(!info.isFile()||info.nlink!==1||info.size>8192)return null;
   const row=JSON.parse(await fs.readFile(path,'utf8'));
   if(row.name!==name||JSON.stringify(row.binding)!==JSON.stringify(statBinding(st))||!Number.isSafeInteger(row.documents)||row.documents<0||!Number.isFinite(Date.parse(row.at)))return null;
   return {at:row.at,documents:row.documents,metadata:row.metadata??null};
  }catch{return null;}
 }
 async function remember(name,checked,before){
  const after=await fs.lstat(file(name));if(JSON.stringify(statBinding(before))!==JSON.stringify(statBinding(after)))throw Error('BACKUP_CHANGED');
  const dir=await receiptDirectory(true),path=join(dir,name+'.json'),tmp=path+'.'+randomUUID()+'.partial';
  try{await fs.writeFile(tmp,JSON.stringify({name,binding:statBinding(after),at:new Date().toISOString(),documents:checked.documents,metadata:checked.metadata}),{flag:'wx',mode:0o600});await fs.rename(tmp,path);}
  finally{await fs.rm(tmp,{force:true});}
 }
 async function list(){
  const items=[];
  for(const entry of await fs.readdir(root,{withFileTypes:true})){
   if(!entry.isFile()||!backupNamePattern.test(entry.name))continue;
   const st=await fs.stat(file(entry.name));
   items.push({name:entry.name,bytes:st.size,at:st.mtime.toISOString(),verification:await remembered(entry.name,st)});
  }
  return items.sort((a,b)=>b.at.localeCompare(a.at));
 }
 async function input(path,name){
  const st=await fs.lstat(path);
  if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size<=28)bad();
  const fd=await fs.open(path,'r');
  const iv=Buffer.alloc(12),tag=Buffer.alloc(16);
  try{await fd.read(iv,0,12,0);await fd.read(tag,0,16,st.size-16);}finally{await fd.close();}
  const dec=createDecipheriv('aes-256-gcm',key,iv);
  dec.setAAD(Buffer.from(name));dec.setAuthTag(tag);
  return [createReadStream(path,{start:12,end:st.size-17}),dec];
 }
 // pg_restore --list arşivin tamamını okumaz. GCM etiketi için son bayta kadar tüket.
 async function check(path,name){
  return inspect(await input(path,name),undefined,{details:true});
 }
 async function copy(name,actor){
  const failures=[];
  if(config.BACKUP_MIRROR_DIR){
   try{
    const dest=await mirror();await requireSpace(dest,policy,await fs.stat(join(dest,name)).then(()=>0).catch(()=>fs.stat(file(name)).then(s=>s.size)));
    await replicate(root,dest,name,check);
    await record(actor,'copy.ok',name);
   }catch(e){failures.push(e);await record(actor,'copy.failed',name);}
  }
  if(config.BACKUP_OFFSITE_DIR){
   try{const dest=await offsite();await requireSpace(dest,policy,await fs.stat(join(dest,name)).then(()=>0).catch(()=>fs.stat(file(name)).then(s=>s.size)));await replicate(root,dest,name,check);await record(actor,'offsite.ok',name);}
   catch(e){failures.push(e);await record(actor,'offsite.failed',name);}
  }
  // Partial protection is never reported as full success. Retry uses same archive.
  if(failures.length)throw failures[0];
  return name;
 }
 async function create(actor,kind='manual',id=randomUUID(),{pointInTime}={}){
  const name=kind+'-'+id+'.erp',path=file(name);
  return exclusive(actor,'create',name,async()=>{
   if((await list()).some(i=>i.name===name)){await check(path,name);return await copy(name,actor);}
   await requireSpace(root,policy);
   const tmp=path+'.partial',iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',key,iv);
   enc.setAAD(Buffer.from(name));
   await fs.writeFile(tmp,iv,{flag:'wx',mode:0o600});
   try{
    const metadata={format:2,startedAt:new Date().toISOString(),release:'10.9.1',applicationVersion:'0.3.0',includesDocuments:Boolean(docs),...(pointInTime?{pointInTime}:{})};
    let since=0;const capacityGuard=new Transform({transform(chunk,encoding,done){since+=chunk.length;if(since<32*1024*1024)return done(null,chunk);since=0;requireSpace(root,policy).then(()=>done(null,chunk),done);}});
    await run('pg_dump',['--format=custom','--no-password'],pgOptions(config.DATABASE_URL),{output:[bundle(docs,metadata),enc,capacityGuard,createWriteStream(tmp,{flags:'a'})]});
    await requireSpace(root,policy);
    await fs.appendFile(tmp,enc.getAuthTag());
    await check(tmp,name);
    const fd=await fs.open(tmp,'r+');try{await fd.sync();}finally{await fd.close();}
    await fs.link(tmp,path);await fs.unlink(tmp);
    if(process.platform!=='win32'){const dir=await fs.open(root,'r');try{await dir.sync();}finally{await dir.close();}}
    return await copy(name,actor);
   }finally{await fs.rm(tmp,{force:true});}
  });
 }
 async function tick(now=new Date()){
  const plan=schedule(now,config.BACKUP_TIME);
  if(!plan.due)return;
  const generation=Number(config.ERP_ACTIVATION_GENERATION||0);
  if(!Number.isSafeInteger(generation)||generation<0||generation>0xffffffff)throw Error('ACTIVATION_GENERATION_INVALID');
  const id=generation.toString(16).padStart(8,'0')+'-0000-4000-8000-0000'+plan.day;
  const name=plan.kind+'-'+id+'.erp';
  const existing=(await list()).find(i=>i.name===name);
  const health=join(root,'.last-check.json');
  const last=await fs.readFile(health,'utf8').then(JSON.parse).catch(()=>null);
  if(existing&&last?.name===name&&last.at>now.getTime()-3600000&&last.at<=now.getTime()&&last.mirror===(config.BACKUP_MIRROR_DIR||'')&&last.offsite===(config.BACKUP_OFFSITE_DIR||'')&&existing.at===last.modified){
   const targets=[...(config.BACKUP_MIRROR_DIR?[join(await mirror(),name)]:[]),...(config.BACKUP_OFFSITE_DIR?[join(await offsite(),name)]:[])];
   const info=await Promise.all(targets.map(p=>fs.lstat(p).then(s=>s.isFile()&&s.nlink===1&&s.size===existing.bytes?s.mtimeMs:null).catch(()=>null)));
   if(info.every(x=>x!==null)&&JSON.stringify(info)===JSON.stringify(last.copyMtimes))return;
  }
  await create('scheduler',plan.kind,id);
  const copyMtimes=await Promise.all([...(config.BACKUP_MIRROR_DIR?[join(await mirror(),name)]:[]),...(config.BACKUP_OFFSITE_DIR?[join(await offsite(),name)]:[])].map(p=>fs.lstat(p).then(s=>s.mtimeMs)));
  await fs.writeFile(health,JSON.stringify({name,at:now.getTime(),mirror:config.BACKUP_MIRROR_DIR||'',offsite:config.BACKUP_OFFSITE_DIR||'',copyMtimes,modified:(await fs.stat(file(name))).mtime.toISOString()}),{mode:0o600});
  if(config.BACKUP_AUTO_PRUNE==='true'){if(!config.BACKUP_OFFSITE_DIR)throw Error('BACKUP_PRUNE_THIRD_REQUIRED');await prune(true,now);}
  return existing?undefined:name;
 }
 async function prune(apply=false,now=new Date()){
  const day=schedule(now).day;
  const rows=await list();
  const old=rows.filter(i=>expired(i.name,day)).map(i=>i.name);
  if(!apply||!old.length)return old;
  const generation=Number(config.ERP_ACTIVATION_GENERATION||0);
  if(!Number.isSafeInteger(generation)||generation<0||generation>0xffffffff)throw Error('ACTIVATION_GENERATION_INVALID');
  const today=rows.find(i=>planned.test(i.name)&&i.name.endsWith(day+'.erp')&&i.name.split('-')[1]===generation.toString(16).padStart(8,'0'));
  if(!today||!config.BACKUP_MIRROR_DIR)throw Error('NO_CURRENT_COPY');
  if(!config.BACKUP_OFFSITE_DIR)throw Error('BACKUP_PRUNE_THIRD_REQUIRED');
  await exclusive('scheduler','prune',today.name,async()=>{
   const dest=await mirror();
   // Verify all retained copies before any deletion. Automatic pruning requires a third copy.
   const third=await offsite();
   for(const name of [today.name,...old]){await replicate(root,dest,name,check);await replicate(root,third,name,check);}
   for(const name of old){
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
  let offsiteState='off',offsiteSpace=null,mirrorSpace=null;
  if(config.BACKUP_OFFSITE_DIR){try{const dir=await offsite();const entries=new Set((await fs.readdir(dir,{withFileTypes:true})).filter(e=>e.isFile()).map(e=>e.name));for(const item of items)item.offsitePresent=entries.has(item.name);offsiteState='reachable';offsiteSpace=await diskState(dir,policy);}catch{offsiteState='unavailable';}}
  if(mirrorState==='reachable')mirrorSpace=await diskState(await mirror(),policy).catch(()=>null);
  const localSpace=await diskState(root,policy);
  const last=await fs.readFile(join(root,'.last-check.json'),'utf8').then(JSON.parse).catch(()=>null);
  const generation=Number(config.ERP_ACTIVATION_GENERATION||0);
  const scheduled=items.find(i=>i.name===last?.name&&i.at===last.modified&&i.name.split('-')[1]===generation.toString(16).padStart(8,'0'));
  const space=await fs.statfs(root).catch(()=>null);
  const events=await tailJson(log,30);
  return {configured:true,items,events,mirrorState,offsiteState,capacity:{local:localSpace,mirror:mirrorSpace,offsite:offsiteSpace,...policy},retention:{eligible:items.filter(i=>expired(i.name,schedule(new Date()).day)).length,thirdRequired:true,automatic:config.BACKUP_AUTO_PRUNE==='true'&&Boolean(config.BACKUP_OFFSITE_DIR)},documents:Boolean(docs),alertConfigured:alertConfigured(config),
   lastCheck:scheduled?new Date(last.at).toISOString():null,overdue:!scheduled||Date.now()-last.at>26*3600000,
   free:space?space.bavail*space.bsize:null,autoPrune:config.BACKUP_AUTO_PRUNE==='true'&&Boolean(config.BACKUP_OFFSITE_DIR),time:config.BACKUP_TIME||'02:00',busy:(await fs.readdir(root)).includes('.lock')};
 }
 async function reconcile(){
  if(!config.BACKUP_MIRROR_DIR)throw Error('NO_MIRROR');
  const items=await list();
  for(const {name} of items)await exclusive('cli','copy',name,async()=>{
   await copy(name,'cli');
   return name;
  });
  return items.length;
 }
 async function extractDocuments(actor,name){
  return exclusive(actor,'documents',name,async()=>{
   const archive=file(name),verified=await check(archive,name);
   if(!verified.documents||!config.RESTORE_DOCUMENT_DIR)throw Error('DOCUMENTS_UNAVAILABLE');
   const dest=await separate(config.RESTORE_DOCUMENT_DIR,[root,secret,resolve('.'),...(docs?[docs]:[]),...(config.ACTIVATION_DOCUMENT_ROOT?[await fs.realpath(config.ACTIVATION_DOCUMENT_ROOT)]:[]),...(config.BACKUP_MIRROR_DIR?[await mirror()]:[]),...(config.BACKUP_OFFSITE_DIR?[resolve(config.BACKUP_OFFSITE_DIR)]:[])]);
   const work=join(dest,'historical-documents-'+randomUUID());
   await requireSpace(dest,policy);
   await fs.mkdir(work,{mode:0o700});
   try{
    const extracted=await inspect(await input(archive,name),work,{details:true,documentsOnly:true});
    if(JSON.stringify(extracted)!==JSON.stringify(verified))throw Error('CHANGED');
    const docsRoot=join(work,'documents'),files=[];
    async function collect(dir,prefix=''){for(const e of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
     const p=join(dir,e.name),rel=prefix+e.name;
     if(e.isDirectory())await collect(p,rel+'/');else if(e.isFile())files.push({name:rel,bytes:(await fs.stat(p)).size,sha256:await digest(p)});else throw Error('DOCUMENT_INVALID');
    }}
    await collect(docsRoot);
    if(files.length!==verified.documents)throw Error('DOCUMENT_COUNT');
    const report={status:'extracted',archive:name,metadata:verified.metadata,archiveSha256:await digest(archive),files,extractedAt:new Date().toISOString(),exactPitrTimeProven:false,activeERPChanged:false};
    await fs.writeFile(join(work,'document-report.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
    return {name,documents:files.length,work,documentDir:docsRoot,report:join(work,'document-report.json'),archiveStartedAt:verified.metadata?.startedAt??null,exactPitrTimeProven:false};
   }catch(e){await fs.rm(work,{recursive:true,force:true});throw e;}
  });
 }
 async function restoreArchive(path,name,env,strict=false){
   const verified=await check(path,name),count=verified.documents;
   const target='erp_check_'+randomBytes(10).toString('hex');
   if((strict||count)&&!config.RESTORE_DOCUMENT_DIR)throw Error('RESTORE_DIRECTORY_REQUIRED');
   const parent=(strict||count)?await separate(config.RESTORE_DOCUMENT_DIR,[root,secret,resolve('.'),...(docs?[docs]:[]),...(config.BACKUP_MIRROR_DIR?[await mirror()]:[]),...(config.BACKUP_OFFSITE_DIR?[resolve(config.BACKUP_OFFSITE_DIR)]:[])]):tmpdir();
   const work=join(parent,target),dump=join(work,'database.dump');
   await requireSpace(parent,policy,(await fs.stat(path)).size);
   await fs.mkdir(work,{mode:0o700});
   let success=false,created=false;
   try{
    // GCM is fully authenticated before any PostgreSQL tool receives the dump.
    const extracted=await inspect(await input(path,name),work,{details:true});
    if(JSON.stringify(extracted)!==JSON.stringify(verified))throw Error('CHANGED');
    await run('createdb',['--no-password','--template=template0','--maintenance-db=postgres',target],env);
    created=true;
    const args=['--exit-on-error','--single-transaction','--no-owner','--no-privileges',...(strict?['--no-tablespaces']:[]),'--no-password','--dbname='+target];
    await run('pg_restore',[...args,dump],env);
    const validation=strict?await checkRecoveredDatabase(env,target,query):null;
    const documentManifestSha256=strict&&count?(await documentManifest(join(work,'documents'))).sha256:null;
    success=true;
    return strict?{target,documents:count,documentManifestSha256,metadata:verified.metadata,...validation}:target;
   }catch(e){
    if(strict&&created){
     try{await run('dropdb',['--no-password','--if-exists','--maintenance-db=postgres',target],env);}
     catch{await record('system','cleanup.failed',target);}
    }
    throw e;
   }finally{
    await fs.rm(dump,{force:true});
    if(!count||!success)await fs.rm(work,{recursive:true,force:true});
   }
 }
 return {create,tick,status,history:(limit=200)=>tailJson(log,limit),prune,reconcile,extractDocuments,verify:(actor,name)=>exclusive(actor,'verify',name,async()=>{const before=await fs.lstat(file(name));try{const checked=await check(file(name),name);await remember(name,checked,before);return {name,...checked};}catch(e){try{await fs.unlink(join(await receiptDirectory(),name+'.json'));}catch{}throw e;}}),
  async download(actor,name){
   const path=file(name);
   if(!(await fs.lstat(path)).isFile())bad();
   await record(actor,'download.request',name);return path;
  },
  // The legacy CLI remains compatible. New user-facing recovery always uses strict cluster checks.
  restore:name=>exclusive('cli','restore',name,()=>restoreArchive(file(name),name,pgOptions(config.RESTORE_LOCAL_URL,true))),
  recoveryReady:()=>recoveryTarget(config,pgOptions,query).then(()=>true),
  recoveryVerify:(actor,name,path)=>exclusive(actor,'verify',name,async()=>({name,...await check(path||file(name),name)})),
  restoreIsolated:(actor,name,path)=>exclusive(actor,'restore',name,async()=>restoreArchive(path||file(name),name,await recoveryTarget(config,pgOptions,query),true))};
}
