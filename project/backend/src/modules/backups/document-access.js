// Private document reads. Only authenticated manifest entries; never return an OS path.
import * as fs from 'node:fs/promises';
import {join,resolve,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {parts} from '../../../pitr/pack.mjs';
import {HttpError} from '../../core/http-error.js';
export const documentLimit=64*1024*1024;
const fail=(status,code)=>{throw new HttpError(status,code);};
export function documentPage(rows,{q='',page=0,limit=50}={}){
 if(typeof q!=='string'||q.length>200||!Number.isSafeInteger(page)||page<0||page>10000||![25,50,100].includes(limit))fail(400,'INVALID_INPUT');
 const search=q.toLocaleLowerCase('tr-TR').trim();
 const filtered=rows.filter(r=>!search||r.name.toLocaleLowerCase('tr-TR').includes(search)).sort((a,b)=>a.name.localeCompare(b.name,'tr'));
 return {items:filtered.slice(page*limit,(page+1)*limit),total:filtered.length,page,limit};
}
export async function verifiedDocument(root,rows,name,expected){
 if(typeof name!=='string'||name.length>4096||typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected))fail(400,'INVALID_INPUT');
 let components;try{components=parts(name);}catch{fail(400,'INVALID_INPUT');}
 const row=rows.find(r=>r.name===name&&r.sha256===expected);
 if(!row)fail(404,'RECOVERY_DOCUMENT_UNAVAILABLE');
 if(row.bytes>documentLimit)fail(413,'RECOVERY_DOCUMENT_LIMIT');
 const real=await fs.realpath(root);
 let path=real;
 // Reject every symlink/junction and hard-linked file, not merely the last component.
 for(let i=0;i<components.length;i++){
  path=join(path,components[i]);const st=await fs.lstat(path);
  if(st.isSymbolicLink()||(i===components.length-1?(!st.isFile()||st.nlink!==1):!st.isDirectory()))fail(409,'RECOVERY_DOCUMENT_UNAVAILABLE');
 }
 if(resolve(await fs.realpath(path))!==resolve(path))fail(409,'RECOVERY_DOCUMENT_UNAVAILABLE');
 const before=await fs.lstat(path);
 if(before.size!==row.bytes||before.size>documentLimit)fail(409,'RECOVERY_DOCUMENT_UNAVAILABLE');
 const fd=await fs.open(path,'r');
 try{
  const opened=await fd.stat();
  if(!opened.isFile()||opened.nlink!==1||opened.size!==before.size||opened.ino!==before.ino||opened.dev!==before.dev)fail(409,'RECOVERY_DOCUMENT_UNAVAILABLE');
  // Bounded memory even if a file changes concurrently.
  const bytes=Buffer.alloc(row.bytes);let offset=0;
  while(offset<bytes.length){const n=(await fd.read(bytes,offset,bytes.length-offset,offset)).bytesRead;if(!n)fail(409,'RECOVERY_DOCUMENT_UNAVAILABLE');offset+=n;}
  const after=await fd.stat();
  if(after.size!==row.bytes||after.mtimeMs!==opened.mtimeMs||after.ctimeMs!==opened.ctimeMs||createHash('sha256').update(bytes).digest('hex')!==expected)fail(409,'RECOVERY_DOCUMENT_UNAVAILABLE');
  return {name:basename(name),bytes};
 }finally{await fd.close();}
}
