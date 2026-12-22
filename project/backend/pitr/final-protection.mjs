// Optional 10.9 cold archive and retention. No source pg_wal, DB or active pointer mutations.
import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {categories} from './config.mjs';
import {directory,regular,exists,fail,aad,unseal,equalDigest,publish,syncFile,syncDir,listIds,readPair,readObject,segmentName,freeBytes} from './storage.mjs';
import {baseMeta,markMeta,evidenceMeta,chainFor,segments} from './chain.mjs';
import {scan} from './operations.mjs';

const MiB=1024*1024;
export const policyDefaults={warningBytes:2048*MiB,criticalBytes:256*MiB};
export async function capacity(p,policy=policyDefaults){
 try{const {blocks,bsize,bavail}=await fs.statfs(p),free=bavail*bsize,total=blocks*bsize;
  if(!Number.isSafeInteger(free)||!Number.isSafeInteger(total)||free<0||free>total)throw Error();
  return {free,total,state:free<policy.criticalBytes?'critical':free<policy.warningBytes?'warning':'ok'};
 }catch{return {free:null,total:null,state:'unknown'};}
}
export async function storageHealth(c){
 const [primary,mirror,scratch,source,offsite]=await Promise.all([c.primary,c.mirror,c.scratch,c.sourceDataDir,c.offsite].map(p=>p?capacity(p,c.policy):null));
 return {primary,mirror,scratch,source,offsite,warningBytes:(c.policy||policyDefaults).warningBytes,criticalBytes:(c.policy||policyDefaults).criticalBytes,retentionDays:c.retentionDays||null};
}
export async function coldRoot(c){
 if(!c.offsite)fail('PITR_OFFSITE_REQUIRED');
 const root=await directory(c.offsite);
 for(const cat of categories){await fs.mkdir(join(root,cat),{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});await directory(join(root,cat));}
 return root;
}
export async function copyAuthenticated(c,source,dest,category,name,limit){
 const from=join(source,category,name),to=join(dest,category,name),ad=aad(c.cluster,category,name);
 const expected=await unseal(from,c.key,ad,{limit});
 if(await exists(to)){
  if(!equalDigest(expected,await unseal(to,c.key,ad,{limit})))fail('PITR_OFFSITE_CONFLICT');
  return expected;
 }
 const state=await capacity(dest,c.policy);
 if(state.state==='unknown'||state.free<(c.policy||policyDefaults).criticalBytes+(await regular(from)).size)fail('PITR_OFFSITE_DISK_LOW');
 const temp=to+'.'+randomUUID()+'.partial';
 try{
  await fs.copyFile(from,temp,fs.constants.COPYFILE_EXCL);await syncFile(temp);
  await publish(temp,to,expected,c.key,ad,limit);
  return expected;
 }finally{await fs.rm(temp,{force:true});}
}
const metaLimit=128*1024;
export async function exportChain(c,base,mark,{root,progress=()=>{}}={}){
 const target=root||await coldRoot(c);
 const list=await scan(c,base,mark,c.roots,{progress});
 // Commit marker published LAST. A partial copy is never a verified time range.
 await copyAuthenticated(c,c.primary,target,'bases',base.id+'.pbase',base.pack.bytes);
 for(const name of list)await copyAuthenticated(c,c.primary,target,'wal',name+'.pwal',c.segmentSize);
 await copyAuthenticated(c,c.primary,target,'bases',base.id+'.meta',metaLimit);
 await copyAuthenticated(c,c.primary,target,'marks',mark.id+'.meta',metaLimit);
 await scan(c,base,mark,[target],{progress});
 const [b,m]=await Promise.all([readObject(target,'bases',base.id+'.meta',c.key,c.cluster),readObject(target,'marks',mark.id+'.meta',c.key,c.cluster)]);
 if(JSON.stringify(b)!==JSON.stringify(base)||JSON.stringify(m)!==JSON.stringify(mark))fail('PITR_OFFSITE_CONFLICT');
 return {baseId:base.id,markId:mark.id,from:base.finishedAt,to:mark.at,segments:list.length,verified:true,actualDrill:false,checkedAt:new Date().toISOString()};
}
async function allMeta(c,cat,kind,validator){
 const a=await listIds(c.primary,cat,kind),b=await listIds(c.mirror,cat,kind);
 if(JSON.stringify(a)!==JSON.stringify(b))fail('PITR_RETENTION_UNPAIRED');
 return Promise.all(a.map(async id=>{const v=validator(await readPair(c.roots,cat,id,c.key,c.cluster),c.cluster);if(v.id!==id)fail('PITR_META_ID_MISMATCH');return v;}));
}
const sortTime=k=>(a,b)=>b[k].localeCompare(a[k])||b.id.localeCompare(a.id);
const within=(e,b,m)=>e.baseId===b.id&&e.markId===m.id&&e.generation===b.generation&&e.database===b.database&&e.from===b.finishedAt&&e.to===m.at;
const idFile=(category,id)=>({category,name:id+'.meta'});
const maxFiles=200000;
export async function retentionPlan(c,{now=Date.now(),active}={}){
 if(!c.retentionDays||!c.offsite)fail('PITR_RETENTION_NOT_CONFIGURED');
 const entries=await fs.readdir(c.primary);
 if(entries.some(n=>/^retention-[a-f0-9]{64}\.json$/.test(n)&&!entries.includes(n+'.complete')))fail('PITR_RETENTION_INTENT_REVIEW');
 const [bases,marks,proofs]=await Promise.all([allMeta(c,'bases','b',baseMeta),allMeta(c,'marks','m',markMeta),allMeta(c,'evidence','e',evidenceMeta)]);
 const byBase=new Map(bases.map(b=>[b.id,b])),byMark=new Map(marks.map(m=>[m.id,m])),group=new Map(bases.map(b=>[b.id,[]]));
 for(const m of marks){const b=byBase.get(m.baseId);if(!b)fail('PITR_RETENTION_ORPHAN_MARK');chainFor(b,m,c.cluster);group.get(b.id).push(m);}
 for(const p of proofs){const b=byBase.get(p.baseId),m=byMark.get(p.markId);if(!b||!m||!within(p,b,m)||p.segments!==chainFor(b,m,c.cluster).length)fail('PITR_RETENTION_ORPHAN_EVIDENCE');}
 bases.sort(sortTime('finishedAt'));for(const v of group.values())v.sort(sortTime('at'));
 const cutoff=now-c.retentionDays*86400000;
 if(bases.some(b=>Date.parse(b.finishedAt)>now)||marks.some(m=>Date.parse(m.at)>now)||proofs.some(p=>Date.parse(p.checkedAt)>now))fail('PITR_RETENTION_CLOCK');
 // Never expire the two newest bases, an incomplete base or a group with a recent marker.
 const remove=bases.filter((b,i)=>i>=2&&group.get(b.id).length&&Date.parse(b.finishedAt)<cutoff&&Date.parse(group.get(b.id)[0].at)<cutoff);
 const removeIds=new Set(remove.map(b=>b.id)),keep=bases.filter(b=>!removeIds.has(b.id));
 const completed=keep.filter(b=>group.get(b.id).length);
 const latest=completed[0],previous=completed[1];
 const validDrill=latest&&proofs.find(p=>p.actualDrill&&keep.some(b=>b.id===p.baseId)&&Date.parse(p.checkedAt)>now-7*86400000&&(!active||p.generation===active.generation&&p.database===active.database));
 const ready=Boolean(latest&&previous&&validDrill&&(!active||latest.generation===active.generation&&latest.database===active.database));
 if(!remove.length)return {state:'nothing-eligible',retained:keep.length,expired:0,files:[],ready,planId:null};
 // Do not automatically prune across a timeline switch or inconsistent segment size.
 if(new Set(bases.map(b=>b.timeline)).size!==1||bases.some(b=>b.segmentSize!==c.segmentSize))fail('PITR_RETENTION_TIMELINE_REVIEW');
 // Earliest retained start, including incomplete bases. WAL files >= this boundary never removed.
 const first=keep.map(b=>segments(b.timeline,b.segmentSize,b.startLsn,b.endLsn)[0]).sort()[0];
 const [walA,walB]=await Promise.all(c.roots.map(async r=>(await fs.readdir(join(r,'wal'),{withFileTypes:true})).filter(e=>e.isFile()&&e.name.endsWith('.pwal')&&segmentName.test(e.name.slice(0,-5))&&e.name.slice(0,8)===first.slice(0,8)&&e.name.slice(0,-5)<first).map(e=>e.name).sort()));
 if(JSON.stringify(walA)!==JSON.stringify(walB))fail('PITR_RETENTION_UNPAIRED_WAL');
 // All full WAL before the earliest retained base is unnecessary locally.
 // Extra gaps/older unreferenced segments are still authenticated and cold-copied before removal.
 const expiredWal=walA;
 const obsoleteProofs=proofs.filter(p=>removeIds.has(p.baseId)),obsoleteMarks=marks.filter(m=>removeIds.has(m.baseId));
 const files=[...obsoleteProofs.map(e=>idFile('evidence',e.id)),...obsoleteMarks.map(m=>idFile('marks',m.id)),...remove.map(b=>idFile('bases',b.id)),...remove.map(b=>({category:'bases',name:b.id+'.pbase'})),...expiredWal.map(name=>({category:'wal',name}))];
 if(files.length>maxFiles)fail('PITR_RETENTION_LIMIT');
 files.sort((a,b)=>['evidence','marks','bases','wal'].indexOf(a.category)-['evidence','marks','bases','wal'].indexOf(b.category)||Number(a.name.endsWith('.pbase'))-Number(b.name.endsWith('.pbase'))||a.name.localeCompare(b.name));
 const planId=createHash('sha256').update(JSON.stringify({cluster:c.cluster,days:c.retentionDays,keep:keep.map(b=>b.id),proof:validDrill?.id??null,files})).digest('hex');
 return {state:ready?'ready':'drill-required',ready,retained:keep.length,expired:remove.length,files,planId,remove,keep,groups:group,obsoleteProofs,obsoleteMarks,latest,previous};
}
export function publicPlan(p){return {state:p.state,ready:p.ready,retainedBases:p.retained,expiredBases:p.expired,filesPerLocalStore:p.files.length,planId:p.planId,notice:'Only expired authenticated chains copied to separate cold storage. Current source untouched. Cold storage is not pruned.'};}
export async function applyRetention(c,p,{progress=()=>{}}={}){
 if(!p.ready||p.state!=='ready'||!p.planId)fail('PITR_RETENTION_DRILL_REQUIRED');
 const root=await coldRoot(c);
 // Prove both newest retained complete chains before any expiry. Never rely just on historical evidence.
 for(const b of [p.latest,p.previous])await scan(c,b,p.groups.get(b.id)[0],c.roots,{progress});
 for(const b of p.remove){
  // The latest marker covers earlier marks; retain each marker's metadata.
  await exportChain(c,b,p.groups.get(b.id)[0],{root,progress});
  for(const m of p.groups.get(b.id))await copyAuthenticated(c,c.primary,root,'marks',m.id+'.meta',metaLimit);
 }
 for(const f of p.files.filter(f=>f.category==='wal'))await copyAuthenticated(c,c.primary,root,'wal',f.name,c.segmentSize);
 for(const e of p.obsoleteProofs)await copyAuthenticated(c,c.primary,root,'evidence',e.id+'.meta',metaLimit);
 // Pre-validate EVERY target and its cold copy; partial/failed transfer never starts deletion.
 for(const f of p.files){
  const b=p.remove.find(b=>f.name===b.id+'.pbase');
  const limit=b?.pack.bytes??(f.category==='wal'?c.segmentSize:metaLimit),ad=aad(c.cluster,f.category,f.name);
  const copies=await Promise.all([...c.roots,root].map(r=>unseal(join(r,f.category,f.name),c.key,ad,{limit})));
  if(!copies.every(x=>equalDigest(x,copies[0])))fail('PITR_RETENTION_COPY_MISMATCH');
 }
 // Durable intent. If interrupted, no retry with an ambiguous partial inventory. IT reviews intent.
 const audit=join(c.primary,'retention-'+p.planId+'.json');
 const record={version:1,at:new Date().toISOString(),planId:p.planId,state:'intent',files:p.files};
 await fs.writeFile(audit,JSON.stringify(record,null,2),{flag:'wx',mode:0o600});await syncFile(audit);await syncDir(c.primary);
 for(const f of p.files){
  for(const r of c.roots){const file=join(r,f.category,f.name);await regular(file);await fs.unlink(file);await syncDir(join(r,f.category));}
 }
 const done=audit+'.complete';await fs.writeFile(done,JSON.stringify({planId:p.planId,at:new Date().toISOString(),removedPerStore:p.files.length}),{flag:'wx',mode:0o600});await syncFile(done);await syncDir(c.primary);
 return {...publicPlan(p),state:'completed',removedPerStore:p.files.length,coldCopiesPreserved:true};
}
