// ADMASOL PITR 10.8. New format, separate from .erp. No third party dependencies.
import * as fs from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from 'node:crypto';
import {createGzip,createGunzip} from 'node:zlib';
import {Readable,Transform,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {join,dirname,resolve,relative,isAbsolute,sep} from 'node:path';
import {hostname} from 'node:os';

export const fail=code=>{throw Error(code);};
export const walName=/^(?:[0-9A-F]{24}(?:\.[0-9A-F]{8}\.backup|\.partial)?|[0-9A-F]{8}\.history)$/;
export const segmentName=/^[0-9A-F]{24}$/;
export const idPattern=/^[bme]-\d{13}-[0-9a-f]{16}$/;
export const newId=kind=>kind+'-'+Date.now()+'-'+randomBytes(8).toString('hex');
export const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export const numericId=v=>typeof v==='string'&&/^\d{10,20}$/.test(v);
export const safePath=p=>typeof p==='string'&&isAbsolute(p)&&/^[a-zA-Z0-9_ .:/\\()\-]+$/.test(p);
export const safeDb=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(v)&&!['postgres','template0','template1'].includes(v);
export const safeRole=v=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(v);
const samePath=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
export function inside(a,b){const r=relative(a,b);return !r||(!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep));}
export const overlap=(a,b)=>inside(a,b)||inside(b,a);
export async function regular(p){const s=await fs.lstat(p);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1)fail('PITR_NOT_REGULAR');return s;}
export async function directory(p){
 if(!safePath(p))fail('PITR_PATH');
 const real=await fs.realpath(p);
 if(!samePath(resolve(p),real)||!(await fs.lstat(real)).isDirectory())fail('PITR_DIRECTORY');
 return real;
}
export async function exists(p){try{await fs.lstat(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
export async function privateKey(p){
 if(!safePath(p)||!samePath(await fs.realpath(p),resolve(p))||(await regular(p)).size>256)fail('PITR_KEY');
 const v=(await fs.readFile(p,'utf8')).trim();if(!/^[0-9a-f]{64}$/i.test(v))fail('PITR_KEY');return Buffer.from(v,'hex');
}
export async function syncFile(p){const f=await fs.open(p,'r+');try{await f.sync();}finally{await f.close();}}
export async function syncDir(p){if(process.platform!=='win32'){const f=await fs.open(p,'r');try{await f.sync();}finally{await f.close();}}}
const MAGIC=Buffer.from('ADPITR1\n'),PREFIX=MAGIC.length+12,TAG=16;
function meter(limit){
 const h=createHash('sha256');let bytes=0;
 return {stream:new Transform({transform(b,e,cb){bytes+=b.length;if(bytes>limit)return cb(Error('PITR_SIZE_LIMIT'));h.update(b);cb(null,b);}}),result:()=>({bytes,sha256:h.digest('hex')})};
}
export const equalDigest=(a,b)=>a?.bytes===b?.bytes&&a?.sha256===b?.sha256;
const nullStream=()=>new Writable({write(_c,_e,cb){cb();}});
const inputStream=input=>Buffer.isBuffer(input)?Readable.from([input]):input;
export async function seal(input,temp,key,aad,limit=Number.MAX_SAFE_INTEGER){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv),m=meter(limit);
 cipher.setAAD(Buffer.from(aad));
 await fs.writeFile(temp,Buffer.concat([MAGIC,iv]),{flag:'wx',mode:0o600});
 try{
  await pipeline(inputStream(input),m.stream,createGzip({level:3}),cipher,createWriteStream(temp,{flags:'a'}));
  await fs.appendFile(temp,cipher.getAuthTag());await syncFile(temp);
  return m.result();
 }catch(e){await fs.rm(temp,{force:true});throw e;}
}
export async function unseal(file,key,aad,{output,limit=Number.MAX_SAFE_INTEGER,capture=false}={}){
 if(output&&capture)fail('PITR_OUTPUT');
 const st=await regular(file);if(st.size<=PREFIX+TAG)fail('PITR_CIPHERTEXT');
 const fd=await fs.open(file,'r'),head=Buffer.alloc(PREFIX),tag=Buffer.alloc(TAG);
 try{if((await fd.read(head,0,PREFIX,0)).bytesRead!==PREFIX||(await fd.read(tag,0,TAG,st.size-TAG)).bytesRead!==TAG)fail('PITR_CIPHERTEXT');}finally{await fd.close();}
 if(!head.subarray(0,MAGIC.length).equals(MAGIC))fail('PITR_CIPHERTEXT');
 const decipher=createDecipheriv('aes-256-gcm',key,head.subarray(MAGIC.length));decipher.setAAD(Buffer.from(aad));decipher.setAuthTag(tag);
 const m=meter(limit),chunks=[];
 // A caller must only consume output after the complete GCM tag has been checked.
 const sink=output?createWriteStream(output,{flags:'wx',mode:0o600}):capture?new Writable({write(b,_e,cb){chunks.push(Buffer.from(b));cb();}}):nullStream();
 try{await pipeline(createReadStream(file,{start:PREFIX,end:st.size-TAG-1}),decipher,createGunzip(),m.stream,sink);if(output)await syncFile(output);}
 catch(e){if(output&&e.code!=='EEXIST')await fs.rm(output,{force:true});throw e;}
 return {...m.result(),...(capture?{data:Buffer.concat(chunks)}:{})};
}
// Exclusive immutable publication. Never replace an existing archive even on duplicate/retry.
// Hard-link is the atomic no-replace primitive; unsupported storage fails closed.
export async function publish(temp,dest,expected,key,aad,limit){
 const tmp=await unseal(temp,key,aad,{limit});if(!equalDigest(tmp,expected))fail('PITR_WRITE_VERIFY');
 try{await fs.link(temp,dest);}
 catch(e){if(e.code!=='EEXIST')throw e;}
 // The newly linked file temporarily has two links. Remove only our own temp before reading it.
 await fs.unlink(temp);
 await syncDir(dirname(dest));
 const actual=await unseal(dest,key,aad,{limit});
 if(!equalDigest(actual,expected))fail('PITR_ARCHIVE_CONFLICT');
 return actual;
}
export async function putBoth(roots,category,name,input,key,cluster,{limit=Number.MAX_SAFE_INTEGER,expected=null}={}){
 const aad='ADMASOL-PITR/1/'+cluster+'/'+category+'/'+name;
 const first=join(roots[0],category,name),second=join(roots[1],category,name);
 const temp=first+'.'+randomUUID()+'.partial',copy=second+'.'+randomUUID()+'.partial';
 let hash;
 try{
  hash=await seal(input,temp,key,aad,limit);
  if(expected&&!equalDigest(expected,hash))fail('PITR_SOURCE_CHANGED');
  await publish(temp,first,hash,key,aad,limit);
  await fs.copyFile(first,copy,fs.constants.COPYFILE_EXCL);await syncFile(copy);
  await publish(copy,second,hash,key,aad,limit);
  return hash;
 }finally{await fs.rm(temp,{force:true});await fs.rm(copy,{force:true});}
}
export const aad=(cluster,category,name)=>'ADMASOL-PITR/1/'+cluster+'/'+category+'/'+name;
export async function readObject(root,category,name,key,cluster){
 const v=await unseal(join(root,category,name),key,aad(cluster,category,name),{capture:true,limit:128*1024});
 return JSON.parse(v.data.toString('utf8'));
}
export async function putObject(roots,category,name,obj,key,cluster){
 return putBoth(roots,category,name,Buffer.from(JSON.stringify(obj)),key,cluster,{limit:128*1024});
}
export async function listIds(root,category,prefix){
 const names=await fs.readdir(join(root,category),{withFileTypes:true});
 if(names.length>200000)fail('PITR_TOO_MANY_FILES');
 return names.filter(x=>x.isFile()&&x.name.endsWith('.meta')&&idPattern.test(x.name.slice(0,-5))&&x.name.startsWith(prefix+'-')).map(x=>x.name.slice(0,-5)).sort().reverse();
}
export async function readPair(roots,category,id,key,cluster){
 if(!idPattern.test(id))fail('PITR_ID');
 const a=await readObject(roots[0],category,id+'.meta',key,cluster);
 const b=await readObject(roots[1],category,id+'.meta',key,cluster);
 if(JSON.stringify(a)!==JSON.stringify(b))fail('PITR_MIRROR_MISMATCH');
 return a;
}
export async function lock(root,fn){
 const p=join(root,'.pitr-operation.lock');
 try{await fs.mkdir(p,{mode:0o700});}catch(e){if(e.code==='EEXIST')fail('PITR_BUSY');throw e;}
 try{await fs.writeFile(join(p,'owner.json'),JSON.stringify({pid:process.pid,host:hostname(),at:new Date().toISOString()}),{flag:'wx',mode:0o600});return await fn();}
 finally{await fs.rm(p,{recursive:true,force:true});}
}
export async function freeBytes(p){const st=await fs.statfs(p);return st.bavail*st.bsize;}

// No automatic stale lease removal. PID reuse or another host fails closed.
export async function reap(root){
 const p=join(root,'.pitr-operation.lock'),owner=join(p,'owner.json');
 await directory(p);
 const a=JSON.parse(await fs.readFile(owner,'utf8'));
 if(a.host!==hostname()||!Number.isInteger(a.pid)||a.pid<1)fail('PITR_LOCK_UNVERIFIED');
 try{process.kill(a.pid,0);fail('PITR_BUSY');}catch(e){if(e.code!=='ESRCH')throw e;}
 const b=JSON.parse(await fs.readFile(owner,'utf8'));if(JSON.stringify(a)!==JSON.stringify(b))fail('PITR_LOCK_CHANGED');
 await fs.rename(p,p+'.retired-'+randomUUID());return true;
}
