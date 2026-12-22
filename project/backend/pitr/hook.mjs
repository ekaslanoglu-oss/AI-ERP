// PostgreSQL archive/restore command. No .env, database URL, network or ERP dependencies.
import * as fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {dirname,join,resolve,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {config,selectedRoot} from './config.mjs';
import {postgres} from './pg.mjs';
import {walName,segmentName,fail,directory,regular,putBoth,unseal,aad,exists,freeBytes,syncDir,safePath} from './storage.mjs';

export const walLimit=(name,size)=>segmentName.test(name)||name.endsWith('.partial')?size:1048576;
const equalPath=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
function walPath(data,value){
 const path=resolve(data,value);
 if(!equalPath(dirname(path),join(data,'pg_wal'))||!safePath(path))fail('PITR_WAL_PATH');
 return path;
}
export async function archive(c,path,name,{cwd=process.cwd(),pg=postgres(c)}={}){
 if(!walName.test(name))fail('PITR_WAL_NAME');
 const data=await directory(c.sourceDataDir);
 if(!equalPath(await directory(resolve(cwd)),data)||await pg.identity(data)!==c.cluster)fail('PITR_ARCHIVE_SOURCE');
 const file=walPath(data,path);if(basename(file)!==name)fail('PITR_WAL_NAME');
 await directory(join(data,'pg_wal'));
 const st=await regular(file),cap=walLimit(name,c.segmentSize);
 if(st.size<1||st.size>cap||segmentName.test(name)&&st.size!==cap)fail('PITR_WAL_SIZE');
 for(const root of c.roots)if(await freeBytes(root)<Math.max(c.policy?.criticalBytes||256*1024*1024,cap+256*1024*1024))fail('PITR_ARCHIVE_DISK_LOW');
 const result=await putBoth(c.roots,'wal',name+'.pwal',createReadStream(file),c.key,c.cluster,{limit:cap});
 const after=await regular(file);
 if(result.bytes!==st.size||after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ino!==st.ino)fail('PITR_WAL_CHANGED');
 // Return success to PostgreSQL only after both encrypted copies have authenticated.
}
export async function restoreWal(c,side,path,name,{cwd=process.cwd()}={}){
 if(!walName.test(name))fail('PITR_WAL_NAME');
 const data=await directory(resolve(cwd)),work=dirname(data);
 if(!equalPath(dirname(work),c.scratch)||!/^restore-[0-9a-f-]{36}$/.test(basename(work))||basename(data)!=='data')fail('PITR_RESTORE_SCOPE');
 const jobFile=join(work,'restore-job.json');
 if((await regular(jobFile)).size>16384)fail('PITR_RESTORE_SCOPE');
 const job=JSON.parse(await fs.readFile(jobFile,'utf8'));
 if(job.version!==1||job.cluster!==c.cluster||job.side!==side||job.data!==data||job.id!==basename(work).slice(8))fail('PITR_RESTORE_SCOPE');
 if(!segmentName.test(job.first)||!segmentName.test(job.last)||job.first>job.last)fail('PITR_RESTORE_SCOPE');
 if(segmentName.test(name)&&(name<job.first||name>job.last||name.slice(0,8)!==job.first.slice(0,8)))fail('PITR_WAL_NOT_FOUND');
 const root=selectedRoot(c,side),out=walPath(data,path);
 if(!['RECOVERYXLOG','RECOVERYHISTORY',name].includes(basename(out)))fail('PITR_RESTORE_SCOPE');
 await directory(join(data,'pg_wal'));
 if(await exists(out))await regular(out);
 const src=join(root,'wal',name+'.pwal');
 // Absence is a normal PostgreSQL probe, not success. Tampering is recorded for the drill.
 if(!await exists(src))fail('PITR_WAL_NOT_FOUND');
 const temp=out+'.'+randomUUID()+'.partial';
 try{
  const result=await unseal(src,c.key,aad(c.cluster,'wal',name+'.pwal'),{output:temp,limit:walLimit(name,c.segmentSize)});
  if(!result.bytes||segmentName.test(name)&&result.bytes!==c.segmentSize)fail('PITR_WAL_SIZE');
  await fs.rename(temp,out);await syncDir(dirname(out));
 }catch(e){
  await fs.appendFile(join(work,'wal-errors.log'),'WAL_READ_FAILED '+name+'\n',{mode:0o600}).catch(()=>{});
  throw e;
 }finally{await fs.rm(temp,{force:true});}
}
async function main(){
 const [action,file,...args]=process.argv.slice(2);
 try{
  if(action==='archive'&&args.length===2)await archive(await config(file,{tools:true}),...args);
  else if(action==='restore'&&args.length===3)await restoreWal(await config(file,{roots:args[0],scratch:true}),...args);
  else fail('PITR_HOOK_ARGUMENTS');
 }catch(e){
  // A non-zero code makes PostgreSQL retain/retry WAL. Do not expose paths/secrets.
  if(e.message!=='PITR_WAL_NOT_FOUND')console.error(/^PITR_[A-Z0-9_]+$/.test(e.message)?e.message:'PITR_HOOK_FAILED');
  process.exitCode=1;
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
