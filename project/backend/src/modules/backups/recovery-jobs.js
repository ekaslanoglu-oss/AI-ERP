import {hostname} from 'node:os';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import control from '../../../config/active-state.cjs';
import * as fs from 'node:fs/promises';
import {join,isAbsolute} from 'node:path';
import {HttpError} from '../../core/http-error.js';
import {backupNamePattern} from './service.js';
import {diskPolicy,requireSpace} from './protection.js';
import {createWorkspace,workspaceState,workspaceAvailable} from './recovery-workspace.js';
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const fail=(status,code)=>{throw new HttpError(status,code);};
const missing=e=>e.code==='ENOENT';
const time=()=>new Date().toISOString();
async function loopbackPortFree(port){
 if(!Number.isInteger(port)||port<1024||port>65535)return false;
 return new Promise(resolve=>{const server=createServer();server.once('error',()=>resolve(false));server.listen({port,host:'127.0.0.1',exclusive:true},()=>server.close(()=>resolve(true)));});
}
export async function reclaimWorkspaceLease(lease,port,{dead=control.isDead,portFree=loopbackPortFree}={}){
 const owner=await fs.readFile(join(lease,'owner.json'),'utf8').then(JSON.parse).catch(()=>null);
 // An empty/unknown legacy lock or missing child PID is intentionally not automatically removed.
 if(!owner||owner.kind!=='workspace'||owner.port!==port||!Number.isInteger(owner.childPid)||!dead(owner)||!dead({host:owner.host,pid:owner.childPid})||!await portFree(port))return false;
 // Caller holds the .active lock, serializing this with all workspace operations.
 await fs.rename(lease,lease+'.retired.'+randomUUID());return true;
}

