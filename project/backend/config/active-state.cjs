// Local, opt-in deployment control. No credentials are written to disk here.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os'), crypto=require('node:crypto');
const fail=code=>{throw Error(code);};
const dbName=/^[a-zA-Z0-9_]{1,63}$/;
const generated=/^erp_live_[a-f0-9]{20}$/;
const jobId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const exists=p=>{try{fs.lstatSync(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
function root(c){if(!c.BACKUP_DIR||!path.isAbsolute(c.BACKUP_DIR))fail('ACTIVATION_CONFIG');return path.join(fs.realpathSync(c.BACKUP_DIR),'.activation');}
function enabled(c){return c.ERP_ACTIVE_RESTORE==='true';}
function baseline(c){
 if(!enabled(c)||!['development',undefined,''].includes(c.NODE_ENV)||c.DB_SSL==='true'||c.ERP_RECOVERY_WORKSPACE==='true')fail('ACTIVATION_LOCAL_ONLY');
 const u=new URL(c.DATABASE_URL);const name=decodeURIComponent(u.pathname.slice(1));
 if(!['postgres:','postgresql:'].includes(u.protocol)||!['127.0.0.1','localhost'].includes(u.hostname)||!u.username||!dbName.test(name)||['postgres','template0','template1'].includes(name)||generated.test(name)||[...u.searchParams.keys()].some(k=>!['sslmode','channel_binding'].includes(k))||!['disable',null].includes(u.searchParams.get('sslmode')))fail('ACTIVATION_LOCAL_ONLY');
 if(c.MIGRATION_DATABASE_URL&&c.MIGRATION_DATABASE_URL!==c.DATABASE_URL)fail('ACTIVATION_SEPARATE_DDL_UNSUPPORTED');
 if(!/^\d{10,20}$/.test(c.RECOVERY_SOURCE_CLUSTER_ID||'')||c.RECOVERY_SOURCE_CLUSTER_ID===c.RECOVERY_CLUSTER_ID)fail('ACTIVATION_CONFIG');
 const target=new URL(c.ACTIVATION_TARGET_URL||'');
 if(!['postgres:','postgresql:'].includes(target.protocol)||!['127.0.0.1','localhost'].includes(target.hostname)||!target.username||target.pathname!=='/postgres'||[...target.searchParams.keys()].some(k=>!['sslmode','channel_binding'].includes(k))||!['disable',null].includes(target.searchParams.get('sslmode')))fail('ACTIVATION_TARGET_CONFIG');
 const docs=c.BACKUP_DOCUMENT_DIR?fs.realpathSync(c.BACKUP_DOCUMENT_DIR):null;
 if(!c.ACTIVATION_DOCUMENT_ROOT||!path.isAbsolute(c.ACTIVATION_DOCUMENT_ROOT))fail('ACTIVATION_CONFIG');
 const docRoot=fs.realpathSync(c.ACTIVATION_DOCUMENT_ROOT);
 if(!fs.statSync(docRoot).isDirectory()||docs&&!fs.statSync(docs).isDirectory())fail('ACTIVATION_CONFIG');
 const inside=(a,b)=>{const r=path.relative(a,b);return !r||(!path.isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+path.sep));};
 for(const p of [c.BACKUP_DIR,c.BACKUP_KEY_FILE,c.BACKUP_MIRROR_DIR,c.BACKUP_OFFSITE_DIR,c.RESTORE_DOCUMENT_DIR,docs,path.resolve(__dirname,'../..')].filter(Boolean)){let other;try{other=fs.realpathSync(p);}catch(e){if(e.code!=='ENOENT')throw e;other=path.resolve(p);}if(inside(other,docRoot)||inside(docRoot,other))fail('ACTIVATION_DOCUMENT_ROOT_UNSAFE');}
 u.password='';target.password='';const binding=crypto.createHash('sha256').update(JSON.stringify([u.href,target.href,docs,docRoot,c.RECOVERY_SOURCE_CLUSTER_ID])).digest('hex');
 return {name,docs,docRoot,binding};
}
function checkedRoot(c){const r=root(c);if(!fs.lstatSync(r).isDirectory())fail('ACTIVATION_CONFIG');return r;}
function atomic(file,value){const temp=file+'.'+crypto.randomUUID()+'.partial';let fd;try{fd=fs.openSync(temp,'wx',0o600);fs.writeFileSync(fd,JSON.stringify(value,null,2));fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.renameSync(temp,file);if(process.platform!=='win32'){const d=fs.openSync(path.dirname(file),'r');try{fs.fsyncSync(d);}finally{fs.closeSync(d);}}}finally{if(fd!==undefined)fs.closeSync(fd);if(exists(temp))fs.unlinkSync(temp);}}
function read(c){const b=baseline(c),s=JSON.parse(fs.readFileSync(path.join(checkedRoot(c),'state.json'),'utf8'));if(s.version!==1||s.binding!==b.binding||!['ready','maintenance'].includes(s.phase)||!Number.isSafeInteger(s.generation)||s.generation<0||!validPointer(s.active,b)||s.previous&&!validPointer(s.previous,b)||s.phase==='maintenance'&&(!s.pending||!validPointer(s.pending.pointer,b)||s.pending.pointer.db===s.active.db)||typeof s.quarantine!=='boolean')fail('ACTIVATION_STATE_INVALID');return s;}
function validPointer(p,b){return p&&typeof p==='object'&&((p.db===b.name&&p.docs===b.docs)||(generated.test(p.db)&&p.docs===(b.docs?path.join(b.docRoot,p.db):null)));}
function write(c,s){atomic(path.join(checkedRoot(c),'state.json'),s);}
function init(c){const b=baseline(c),r=root(c);fs.mkdirSync(r,{mode:0o700});write(c,{version:1,binding:b.binding,phase:'ready',generation:0,active:{db:b.name,docs:b.docs},previous:null,quarantine:false,updatedAt:new Date().toISOString()});}
function checkDisabled(c){if(c.BACKUP_DIR&&path.isAbsolute(c.BACKUP_DIR)&&exists(path.join(c.BACKUP_DIR,'.activation')))fail('ACTIVATION_FLAG_REQUIRED');}
function resolve(c,{allowMaintenance=false}={}){if(!enabled(c)){checkDisabled(c);return {...c};}const s=read(c);if(s.phase!=='ready'&&!allowMaintenance)fail('ERP_MAINTENANCE');return {...configFor(c,s.active,s.quarantine),ERP_ACTIVATION_GENERATION:String(s.generation)};}
function configFor(c,p,quarantine){const b=baseline(c);if(!validPointer(p,b))fail('ACTIVATION_STATE_INVALID');const u=new URL(c.DATABASE_URL);u.pathname='/'+p.db;const out={...c,DATABASE_URL:u.href,MIGRATION_DATABASE_URL:'',BACKUP_DOCUMENT_DIR:p.docs||''};if(quarantine){out.MAIL_ENABLED='false';out.OUTBOX_RUNNER='off';out.BACKUP_ALERT_EMAIL='';}return out;}
function supervisorOwner(c){const d=path.join(checkedRoot(c),'supervisor.lock');if(!exists(d))return null;try{const o=JSON.parse(fs.readFileSync(path.join(d,'owner.json'),'utf8'));if(typeof o.token!=='string'||!jobId.test(o.token))fail('ACTIVATION_BUSY');return o;}catch{fail('ACTIVATION_BUSY');}}
function lock(c,name){const r=checkedRoot(c),d=path.join(r,name+'.lock');
 if(name==='runtime'||name==='operation'){
  const owner=supervisorOwner(c);
  if(owner&&c.ERP_SUPERVISOR_TOKEN!==owner.token){
   if(name==='runtime')fail('ACTIVATION_BUSY');
   // The scheduled backup can run during ordinary service, but not once a managed transition is committed.
   let m;try{m=JSON.parse(fs.readFileSync(path.join(r,'managed.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')fail('ACTIVATION_BUSY');}
   if(m&&!['complete','failed'].includes(m.phase))fail('ACTIVATION_BUSY');
  }
 }try{fs.mkdirSync(d,{mode:0o700});}catch(e){if(e.code==='EEXIST')fail('ACTIVATION_BUSY');throw e;}const owner={pid:process.pid,host:os.hostname(),token:crypto.randomUUID()};try{atomic(path.join(d,'owner.json'),owner);}catch(e){fs.rmSync(d,{recursive:true,force:true});throw e;}let released=false;return ()=>{if(released)return;const actual=JSON.parse(fs.readFileSync(path.join(d,'owner.json'),'utf8'));if(actual.token!==owner.token)fail('ACTIVATION_LOCK_CHANGED');fs.rmSync(d,{recursive:true});released=true;};}
function isDead(owner){if(!owner||owner.host!==os.hostname()||!Number.isInteger(owner.pid)||owner.pid<=0)return false;try{process.kill(owner.pid,0);return false;}catch(e){return e.code==='ESRCH';}}
// Only an explicit operator action can reap a crash lease. A PID reused by another process blocks reaping.
function reap(c,name){if(!['runtime','operation','supervisor','task-host'].includes(name))fail('ACTIVATION_CONFIG');const unlock=lock(c,'reap-'+name);try{const d=path.join(checkedRoot(c),name+'.lock');if(!exists(d))return false;const o=JSON.parse(fs.readFileSync(path.join(d,'owner.json'),'utf8'));if(!isDead(o))fail('ACTIVATION_BUSY');const retired=d+'.retired.'+crypto.randomUUID();fs.renameSync(d,retired);return true;}finally{unlock();}}
function audit(c,event,data={}){const fd=fs.openSync(path.join(checkedRoot(c),'audit.jsonl'),'a',0o600);try{fs.writeFileSync(fd,JSON.stringify({at:new Date().toISOString(),event,...data})+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function publicState(c){if(!enabled(c))return {enabled:false};const s=read(c);return {enabled:true,phase:s.phase,generation:s.generation,activeDatabase:s.active.db,previousDatabase:s.previous?.db??null,quarantine:s.quarantine,updatedAt:s.updatedAt,last:s.last??null};}
function issue(c,job,actor){const s=read(c);if(s.phase!=='ready'||job.status!=='restored'||!/^erp_check_[a-f0-9]{20}$/.test(job.result?.target||'')||job.result.unknownMigrations!==0||!jobId.test(job.id)||String(job.actor)!==String(actor))fail('ACTIVATION_INVALID_JOB');const ticket={id:crypto.randomUUID(),jobId:job.id,actor:String(actor),target:job.result.target,name:job.name,generation:s.generation,expiresAt:new Date(Date.now()+30*60*1000).toISOString()};const dir=path.join(checkedRoot(c),'tickets');fs.mkdirSync(dir,{recursive:true,mode:0o700});audit(c,'approved',{ticket:ticket.id,job:job.id,actor:String(actor),generation:s.generation});atomic(path.join(dir,ticket.id+'.json'),ticket);return ticket;}
function ticket(c,id,s){if(!jobId.test(id))fail('ACTIVATION_INVALID_TICKET');const t=JSON.parse(fs.readFileSync(path.join(checkedRoot(c),'tickets',id+'.json'),'utf8'));if(t.id!==id||!jobId.test(t.jobId)||t.generation!==s.generation||!Number.isFinite(Date.parse(t.expiresAt))||Date.parse(t.expiresAt)<=Date.now())fail('ACTIVATION_INVALID_TICKET');return t;}
module.exports={enabled,baseline,root,init,read,write,resolve,configFor,lock,reap,isDead,audit,publicState,issue,ticket,checkDisabled,atomic,supervisorOwner};
