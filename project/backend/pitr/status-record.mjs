import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {regular,iso,syncFile,syncDir} from './storage.mjs';
const actions=['base','mark','tick','verify','drill','offsite','protect','retention-apply'];
export async function recordRun(c,action,ok,error=null){
 if(!actions.includes(action))return;
 const path=join(c.primary,action==='tick'?'last-tick.json':action==='protect'?'last-protection.json':'last-operator.json'),temp=path+'.'+randomUUID()+'.partial';
 try{
  await fs.writeFile(temp,JSON.stringify({version:1,action,at:new Date().toISOString(),ok:Boolean(ok),error:ok?null:/^PITR_[A-Z0-9_]+$|^PG_TOOL_[A-Z0-9_]+$/.test(error||'')?error:'PITR_OPERATION_FAILED'}),{flag:'wx',mode:0o600});
  await syncFile(temp);await fs.rename(temp,path);await syncDir(c.primary);
 }finally{await fs.rm(temp,{force:true});}
}
export async function readRun(c,kind){
 const p=join(c.primary,kind==='tick'?'last-tick.json':kind==='protect'?'last-protection.json':'last-operator.json');
 try{
  if((await regular(p)).size>4096)return null;
  const r=JSON.parse(await fs.readFile(p,'utf8'));
  if(r.version!==1||!actions.includes(r.action)||!iso(r.at)||typeof r.ok!=='boolean'||!r.ok&&!/^PITR_[A-Z0-9_]+$|^PG_TOOL_[A-Z0-9_]+$/.test(r.error||''))return null;
  return {at:r.at,action:r.action,ok:r.ok,error:r.ok?null:r.error};
 }catch{return null;}
}
