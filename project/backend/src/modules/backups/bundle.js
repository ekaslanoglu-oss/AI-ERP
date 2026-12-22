import * as fs from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';

const fail=()=>{throw Error('INVALID_BUNDLE');};
function pathParts(name){
 const parts=name.split('/');
 if(parts.some(part=>!part||part==='.'||part==='..'||/[\\:<>"|?*\x00-\x1f]/.test(part)||/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part)||/[. ]$/.test(part)))fail();
 return parts;
}
async function* walk(dir,base=''){
 for(const ent of await fs.readdir(dir,{withFileTypes:true})){
  const name=base+ent.name;pathParts(name);
  const path=join(dir,ent.name),st=await fs.lstat(path);
  if(st.isDirectory()&&!st.isSymbolicLink())yield* walk(path,name+'/');
  else if(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1)yield {path,name,st};
  else fail();
 }
}
function frame(kind,data=Buffer.alloc(0)){
 if(data.length>1048576)fail();
 const header=Buffer.alloc(5);header[0]=kind;header.writeUInt32BE(data.length,1);return Buffer.concat([header,data]);
}
function validatedMetadata(m){
 if(!m||typeof m!=='object'||m.format!==2||typeof m.startedAt!=='string'||!Number.isFinite(Date.parse(m.startedAt))||new Date(m.startedAt).toISOString()!==m.startedAt||typeof m.release!=='string'||!/^\d+\.\d+(\.\d+)?$/.test(m.release)||typeof m.applicationVersion!=='string'||!/^\d+\.\d+\.\d+$/.test(m.applicationVersion)||typeof m.includesDocuments!=='boolean')fail();
 const value={format:2,startedAt:m.startedAt,release:m.release,applicationVersion:m.applicationVersion,includesDocuments:m.includesDocuments};
 if(m.pointInTime!==undefined){
  const p=m.pointInTime;
  if(!p||typeof p.targetAt!=='string'||!Number.isFinite(Date.parse(p.targetAt))||new Date(p.targetAt).toISOString()!==p.targetAt||p.targetAt>=m.startedAt||!['operator-confirmed','not-configured'].includes(p.documents)||m.includesDocuments!==(p.documents==='operator-confirmed'))fail();
  value.pointInTime={targetAt:p.targetAt,documents:p.documents};
 }
 return value;
}
// ADMF2 stores metadata inside the authenticated ciphertext. ADMF1 and raw PGDMP stay readable.
export const bundle=(dir,metadata=null)=>async function*(source){
 yield Buffer.from(metadata?'ADMF2':'ADMF1');
 if(metadata)yield frame(0,Buffer.from(JSON.stringify(validatedMetadata(metadata))));
 for await(const chunk of source){for(let i=0;i<chunk.length;i+=65536)yield frame(1,chunk.subarray(i,i+65536));}
 let count=0;const captured=new Map();
 if(dir)for await(const {path,name,st} of walk(dir)){
  if(captured.has(name.toLowerCase()))fail();captured.set(name.toLowerCase(),[name,st.size,st.mtimeMs,st.ctimeMs,st.ino]);
  yield frame(2,Buffer.from(name));
  for await(const chunk of createReadStream(path))yield frame(3,chunk);
  const after=await fs.lstat(path);if(st.size!==after.size||st.mtimeMs!==after.mtimeMs||st.ino!==after.ino)fail();count++;
 }
 if(dir){let seen=0;for await(const {name,st} of walk(dir)){if(JSON.stringify(captured.get(name.toLowerCase()))!==JSON.stringify([name,st.size,st.mtimeMs,st.ctimeMs,st.ino]))fail();seen++;}if(seen!==count)fail();}
 if(dir&&!count)throw Error('EMPTY_DOCUMENT_ROOT');
 if(!metadata&&!count)fail();
 yield frame(4);
};
export async function inspect(streams,dest,{details=false,documentsOnly=false}={}){
 let buf=Buffer.alloc(0),mode='',head=Buffer.alloc(0),db,doc,count=0,done=false,metadata=null;
 const names=new Set(),directories=new Set();
 const write=async(data,handle)=>{if(head.length<5&&!count)head=Buffer.concat([head,data.subarray(0,5-head.length)]);if(handle)await handle.writeFile(data);};
 try{
  if(dest&&!documentsOnly)db=await fs.open(join(dest,'database.dump'),'wx',0o600);
  await pipeline(...streams,async function(source){
   for await(const data of source){
    if(mode==='PGDMP'){await write(data,db);continue;}
    buf=Buffer.concat([buf,data]);
    if(!mode){if(buf.length<5)continue;mode=buf.subarray(0,5).toString();if(mode==='PGDMP'){await write(buf,db);buf=Buffer.alloc(0);continue;}if(!['ADMF1','ADMF2'].includes(mode))fail();buf=buf.subarray(5);}
    while(buf.length>=5){
     const kind=buf[0],n=buf.readUInt32BE(1);if(done||n>1048576)fail();if(buf.length<5+n)break;
     const bytes=buf.subarray(5,5+n);buf=buf.subarray(5+n);
     if(kind===0&&mode==='ADMF2'&&!metadata&&!head.length&&!count){if(n>4096)fail();metadata=validatedMetadata(JSON.parse(bytes.toString('utf8')));continue;}
     if(mode==='ADMF2'&&!metadata)fail();
     if(kind===1&&!count)await write(bytes,db);
     else if(kind===2&&head.toString()==='PGDMP'){
      const name=bytes.toString('utf8'),parts=pathParts(name),canonical=name.toLowerCase();if(names.has(canonical)||directories.has(canonical)||names.size>=100000)fail();for(let i=1;i<parts.length;i++){const parent=parts.slice(0,i).join('/').toLowerCase();if(names.has(parent))fail();directories.add(parent);}names.add(canonical);count++;
      if(dest){await doc?.close();const path=join(dest,'documents',...parts);await fs.mkdir(dirname(path),{recursive:true,mode:0o700});doc=await fs.open(path,'wx',0o600);}
     }else if(kind===3&&count)await write(bytes,doc);
     else if(kind===4&&!n&&(count||mode==='ADMF2'))done=true;
     else fail();
    }
   }
  });
  if(head.toString()!=='PGDMP'||buf.length||(mode!=='PGDMP'&&!done)||(mode==='ADMF2'&&(!metadata||metadata.includesDocuments!==Boolean(count))))fail();
  return details?{documents:count,metadata}:count;
 }finally{await db?.close();await doc?.close();}
}
