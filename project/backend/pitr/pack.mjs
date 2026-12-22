import * as fs from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {join,dirname} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {fail,regular} from './storage.mjs';

const magic=Buffer.from('ADPB1\n');
const limitEntries=200000;
export function parts(name){
 if(typeof name!=='string'||name.length>4096)fail('PITR_PACK_PATH');
 const p=name.split('/');
 if(p.some(x=>!x||x==='.'||x==='..'||/[\\:<>"|?*\x00-\x1f]/.test(x)||/[. ]$/.test(x)||/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(x)))fail('PITR_PACK_PATH');
 return p;
}
const header=obj=>{const b=Buffer.from(JSON.stringify(obj)),h=Buffer.alloc(4);if(b.length>16384)fail('PITR_PACK_HEADER');h.writeUInt32BE(b.length);return Buffer.concat([h,b]);};
export async function* pack(root){
 yield magic;let n=0;const seen=new Set();
 async function* walk(dir,prefix=''){
  const entries=(await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name));
  for(const entry of entries){
   const p=prefix+entry.name;parts(p);const k=p.toLowerCase();
   if(++n>limitEntries||seen.has(k))fail('PITR_PACK_ENTRIES');seen.add(k);
   const file=join(dir,entry.name),st=await fs.lstat(file);
   if(st.isDirectory()&&!st.isSymbolicLink()){
    yield header({p,t:'d',n:0});yield* walk(file,p+'/');
   }else{
    await regular(file);
    if(!Number.isSafeInteger(st.size))fail('PITR_PACK_SIZE');
    yield header({p,t:'f',n:st.size});
    let count=0;for await(const chunk of createReadStream(file)){count+=chunk.length;if(count>st.size)fail('PITR_PACK_CHANGED');yield chunk;}
    const after=await regular(file);if(count!==st.size||after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ino!==st.ino)fail('PITR_PACK_CHANGED');
   }
  }
 }
 yield* walk(root);yield Buffer.alloc(4);
}
// Only an authenticated plaintext package is passed here. Destination must not exist.
export async function unpack(file,dest){
 const st=await regular(file),fd=await fs.open(file,'r');let at=0,count=0;const seen=new Map();
 async function read(n){if(!Number.isSafeInteger(n)||n<0||at+n>st.size)fail('PITR_PACK_TRUNCATED');const b=Buffer.alloc(n);if((await fd.read(b,0,n,at)).bytesRead!==n)fail('PITR_PACK_TRUNCATED');at+=n;return b;}
 try{
  if(!(await read(magic.length)).equals(magic))fail('PITR_PACK_MAGIC');
  await fs.mkdir(dest,{mode:0o700});
  while(true){
   const h=(await read(4)).readUInt32BE();if(!h){if(at!==st.size)fail('PITR_PACK_TRAILING');break;}if(h>16384)fail('PITR_PACK_HEADER');
   const {p,t,n}=JSON.parse((await read(h)).toString('utf8')),ps=parts(p),k=p.toLowerCase(),parent=ps.slice(0,-1).join('/');
   if(++count>limitEntries||seen.has(k)||parent&&seen.get(parent.toLowerCase())!=='d'||!['d','f'].includes(t)||!Number.isSafeInteger(n)||n<0||t==='d'&&n!==0||at+n>st.size)fail('PITR_PACK_ENTRY');
   const out=join(dest,...ps);
   if(t==='d')await fs.mkdir(out,{mode:0o700});
   else if(n===0)await fs.writeFile(out,'',{flag:'wx',mode:0o600});
   else{await pipeline(createReadStream(file,{start:at,end:at+n-1}),createWriteStream(out,{flags:'wx',mode:0o600}));at+=n;}
   seen.set(k,t);
  }
  if(!seen.size)fail('PITR_PACK_EMPTY');
 }finally{await fd.close();}
 return count;
}

// pg_basebackup -Ft keeps all tablespaces in the private destination rather
// than writing to server-side absolute tablespace paths. Only regular USTAR
// files/directories are accepted; links, PAX/GNU extensions and extra tablespace
// archives are intentionally unsupported. pg_verifybackup checks the result.
function octal(buf){
 const s=buf.toString('ascii').replace(/\0.*$/s,'').trim();
 if(!/^[0-7]+$/.test(s))fail('PITR_TAR_NUMBER');
 const n=Number.parseInt(s,8);if(!Number.isSafeInteger(n))fail('PITR_TAR_NUMBER');return n;
}
const str=b=>b.subarray(0,b.indexOf(0)>=0?b.indexOf(0):b.length).toString('utf8');
export async function untar(file,dest){
 const info=await regular(file),fd=await fs.open(file,'r');let at=0,count=0,ended=false;const seen=new Set();
 try{
  while(at+512<=info.size){
   const h=Buffer.alloc(512);if((await fd.read(h,0,512,at)).bytesRead!==512)fail('PITR_TAR_TRUNCATED');at+=512;
   if(h.every(x=>x===0)){ended=true;break;}
   const checksum=octal(h.subarray(148,156));let sum=0;for(let i=0;i<512;i++)sum+=i>=148&&i<156?32:h[i];if(sum!==checksum)fail('PITR_TAR_CHECKSUM');
   const prefix=str(h.subarray(345,500)),raw=(prefix?prefix+'/':'')+str(h.subarray(0,100)),type=h[156],size=octal(h.subarray(124,136));
   if(![0,48,53].includes(type))fail('PITR_TAR_LINK_OR_UNSUPPORTED');
   // PostgreSQL emits some tar directory names with a single './' prefix.
   // Normalize that exact prefix only; traversal, absolute paths, nested dot
   // components and canonical-name collisions must still be rejected.
   const name=raw.replace(/^\.\//,'').replace(/\/$/,''),ps=parts(name),key=name.toLowerCase();
   if(++count>limitEntries||seen.has(key)||type===53&&size!==0||at+size>info.size)fail('PITR_TAR_ENTRY');seen.add(key);
   const path=join(dest,...ps);
   if(type===53){await fs.mkdir(path,{recursive:true,mode:0o700});}
   else{
    await fs.mkdir(dirname(path),{recursive:true,mode:0o700});
    if(size)await pipeline(createReadStream(file,{start:at,end:at+size-1}),createWriteStream(path,{flags:'wx',mode:0o600}));
    else await fs.writeFile(path,'',{flag:'wx',mode:0o600});
   }
   at+=Math.ceil(size/512)*512;
  }
  if(!ended||!count)fail('PITR_TAR_TRUNCATED');
  while(at<info.size){const b=Buffer.alloc(Math.min(65536,info.size-at));if((await fd.read(b,0,b.length,at)).bytesRead!==b.length||!b.every(x=>x===0))fail('PITR_TAR_TRAILING');at+=b.length;}
 }finally{await fd.close();}
}
export async function extractBase(tars,data){
 const allowed=new Set(['base.tar','pg_wal.tar','backup_manifest']),entries=await fs.readdir(tars);
 if(entries.length!==3||entries.some(n=>!allowed.has(n)))fail('PITR_TABLESPACE_UNSUPPORTED');
 await fs.mkdir(data,{mode:0o700});
 await untar(join(tars,'base.tar'),data);
 await fs.mkdir(join(data,'pg_wal'),{recursive:true,mode:0o700});
 await untar(join(tars,'pg_wal.tar'),join(data,'pg_wal'));
 await regular(join(tars,'backup_manifest'));
 await fs.copyFile(join(tars,'backup_manifest'),join(data,'backup_manifest'),fs.constants.COPYFILE_EXCL);
}
