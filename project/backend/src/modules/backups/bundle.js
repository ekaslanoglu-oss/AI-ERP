import * as fs from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';

const fail=()=>{throw Error('INVALID_BUNDLE');};
function pathParts(name){
 const parts=name.split('/');
 if(parts.some(part=>!part||part==='.'||part==='..'||/[\\:\x00-\x1f]/.test(part)||/[. ]$/.test(part)))fail();
 return parts;
}
async function* walk(dir,base=''){
 for(const ent of await fs.readdir(dir,{withFileTypes:true})){
  const name=base+ent.name;
  pathParts(name);
  const path=join(dir,ent.name);
  const st=await fs.lstat(path);
  if(st.isDirectory())yield* walk(path,name+'/');
  else if(st.isFile()&&st.nlink===1)yield {path,name,st};
  else fail();
 }
}
function frame(kind,data=Buffer.alloc(0)){
 if(data.length>1048576)fail();
 const header=Buffer.alloc(5);header[0]=kind;header.writeUInt32BE(data.length,1);
 return Buffer.concat([header,data]);
}
export const bundle=dir=>async function*(source){
 yield Buffer.from('ADMF1');
 for await(const chunk of source){
  for(let i=0;i<chunk.length;i+=65536)yield frame(1,chunk.subarray(i,i+65536));
 }
 let count=0;
 for await(const {path,name,st} of walk(dir)){
  yield frame(2,Buffer.from(name));
  for await(const chunk of createReadStream(path))yield frame(3,chunk);
  const after=await fs.lstat(path);
  if(st.size!==after.size||st.mtimeMs!==after.mtimeMs||st.ino!==after.ino)fail();
  count++;
 }
 if(!count)throw Error('EMPTY_DOCUMENT_ROOT');
 yield frame(4);
};
export async function inspect(streams,dest){
 let buf=Buffer.alloc(0),mode='',head=Buffer.alloc(0),db,doc,count=0,done=false;
 const write=async(data,handle)=>{
  if(head.length<5&&!count)head=Buffer.concat([head,data.subarray(0,5-head.length)]);
  if(handle)await handle.writeFile(data);
 };
 try{
  if(dest)db=await fs.open(join(dest,'database.dump'),'wx',0o600);
  await pipeline(...streams,async function(source){
   for await(const data of source){
    if(mode==='PGDMP'){await write(data,db);continue;}
    buf=Buffer.concat([buf,data]);
    if(!mode){
     if(buf.length<5)continue;
     mode=buf.subarray(0,5).toString();
     if(mode==='PGDMP'){await write(buf,db);buf=Buffer.alloc(0);continue;}
     if(mode!=='ADMF1')fail();
     buf=buf.subarray(5);
    }
    while(buf.length>=5){
     const kind=buf[0],n=buf.readUInt32BE(1);
     if(done||n>1048576)fail();
     if(buf.length<5+n)break;
     const bytes=buf.subarray(5,5+n);buf=buf.subarray(5+n);
     if(kind===1&&!count)await write(bytes,db);
     else if(kind===2){
      const parts=pathParts(bytes.toString());
      count++;
      if(dest){
       await doc?.close();
       const path=join(dest,'documents',...parts);
       await fs.mkdir(dirname(path),{recursive:true,mode:0o700});
       doc=await fs.open(path,'wx',0o600);
      }
     }else if(kind===3&&count)await write(bytes,doc);
     else if(kind===4&&count&&!n)done=true;
     else fail();
    }
   }
  });
  if(head.toString()!=='PGDMP'||buf.length||(mode==='ADMF1'&&!done))fail();
  return count;
 }finally{await db?.close();await doc?.close();}
}
