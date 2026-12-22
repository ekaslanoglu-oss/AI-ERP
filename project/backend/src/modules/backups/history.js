import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {QueryTypes} from 'sequelize';
import control from '../../../config/active-state.cjs';
// Read a bounded suffix instead of repeatedly loading an unbounded journal.
export async function tailJson(path,limit=200,maxBytes=2*1024*1024){
 let fd;
 try{fd=await fs.open(path,'r');}catch(e){if(e.code==='ENOENT')return [];throw e;}
 try{
  const st=await fd.stat();
  if(!st.isFile()||!Number.isSafeInteger(st.size)||st.nlink!==1)throw Error('JOURNAL_INVALID');
  const start=Math.max(0,st.size-maxBytes),b=Buffer.alloc(st.size-start);
  let n=0;while(n<b.length){const read=(await fd.read(b,n,b.length-n,start+n)).bytesRead;if(!read)break;n+=read;}
  let raw=b.subarray(0,n).toString('utf8');
  if(start)raw=raw.includes('\n')?raw.slice(raw.indexOf('\n')+1):'';
  if(raw&&!raw.endsWith('\n'))raw=raw.slice(0,raw.lastIndexOf('\n')+1);
  return raw.split('\n').filter(Boolean).slice(-limit).map(line=>JSON.parse(line)).reverse();
 }finally{await fd.close();}
}
const validDate=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const safe=x=>typeof x==='string'?x.slice(0,180):typeof x==='number'?String(x):null;
const safeCode=x=>typeof x==='string'&&/^[A-Z][A-Z0-9_]{1,80}$/.test(x)?x:null;
export function journalError(e){
 const value=safeCode(e?.code)||safeCode(e?.message);
 return value||'BACKUP_FAILED';
}
export async function combinedHistory({vault,db,config,actor,includeRecovery}){
 const sources={vault:'unavailable',recovery:includeRecovery?'unavailable':'restricted',activation:includeRecovery?'unavailable':'restricted'};
 const events=[];
 try{
  for(const e of await vault.history(200))if(validDate(e.at))events.push({at:e.at,source:'vault',event:safe(e.event),actor:safe(e.actor),reference:safe(e.name),error:safeCode(e.error),operationId:safe(e.operationId)});
  sources.vault='available';
 }catch{}
 if(includeRecovery){
  try{
   if(!db)throw Error();
   const rows=await db.query("SELECT occurred_at,action,actor_id::text AS actor_id,entity_id,after->>'error' AS error,after->>'name' AS name FROM core.audit_logs WHERE entity_type='core.backup_recovery' AND actor_id=:actor ORDER BY id DESC LIMIT 200",{type:QueryTypes.SELECT,replacements:{actor}});
   for(const e of rows){const at=new Date(e.occurred_at).toISOString();events.push({at,source:'recovery',event:safe(e.action),actor:safe(e.actor_id),reference:safe(e.name),error:safeCode(e.error),operationId:safe(e.entity_id)});}
   sources.recovery='available';
  }catch{}
  try{
   if(!control.enabled(config))sources.activation='off';
   else{
    control.read(config); // validates configured private activation state
    for(const e of await tailJson(join(control.root(config),'audit.jsonl'),200))if(validDate(e.at))events.push({at:e.at,source:'activation',event:safe(e.event),actor:safe(e.actor),reference:safe(e.archive||e.safety||e.database),operationId:safe(e.job||e.ticket||e.generation),error:safeCode(e.error)});
    sources.activation='available';
   }
  }catch{}
 }
 return {items:events.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,400),sources,limit:400,observational:true};
}
