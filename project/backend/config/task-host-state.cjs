// Private control of the scheduled ERP instance; no HTTP stop endpoint.
// Keep the lock and request together so retired requests cannot stop a new run.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const control=require('./active-state.cjs');
const dir=c=>path.join(control.root(c),'task-host.lock');
const file=c=>path.join(dir(c),'owner.json');
const stopFile=c=>path.join(dir(c),'stop.json');
const valid=o=>o&&o.host===os.hostname()&&Number.isSafeInteger(o.pid)&&o.pid>0&&
 /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(o.token||'');
function owner(c){
 let s;
 try{s=JSON.parse(fs.readFileSync(file(c),'utf8'));}
 catch(e){if(e.code==='ENOENT'&&!fs.existsSync(dir(c)))return null;throw Error('SERVICE_TASK_LOCK_INVALID');}
 if(!valid(s))throw Error('SERVICE_TASK_LOCK_INVALID');
 return s;
}
function acquire(c){
 const release=control.lock(c,'task-host');
 try{
  const o=owner(c);
  if(o.pid!==process.pid)throw Error('SERVICE_TASK_LOCK_INVALID');
  return {release,token:o.token};
 }catch(e){release();throw e;}
}
function status(c){
 const o=owner(c);
 return {lockPresent:!!o,pid:o?.pid??null,dead:o?control.isDead(o):false};
}
function requestStop(c){
 const o=owner(c);
 if(!o)return false;
 if(control.isDead(o))throw Error('SERVICE_TASK_OWNER_DEAD');
 control.atomic(stopFile(c),{token:o.token,requestedAt:new Date().toISOString()});
 return true;
}
function stopRequested(c,token){
 const o=owner(c);
 if(!o||o.pid!==process.pid||o.token!==token)throw Error('SERVICE_TASK_LOCK_INVALID');
 let s;try{s=JSON.parse(fs.readFileSync(stopFile(c),'utf8'));}
 catch(e){if(e.code==='ENOENT')return false;throw Error('SERVICE_TASK_STOP_INVALID');}
 return s?.token===token;
}
module.exports={acquire,owner,status,requestStop,stopRequested};
