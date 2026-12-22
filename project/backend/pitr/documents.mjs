// Versioned external documents. An observed copy is not a proof of filesystem state at an arbitrary PITR instant.
import * as fs from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createReadStream} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {pack,unpack,parts} from './pack.mjs';
import {project} from './config.mjs';
import {directory,regular,overlap,fail,putBoth,putObject,readObject,unseal,aad,equalDigest,iso,safeDb,freeBytes,exists,syncFile,syncDir} from './storage.mjs';
import {copyAuthenticated,coldRoot} from './final-protection.mjs';
const category='documents', pattern=/^d-\d{13}-[0-9a-f]{16}$/;
const metaLimit=128*1024,MiB=1048576;
const stamp=()=>new Date().toISOString();
export async function documentManifest(root){
 const files=[],seen=new Set(),h=createHash('sha256');
 async function walk(dir,prefix=''){
  for(const e of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
   const name=prefix+e.name;parts(name);
   const key=name.toLowerCase();if(seen.has(key)||seen.size>=200000)fail('PITR_DOCUMENT_COLLISION');seen.add(key);
   const p=join(dir,e.name),st=await fs.lstat(p);
   if(st.isDirectory()&&!st.isSymbolicLink()){
    h.update(JSON.stringify(['d',name])+'\n');await walk(p,name+'/');
   }else{
    await regular(p);const sha=createHash('sha256');let bytes=0;
    for await(const chunk of createReadStream(p)){bytes+=chunk.length;sha.update(chunk);}
    const after=await regular(p);if(bytes!==st.size||after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ctimeMs!==st.ctimeMs||after.ino!==st.ino)fail('PITR_DOCUMENT_CHANGED');
    const row={name,bytes,sha256:sha.digest('hex')};files.push(row);h.update(JSON.stringify(['f',row])+'\n');
   }
  }
 }
 await walk(await directory(root));
 if(!files.length)fail('PITR_DOCUMENT_EMPTY');
 const bytes=files.reduce((n,f)=>n+f.bytes,0);if(!Number.isSafeInteger(bytes))fail('PITR_DOCUMENT_SIZE');
 return {files,bytes,sha256:h.digest('hex')};
}
function validate(c,m,id){
 if(!pattern.test(id||'')||!m||m.id!==id||m.version!==1||m.cluster!==c.cluster||!Number.isSafeInteger(m.generation)||m.generation<0||!safeDb(m.database)||!iso(m.captureFrom)||!iso(m.captureTo)||m.captureFrom>m.captureTo||!Number.isSafeInteger(m.files)||m.files<1||!Number.isSafeInteger(m.bytes)||m.bytes<0||!/^([0-9a-f]{64})$/.test(m.manifestSha256||'')||!Number.isSafeInteger(m.pack?.bytes)||m.pack.bytes<1||!/^([0-9a-f]{64})$/.test(m.pack?.sha256||''))fail('PITR_DOCUMENT_META');
 return m;
}
async function ensure(root,create){
 const path=join(root,category);
 if(create)await fs.mkdir(path,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
 return directory(path);
}
async function ids(root){
 if(!await exists(join(root,category)))return [];
 const p=await ensure(root,false),rows=await fs.readdir(p,{withFileTypes:true});if(rows.length>200000)fail('PITR_TOO_MANY_FILES');
 return rows.filter(x=>x.isFile()&&x.name.endsWith('.meta')&&pattern.test(x.name.slice(0,-5))).map(x=>x.name.slice(0,-5)).sort().reverse();
}
async function read(c,root,id){if(!pattern.test(id||''))fail('PITR_DOCUMENT_ID');return validate(c,await readObject(root,category,id+'.meta',c.key,c.cluster),id);}
async function pair(c,id){
 const rows=await Promise.all(c.roots.map(r=>read(c,r,id)));
 if(!rows.every(x=>JSON.stringify(x)===JSON.stringify(rows[0])))fail('PITR_DOCUMENT_PAIR');
 return rows[0];
}
export async function listDocuments(c){
 const lists=await Promise.all(c.roots.map(ids));if(lists.some(x=>JSON.stringify(x)!==JSON.stringify(lists[0])))fail('PITR_DOCUMENT_UNPAIRED');
 return Promise.all(lists[0].map(id=>pair(c,id)));
}
// Match the repository's ID sets first, then authenticate only the requested page.
export async function listDocumentPage(c,page=0,limit=25){
 if(!Number.isSafeInteger(page)||page<0||page>10000||![3,25].includes(limit))fail('PITR_DOCUMENT_PAGE');
 const lists=await Promise.all(c.roots.map(ids));if(lists.some(x=>JSON.stringify(x)!==JSON.stringify(lists[0])))fail('PITR_DOCUMENT_UNPAIRED');
 const chosen=lists[0].slice(page*limit,(page+1)*limit);
 return {items:await Promise.all(chosen.map(id=>pair(c,id))),total:lists[0].length,page,limit};
}
function matching(m,manifest){return m.files===manifest.files.length&&m.bytes===manifest.bytes&&m.manifestSha256===manifest.sha256;}
async function verifyPack(c,root,m){
 const hash=await unseal(join(root,category,m.id+'.pdoc'),c.key,aad(c.cluster,category,m.id+'.pdoc'),{limit:m.pack.bytes});
 if(!equalDigest(hash,m.pack))fail('PITR_DOCUMENT_DIGEST');
}
async function copyCold(c,m){
 if(!c.offsite)return false;
 const root=await coldRoot(c);await ensure(root,true);
 await copyAuthenticated(c,c.primary,root,category,m.id+'.pdoc',m.pack.bytes);
 await copyAuthenticated(c,c.primary,root,category,m.id+'.meta',metaLimit);
 await verifyPack(c,root,m);return true;
}
export async function captureDocuments(c,dir,active){
 if(!dir)fail('PITR_DOCUMENTS_NOT_CONFIGURED');
 const source=await directory(dir);
 for(const p of [c.primary,c.mirror,c.scratch,c.sourceDataDir,c.keyFile,c.file,project,...(c.offsite?[c.offsite]:[])])if(overlap(p,source))fail('PITR_DOCUMENT_PATH');
 const captureFrom=stamp(),before=await documentManifest(source);
 const previous=(await listDocuments(c)).find(m=>m.generation===active.generation&&m.database===active.database);
 if(previous&&matching(previous,before)){
  for(const root of c.roots)await verifyPack(c,root,previous);
  return {snapshot:previous,reused:true,observedAt:stamp(),offsiteVerified:await copyCold(c,previous),exactPitrTimeProven:false};
 }
 for(const root of [...c.roots,c.scratch]){
  if(await freeBytes(root)<before.bytes+Math.max(512*MiB,c.policy?.criticalBytes||0))fail('PITR_DOCUMENT_DISK_LOW');
 }
 for(const root of c.roots)await ensure(root,true);
 const id='d-'+Date.now()+'-'+randomUUID().replaceAll('-','').slice(0,16);
 const digest=await putBoth(c.roots,category,id+'.pdoc',pack(source),c.key,c.cluster);
 // Verify decrypted tree against both source passes before publishing metadata.
 const work=join(c.scratch,'doc-check-'+randomUUID());await fs.mkdir(work,{mode:0o700});
 try{
  const plain=join(work,'pack'),out=join(work,'tree');
  await unseal(join(c.primary,category,id+'.pdoc'),c.key,aad(c.cluster,category,id+'.pdoc'),{output:plain,limit:digest.bytes});
  await unpack(plain,out);const restored=await documentManifest(out),after=await documentManifest(source);
  if(restored.sha256!==before.sha256||after.sha256!==before.sha256||restored.bytes!==before.bytes)fail('PITR_DOCUMENT_CHANGED');
  const meta=validate(c,{version:1,id,cluster:c.cluster,generation:active.generation,database:active.database,captureFrom,captureTo:stamp(),files:before.files.length,bytes:before.bytes,manifestSha256:before.sha256,pack:digest},id);
  await putObject(c.roots,category,id+'.meta',meta,c.key,c.cluster);
  return {snapshot:meta,reused:false,offsiteVerified:await copyCold(c,meta),exactPitrTimeProven:false};
 }finally{await fs.rm(work,{recursive:true,force:true});}
}
export async function extractDocuments(c,id,parent,livePaths=[]){
 const root=await directory(parent);
 for(const path of [c.primary,c.mirror,c.scratch,c.sourceDataDir,c.keyFile,c.file,project,...(c.offsite?[c.offsite]:[]),...livePaths.filter(Boolean)]){
  let real=resolve(path);try{real=await fs.realpath(path);}catch(e){if(e.code!=='ENOENT')throw e;}
  if(overlap(root,real)||overlap(root,resolve(path)))fail('PITR_DOCUMENT_PATH');
 }
 const m=await pair(c,id);if(await freeBytes(root)<m.pack.bytes+m.bytes+Math.max(512*MiB,c.policy?.criticalBytes||0))fail('PITR_DOCUMENT_DISK_LOW');
 const work=join(root,'historical-documents-'+randomUUID()),out=join(work,'documents'),plain=join(work,'pack');
 await fs.mkdir(work,{mode:0o700});
 try{
  const digest=await unseal(join(c.roots.at(-1),category,id+'.pdoc'),c.key,aad(c.cluster,category,id+'.pdoc'),{output:plain,limit:m.pack.bytes});
  if(!equalDigest(digest,m.pack))fail('PITR_DOCUMENT_DIGEST');
  await unpack(plain,out);await fs.unlink(plain);const manifest=await documentManifest(out);if(!matching(m,manifest))fail('PITR_DOCUMENT_DIGEST');
  const report=join(work,'document-report.json');
  await fs.writeFile(report,JSON.stringify({snapshot:m,files:manifest.files,exactPitrTimeProven:false,activeERPChanged:false},null,2),{flag:'wx',mode:0o600});await syncFile(report);
  return {snapshot:m,documentDir:out,report,exactPitrTimeProven:false,activeERPChanged:false};
 }catch(e){await fs.rm(work,{recursive:true,force:true});throw e;}
}

// Optional scheduled ageing: older observed versions move to verified cold
// storage, never the active document folder. Two newest versions remain local.
export async function archiveOldDocuments(c,now=Date.now()){
 if(!c.autoRetention||!c.retentionDays||!c.offsite)return {state:'off'};
 const entries=await fs.readdir(c.primary);
 if(entries.some(n=>/^document-retention-[a-f0-9]{64}\.json$/.test(n)&&!entries.includes(n+'.complete')))fail('PITR_DOCUMENT_RETENTION_INTENT_REVIEW');
 const rows=(await listDocuments(c)).sort((a,b)=>b.captureTo.localeCompare(a.captureTo));
 if(rows.some(r=>Date.parse(r.captureTo)>now))fail('PITR_RETENTION_CLOCK');
 const old=rows.slice(2).filter(m=>Date.parse(m.captureTo)<now-c.retentionDays*86400000);
 if(!old.length)return {state:'nothing-eligible',expired:0};
 for(const m of rows.slice(0,2))for(const root of c.roots)await verifyPack(c,root,m);
 for(const m of old){for(const root of c.roots)await verifyPack(c,root,m);await copyCold(c,m);}
 const id=createHash('sha256').update(JSON.stringify(old.map(m=>m.id))).digest('hex'),audit=join(c.primary,'document-retention-'+id+'.json');
 await fs.writeFile(audit,JSON.stringify({at:stamp(),snapshots:old.map(m=>m.id),state:'intent'}),{flag:'wx',mode:0o600});await syncFile(audit);await syncDir(c.primary);
 for(const m of old)for(const ext of ['.meta','.pdoc'])for(const root of c.roots){const p=join(root,category,m.id+ext);await regular(p);await fs.unlink(p);await syncDir(join(root,category));}
 await fs.writeFile(audit+'.complete',JSON.stringify({at:stamp(),removed:old.length}),{flag:'wx',mode:0o600});await syncFile(audit+'.complete');await syncDir(c.primary);
 return {state:'completed',expired:old.length,coldCopiesPreserved:true};
}

// UI inspection decrypts a selected observed snapshot into private scratch,
// checks the complete manifest, and removes the temporary tree in all outcomes.
// No metadata is presented as verified file contents until this completes.
export async function inspectDocumentSnapshot(c,id,consume){
 const m=await pair(c,id);
 const root=await directory(c.scratch);
 if(await freeBytes(root)<m.pack.bytes+m.bytes+Math.max(512*MiB,c.policy?.criticalBytes||0))fail('PITR_DOCUMENT_DISK_LOW');
 const work=join(root,'doc-inspect-'+randomUUID()),plain=join(work,'pack'),out=join(work,'documents');
 await fs.mkdir(work,{mode:0o700});
 try{
  const digest=await unseal(join(c.roots.at(-1),category,id+'.pdoc'),c.key,aad(c.cluster,category,id+'.pdoc'),{output:plain,limit:m.pack.bytes});
  if(!equalDigest(digest,m.pack))fail('PITR_DOCUMENT_DIGEST');
  await unpack(plain,out);await fs.unlink(plain);
  const manifest=await documentManifest(out);if(!matching(m,manifest))fail('PITR_DOCUMENT_DIGEST');
  return await consume({snapshot:m,root:out,files:manifest.files});
 }finally{await fs.rm(work,{recursive:true,force:true});}
}