const validId=id=>{if(typeof id!=='string'||!idPattern.test(id))fail(400,'INVALID_INPUT');return id;};
const validName=name=>{if(typeof name!=='string'||!backupNamePattern.test(name))fail(400,'INVALID_INPUT');return name;};
// All recovery state and uploaded archives are private server-side data, not public assets.
// Locks use mkdir, not process memory, so two processes sharing this directory cannot start two jobs.
export async function createRecoveryJobs(config,open,{audit=async()=>{},workspace=createWorkspace(config)}={}){
 if(config.RECOVERY_ENABLED!=='true'||!config.BACKUP_DIR||!isAbsolute(config.BACKUP_DIR))fail(503,'RECOVERY_DISABLED');
 await open(); // Validate vault root and key before creating job storage.
 const root=join(await fs.realpath(config.BACKUP_DIR),'.recovery-jobs');
 await fs.mkdir(root,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
 if(!(await fs.lstat(root)).isDirectory())fail(503,'RECOVERY_DISABLED');
 const maxBytes=Number(config.RECOVERY_UPLOAD_MAX_BYTES||32*1024*1024),chunkBytes=4*1024*1024;
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>8*1024*1024*1024)fail(503,'RECOVERY_DISABLED');
 const folder=id=>join(root,validId(id));
 const state=id=>join(folder(id),'state.json');
 async function read(id){return fs.readFile(state(id),'utf8').then(JSON.parse).catch(e=>{if(missing(e))return null;throw e;});}
 async function write(job){
  const path=state(job.id),temp=path+'.partial';
  await fs.writeFile(temp,JSON.stringify(job),{mode:0o600});await fs.rename(temp,path);
  return job;
 }
 async function lock(name,fn){
  const path=join(root,name);
  try{await fs.mkdir(path,{mode:0o700});}catch(e){if(e.code==='EEXIST')fail(409,'RECOVERY_BUSY');throw e;}
  try{return await fn();}finally{await fs.rmdir(path);}
 }
 function owned(job,actor){if(!job||job.actor!==String(actor))fail(404,'RECOVERY_NOT_FOUND');return job;}
 async function rows(){
  const entries=await fs.readdir(root,{withFileTypes:true});
  const jobs=await Promise.all(entries.filter(e=>e.isDirectory()&&idPattern.test(e.name)).map(e=>read(e.name)));
  return jobs.filter(Boolean).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
 }
 async function upload(actor,id,name,source,length){
  validId(id);validName(name);
  if(!Number.isSafeInteger(length)||length<=28||length>maxBytes)fail(413,'RECOVERY_UPLOAD_LIMIT');
  return lock('.upload-lock',async()=>{
   const v=await open();await v.recoveryReady();
   if(await read(id))fail(409,'RECOVERY_CONFLICT');
   if((await rows()).filter(j=>['uploaded','uploading'].includes(j.status)).length>=3)fail(409,'RECOVERY_UPLOAD_QUOTA');
   // Keep the existing low default; an admin must opt into larger archives.
   const policy=diskPolicy(config);
   try{await requireSpace(root,policy,length);}catch{fail(507,'RECOVERY_DISK_LOW');}
   await fs.mkdir(folder(id),{mode:0o700});
   const path=join(folder(id),'archive.erp');
   try{
    const fd=await fs.open(path,'wx',0o600);let received=0,checkpoint=0;
    try{for await(const chunk of source){received+=chunk.length;if(received>length||received>maxBytes)fail(413,'RECOVERY_UPLOAD_LIMIT');
     if(received-checkpoint>=16*1024*1024){try{await requireSpace(root,policy,length-received+chunk.length);}catch{fail(507,'RECOVERY_DISK_LOW');}checkpoint=received;}
     await fd.writeFile(chunk);
    }await fd.sync();}finally{await fd.close();}
    if(received!==length)fail(400,'INVALID_INPUT');
    const job={id,actor:String(actor),name,source:'upload',status:'uploaded',bytes:received,createdAt:time(),updatedAt:time()};
    await audit('uploaded',job);return await write(job);
   }catch(e){await fs.rm(folder(id),{recursive:true,force:true});throw e;}
  });
 }
 async function beginUpload(actor,id,{name,length,fingerprint}){
  validId(id);validName(name);
  if(!Number.isSafeInteger(length)||length<=28||length>maxBytes||typeof fingerprint!=='string'||!(/^[a-f0-9]{64}$/).test(fingerprint))fail(400,'INVALID_INPUT');
  return lock('.upload-lock',async()=>{
   const v=await open();await v.recoveryReady();
   const old=await read(id);
   if(old){owned(old,actor);if(!['uploading','uploaded'].includes(old.status)||old.name!==name||old.bytes!==length||old.fingerprint!==fingerprint)fail(409,'RECOVERY_CONFLICT');return old;}
   if((await rows()).filter(j=>['uploading','uploaded'].includes(j.status)).length>=3)fail(409,'RECOVERY_UPLOAD_QUOTA');
   try{await requireSpace(root,diskPolicy(config),length);}catch{fail(507,'RECOVERY_DISK_LOW');}
   await fs.mkdir(folder(id),{mode:0o700});
   try{
    await fs.writeFile(join(folder(id),'archive.erp'),'',{flag:'wx',mode:0o600});
    const job={id,actor:String(actor),name,source:'upload',status:'uploading',bytes:length,received:0,fingerprint,createdAt:time(),updatedAt:time()};
    await audit('upload-started',job);return await write(job);
   }catch(e){await fs.rm(folder(id),{recursive:true,force:true});throw e;}
  });
 }
 async function appendChunk(actor,id,offset,source,length){
  validId(id);
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(length)||length<1||length>chunkBytes)fail(400,'INVALID_INPUT');
  return lock('.upload-lock',async()=>{
   const job=owned(await read(id),actor);
   if(job.status!=='uploading'||job.received!==offset||length!==Math.min(chunkBytes,job.bytes-offset))fail(409,'RECOVERY_CONFLICT');
   const path=join(folder(id),'archive.erp'),st=await fs.lstat(path);
   if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size<offset)fail(409,'RECOVERY_CONFLICT');
   try{await requireSpace(root,diskPolicy(config),job.bytes-offset);}catch{fail(507,'RECOVERY_DISK_LOW');}
   const fd=await fs.open(path,'r+');let received=0;
   try{
    // A prior crash after fsync but before state publication can leave extra bytes.
    // Roll back to the durable offset before accepting a new chunk.
    if(st.size!==offset)await fd.truncate(offset);
    for await(const chunk of source){
     if(received+chunk.length>length)fail(413,'RECOVERY_UPLOAD_LIMIT');
     let at=0;while(at<chunk.length){const w=await fd.write(chunk,at,chunk.length-at,offset+received+at);if(!w.bytesWritten)throw Error('UPLOAD_WRITE_FAILED');at+=w.bytesWritten;}received+=chunk.length;
    }
    if(received!==length)fail(400,'INVALID_INPUT');
    await fd.sync();
   }catch(e){await fd.truncate(offset).catch(()=>{});throw e;}finally{await fd.close();}
   const complete=offset+received===job.bytes;
   const next={...job,received:offset+received,status:complete?'uploaded':'uploading',updatedAt:time()};
   if(complete)await audit('uploaded',next);
   return write(next);
  });
 }
 async function removeUpload(actor,id){
  return lock('.upload-lock',()=>lock('.active',async()=>{
   const job=owned(await read(id),actor);
   if(!['uploaded','uploading'].includes(job.status))fail(409,'RECOVERY_CONFLICT');
   await audit('upload-discarded',job);await fs.rm(folder(id),{recursive:true,force:true});
  }));
 }
 async function verify(actor,{id,source,name}){
  validName(name);const v=await open();await v.recoveryReady();
  if(source==='upload'){
   const job=owned(await read(id),actor);
   if(job.status!=='uploaded'||job.name!==name)fail(409,'RECOVERY_CONFLICT');
   return v.recoveryVerify(String(actor),name,join(folder(id),'archive.erp'));
  }
  if(source!=='server')fail(400,'INVALID_INPUT');
  return v.recoveryVerify(String(actor),name);
 }
 async function start(actor,{id,source,name}){
  validId(id);validName(name);
  if(!['server','upload'].includes(source))fail(400,'INVALID_INPUT');
  const old=await read(id);
  if(old){owned(old,actor);if(old.status==='uploading')fail(409,'RECOVERY_CONFLICT');if(old.name!==name||old.source!==source)fail(409,'RECOVERY_CONFLICT');if(old.status!=='uploaded')return old;}
  // Recheck all state while holding the global job lock. No automatic stale-lock eviction.
  const active=join(root,'.active');
  try{await fs.mkdir(active,{mode:0o700});}catch(e){if(e.code==='EEXIST')fail(409,'RECOVERY_BUSY');throw e;}
  let handedOff=false;
  try{
   const current=await read(id);
   if(current){owned(current,actor);if(current.status==='uploading')fail(409,'RECOVERY_CONFLICT');if(current.name!==name||current.source!==source)fail(409,'RECOVERY_CONFLICT');if(current.status!=='uploaded')return current;}
   if(source==='upload'&&!current)fail(404,'RECOVERY_NOT_FOUND');
   if(source==='server'&&current)fail(409,'RECOVERY_CONFLICT');
   const v=await open();await v.recoveryReady();
   if(source==='server'&&!(await v.status()).items.some(i=>i.name===name))fail(404,'RECOVERY_NOT_FOUND');
   if(!current)await fs.mkdir(folder(id),{mode:0o700});
   const job={id,actor:String(actor),name,source,status:'running',createdAt:current?.createdAt||time(),updatedAt:time()};
   try{await audit('started',job);await write(job);}catch(e){if(!current)await fs.rm(folder(id),{recursive:true,force:true});throw e;}
   handedOff=true;
   // Work continues after HTTP 202. Disk state survives browser disconnect. Process crash is NOT reported as success.
   void (async()=>{
    let next;
    try{
     const result=await v.restoreIsolated(String(actor),name,source==='upload'?join(folder(id),'archive.erp'):undefined);
     next={...job,status:'restored',result,updatedAt:time()};
    }catch(e){next={...job,status:'failed',error:e instanceof HttpError?e.code:'RECOVERY_FAILED',updatedAt:time()};}
    try{
     // Record terminal result before releasing lock. If audit/storage fails, fail closed and keep lock for operator inspection.
     await audit(next.status,next);await write(next);
     if(source==='upload')await fs.rm(join(folder(id),'archive.erp'),{force:true});
     await fs.rmdir(active);
    }catch{console.error('RECOVERY_RESULT_PERSIST_FAILED');}
   })();
   return job;
  }finally{if(!handedOff)await fs.rmdir(active);}
 }
 function present(job){return {...job,workspace:workspaceState(job.id)};}
 async function restored(actor,id){const job=owned(await read(id),actor);if(job.status!=='restored'||!job.result)fail(409,'RECOVERY_CONFLICT');return job;}
 async function preview(actor,id){
  // Read-only preview of the original restored copy, never the mutable active ERP.
  return lock('.active',async()=>{const job=await restored(actor,id);const result=await workspace.preview(job);await audit('previewed',job);return result;});
 }
 async function documentEntries(actor,id,options){return lock('.active',async()=>{const job=await restored(actor,id);const result=await workspace.documentEntries(job,options);await audit('documents-listed',job);return result;});}
 async function documentFile(actor,id,name,hash){return lock('.active',async()=>{const job=await restored(actor,id);const result=await workspace.readDocument(job,name,hash);await audit('document-accessed',job);return result;});}
 async function compare(actor,id){return lock('.active',async()=>{const job=await restored(actor,id);const result=await workspace.compare(job);await audit('compared',job);return result;});}
 async function prepare(actor,id){
  const active=join(root,'.active');
  try{await fs.mkdir(active,{mode:0o700});}catch(e){if(e.code==='EEXIST')fail(409,'RECOVERY_BUSY');throw e;}
  let handedOff=false;
  try{
   const old=await restored(actor,id);
   if(old.preparation?.status==='prepared')return present(old);
   if(old.preparation?.status==='preparing')fail(409,'RECOVERY_CONFLICT');
   const job={...old,preparation:{status:'preparing',startedAt:time()},updatedAt:time()};
   await audit('preparation-started',job);await write(job);handedOff=true;
   void(async()=>{
    let next;
    try{const p=await workspace.prepare(job);next={...job,preparation:{status:'prepared',...p},updatedAt:time()};}
    catch(e){next={...job,preparation:{status:'failed',error:e instanceof HttpError?e.code:'RECOVERY_WORKSPACE_FAILED'},updatedAt:time()};}
    try{await audit('preparation-'+next.preparation.status,next);await write(next);await fs.rmdir(active);}
    catch{console.error('RECOVERY_PREPARATION_PERSIST_FAILED');}
   })();return present(job);
  }finally{if(!handedOff)await fs.rmdir(active);}
 }
 async function openWorkspace(actor,id){return lock('.active',async()=>{
  const job=await restored(actor,id);if(job.preparation?.status!=='prepared')fail(409,'RECOVERY_CONFLICT');
  const existing=workspaceState(job.id);if(existing.running)return existing;
  // Cross-process lock remains for the whole lifetime of the local ERP worker. Crash locks are never evicted automatically.
  const lease=join(root,'.workspace');
  const port=Number(config.RECOVERY_WORKSPACE_PORT||4174);
  try{await fs.mkdir(lease,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;if(!await reclaimWorkspaceLease(lease,port))fail(409,'RECOVERY_WORKSPACE_BUSY');await fs.mkdir(lease,{mode:0o700});}
  const owner={kind:'workspace',pid:process.pid,host:hostname(),port,token:randomUUID(),childPid:null};
  try{control.atomic(join(lease,'owner.json'),owner);}catch(e){await fs.rm(lease,{recursive:true,force:true});throw e;}

  let released=false,launched=false;
  const release=async()=>{if(released)return;released=true;try{const actual=JSON.parse(await fs.readFile(join(lease,'owner.json'),'utf8'));if(actual.token!==owner.token)throw Error('LEASE_CHANGED');await fs.rm(lease,{recursive:true});}catch{console.error('RECOVERY_WORKSPACE_LOCK_REMAINS');}};
  try{
   await audit('workspace-opening',job);
   const result=await workspace.open(job,{onExit:release,onSpawn:pid=>{if(!Number.isInteger(pid)||pid<=0)throw Error('WORKSPACE_CHILD_UNKNOWN');owner.childPid=pid;control.atomic(join(lease,'owner.json'),owner);}});launched=true;
   try{await audit('workspace-opened',job);}catch(e){await workspace.close(job).catch(()=>{});throw e;}
   return result;
  }finally{if(!launched)await release();}
 });}
 async function closeWorkspace(actor,id){return lock('.active',async()=>{const job=await restored(actor,id);await audit('workspace-closing',job);const result=await workspace.close(job);await audit('workspace-closed',job);return result;});}
 return {maxBytes,upload,beginUpload,appendChunk,removeUpload,verify,start,preview,documentEntries,documentFile,compare,prepare,openWorkspace,closeWorkspace,get:async(actor,id)=>present(owned(await read(id),actor)),list:async actor=>(await rows()).filter(j=>j.actor===String(actor)).slice(0,30).map(present),ready:async()=>{const v=await open();await v.recoveryReady();return {ready:true,maxBytes,chunkBytes,workspaceAvailable:workspaceAvailable(config)};}};
}
