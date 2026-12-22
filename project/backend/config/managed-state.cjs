// Private supervisor journal. The public view never exposes operation IDs, DB names,
// actor IDs, ticket IDs, paths or credentials. A matching request UUID is read-only.
const fs=require('node:fs'),path=require('node:path');
const control=require('./active-state.cjs');
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const busyPhases=new Set(['queued','draining','switching','starting']);
const phases=new Set([...busyPhases,'complete','failed','needs_operator']);
const isId=id=>typeof id==='string'&&idPattern.test(id);
const file=c=>path.join(control.root(c),'managed.json');
function enabled(c){return control.enabled(c)&&c.ERP_MANAGED_ACTIVE_RESTORE==='true'&&c.ERP_RECOVERY_WORKSPACE!=='true';}
function validateConfig(c){
 if(!enabled(c))throw Error('MANAGED_DISABLED');
 control.baseline(c);
 // No remote browser/worker/proxy control is advertised by this local installation.
 const origins=(c.CLIENT_URL||'http://localhost:5173').split(',').map(s=>s.trim());
 if(!origins.length||origins.some(s=>{try{const u=new URL(s);return !['http:','https:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.origin!==s;}catch{return true;}}))throw Error('MANAGED_LOCAL_ONLY');
 const port=Number(c.PORT||3000);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('MANAGED_PORT_INVALID');
 return {origins,port};
}
function read(c){
 let s;try{s=JSON.parse(fs.readFileSync(file(c),'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw Error('MANAGED_STATE_INVALID');}
 if(s.version!==1||!isId(s.id)||!['activate','rollback'].includes(s.action)||!Number.isSafeInteger(s.generation)||s.generation<0||!phases.has(s.phase)||typeof s.apiReady!=='boolean'||!Number.isFinite(Date.parse(s.updatedAt)))throw Error('MANAGED_STATE_INVALID');
 return s;
}
function write(c,s){control.atomic(file(c),{...s,version:1,updatedAt:new Date().toISOString()});return read(c);}
function publicStatus(c,id,{online=false,supervised=false}={}){
 if(!supervised||!enabled(c))return {managed:false,busy:false,apiReady:online,phase:'idle'};
 try{
  const s=read(c);if(!s)return {managed:true,busy:false,apiReady:online,phase:'idle',matched:false};
  // online is true only for a listening, readiness-checked API; the maintenance server never reports true.
  return {managed:true,busy:busyPhases.has(s.phase),apiReady:online&&!busyPhases.has(s.phase)&&s.phase!=='needs_operator',phase:s.phase,matched:isId(id)&&id===s.id};
 }catch{return {managed:true,busy:false,apiReady:false,phase:'needs_operator',matched:false};}
}
function busyArtifacts(c){
 const root=control.root(c),backup=path.dirname(root);
 return [path.join(root,'operation.lock'),path.join(backup,'.lock'),...['.active','.upload-lock','.workspace'].map(n=>path.join(backup,'.recovery-jobs',n))].some(p=>{
  try{fs.lstatSync(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}
 });
}
module.exports={busyArtifacts,isId,busyPhases,enabled,validateConfig,read,write,publicStatus};
