import * as fs from 'node:fs/promises';
import {createDecipheriv,createHash} from 'node:crypto';
import {Transform} from 'node:stream';
import {isAbsolute,basename,resolve} from 'node:path';
import {inspect} from './bundle.mjs';

export const archivePattern=/^(manual|daily|weekly|monthly|release)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.erp$/;
export function fail(code){throw new Error(code);}
export function localPath(value){
 if(typeof value!=='string')fail('PATH_REQUIRED');
 let s=value.trim();
 if(s.startsWith('"')&&s.endsWith('"'))s=s.slice(1,-1);
 if(!s||s.length>4096||/[\x00-\x1f"]/u.test(s)||!isAbsolute(s)||(process.platform==='win32'&&!/^[A-Za-z]:[\\/]/.test(s)))fail('LOCAL_PATH_REQUIRED');
 return resolve(s);
}
export async function regular(value){
 const path=localPath(value),st=await fs.lstat(path);
 if(!st.isFile()||st.isSymbolicLink())fail('REGULAR_FILE_REQUIRED');
 return localPath(await fs.realpath(path));
}
export async function directory(value){
 const path=localPath(value),st=await fs.lstat(path);
 if(!st.isDirectory()||st.isSymbolicLink())fail('DIRECTORY_REQUIRED');
 return localPath(await fs.realpath(path));
}
export async function archiveSpec(input){
 const archive=await regular(input.archive),key=await regular(input.key);
 const name=(typeof input.originalName==='string'&&input.originalName.trim())||basename(archive);
 if(!archivePattern.test(name))fail('ORIGINAL_NAME_REQUIRED');
 if(archive===key)fail('INVALID_KEY');
 return {archive,key,name};
}
export async function readArchive(spec,destination){
 const k=await fs.open(spec.key,'r');let key;
 try{const s=await k.stat();if(!s.isFile()||s.size>256)fail('INVALID_KEY');const hex=(await k.readFile('utf8')).trim();if(!/^[a-fA-F0-9]{64}$/.test(hex))fail('INVALID_KEY');key=Buffer.from(hex,'hex');}
 finally{await k.close();}
 const fd=await fs.open(spec.archive,'r');
 try{
  const before=await fd.stat();if(!before.isFile()||before.size<=28||!Number.isSafeInteger(before.size))fail('INVALID_ARCHIVE');
  const iv=Buffer.alloc(12),tag=Buffer.alloc(16);
  if((await fd.read(iv,0,12,0)).bytesRead!==12||(await fd.read(tag,0,16,before.size-16)).bytesRead!==16)fail('INVALID_ARCHIVE');
  const hash=createHash('sha256');hash.update(iv);
  const digest=new Transform({transform(data,encoding,callback){hash.update(data);callback(null,data);}});
  const decrypt=createDecipheriv('aes-256-gcm',key,iv);decrypt.setAAD(Buffer.from(spec.name));decrypt.setAuthTag(tag);
  const stream=fd.createReadStream({start:12,end:before.size-17,autoClose:false});
  const data=await inspect([stream,digest,decrypt],destination,{details:true});
  const after=await fd.stat();
  if(before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs||before.ino!==after.ino)fail('ARCHIVE_CHANGED');
  return {name:spec.name,bytes:before.size,sha256:hash.update(tag).digest('hex'),...data};
 }finally{key.fill(0);await fd.close();}
}
