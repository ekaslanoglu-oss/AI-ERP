// Offline local cutover: never restore over an existing database. Only the pointer is published.
import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {hostname} from 'node:os';
import {PassThrough} from 'node:stream';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import control from '../../../config/active-state.cjs';
import {vault,pgOptions,tool} from './service.js';
import {queryRecovery,recoveryTarget,checkRecoveredDatabase} from './recovery-isolation.js';
import {createWorkspace} from './recovery-workspace.js';
import {digest} from './protection.js';
const fail=code=>{throw Error(code);};
const ident=s=>'"'+String(s).replaceAll('"','""')+'"';
const literal=s=>"'"+String(s).replaceAll("'","''")+"'";
const nameOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_]{1,63}$/.test(s)&&!['postgres','template0','template1'].includes(s);
const now=()=>new Date().toISOString();
const missing=e=>e.code==='ENOENT';
async function absent(path){try{await fs.lstat(path);return false;}catch(e){if(missing(e))return true;throw e;}}
export async function manifest(dir){
 if(!dir)return [];
 if(!(await fs.lstat(dir)).isDirectory())fail('ACTIVATION_DOCUMENT_INVALID');
 const list=[];
 async function walk(p,prefix=''){
  for(const e of (await fs.readdir(p,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const file=join(p,e.name),rel=prefix+e.name,st=await fs.lstat(file);
   if(st.isDirectory()&&!st.isSymbolicLink())await walk(file,rel+'/');
   else if(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1)list.push({name:rel,bytes:st.size,sha256:await digest(file)});
   else fail('ACTIVATION_DOCUMENT_INVALID');
   if(list.length>100000)fail('ACTIVATION_DOCUMENT_LIMIT');
  }
 }
 await walk(dir);return list;
}
function same(a,b,code){if(JSON.stringify(a)!==JSON.stringify(b))fail(code);}
export async function tableCounts(env,query=queryRecovery){
 const tables=JSON.parse(await query(env,`SELECT COALESCE(json_agg(json_build_array(schemaname,tablename) ORDER BY schemaname,tablename),'[]'::json)::text FROM pg_catalog.pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_%'`));
 if(!Array.isArray(tables)||!tables.length||tables.length>2000||tables.some(x=>!Array.isArray(x)||x.length!==2||x.some(v=>typeof v!=='string'||!v.length||v.length>63)))fail('ACTIVATION_TABLE_INVALID');
 const sql=tables.map(([s,t])=>`SELECT ${literal(s+'.'+t)} AS name,count(*)::text AS n FROM ${ident(s)}.${ident(t)}`).join(' UNION ALL ');
 const rows=JSON.parse(await query(env,`SELECT json_agg(r ORDER BY name)::text FROM (${sql}) r`));
 if(!Array.isArray(rows)||rows.length!==tables.length||rows.some(r=>!/^\d+$/.test(r.n)))fail('ACTIVATION_TABLE_INVALID');return rows;
}
async function probeApplication(config){
 const executable=fileURLToPath(new URL('../../../scripts/activation-probe.js',import.meta.url));
 // Child reads only the passed configuration, never the baseline .env, and starts no workers or listener.
 await promisify(execFile)(process.execPath,[executable],{cwd:fileURLToPath(new URL('../../../',import.meta.url)),env:{...config,ERP_RECOVERY_WORKSPACE:'true',MAIL_ENABLED:'false',OUTBOX_RUNNER:'off',AUTH_SECRET:randomBytes(32).toString('hex')},timeout:45000,windowsHide:true,maxBuffer:128*1024});
}
export function createActivation(c,{query=queryRecovery,run=tool,open=vault,workspaceFactory=createWorkspace,probe=probeApplication}={}){
 const base=control.baseline(c),jobsRoot=join(c.BACKUP_DIR,'.recovery-jobs');
 const maintenance={...pgOptions(c.DATABASE_URL,true),PGDATABASE:'postgres'};
 const targetEnv=pgOptions(c.ACTIVATION_TARGET_URL,true);
 const dbEnv=p=>({...maintenance,PGDATABASE:p.db});
 const cfg=(p,q=true)=>control.configFor(c,p,q);
 async function checkCluster(){
  const sql='SELECT system_identifier::text FROM pg_catalog.pg_control_system()';
  if(await query(maintenance,sql)!==c.RECOVERY_SOURCE_CLUSTER_ID||await query(targetEnv,sql)!==c.RECOVERY_SOURCE_CLUSTER_ID)fail('ACTIVATION_CLUSTER_MISMATCH');
  if(await query(targetEnv,`SELECT CASE WHEN rolcreatedb AND NOT (rolsuper OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members WHERE member=pg_roles.oid) THEN 'ok' ELSE 'unsafe' END FROM pg_roles WHERE rolname=current_user`)!=='ok')fail('ACTIVATION_TARGET_ROLE_UNSAFE');
  if(targetEnv.PGUSER!==maintenance.PGUSER&&await query(maintenance,`SELECT CASE WHEN rolsuper THEN 'ok' ELSE 'unsafe' END FROM pg_roles WHERE rolname=current_user`)!=='ok')fail('ACTIVATION_SOURCE_ROLE_UNSUPPORTED');
 }
 async function checkOwner(p,allowed=true){if(!nameOK(p.db))fail('ACTIVATION_DB_INVALID');const value=await query(maintenance,`SELECT CASE WHEN datdba=(SELECT oid FROM pg_roles WHERE rolname=${literal(p.db===base.name?maintenance.PGUSER:targetEnv.PGUSER)}) AND NOT datistemplate ${allowed===null?'':`AND datallowconn=${allowed?'true':'false'}`} THEN 'ok' ELSE 'unsafe' END FROM pg_database WHERE datname=${literal(p.db)}`);if(value!=='ok')fail('ACTIVATION_DB_OWNER_OR_STATE');}
 async function idle(p){if(await query(maintenance,`SELECT ((SELECT count(*) FROM pg_stat_activity WHERE datname=${literal(p.db)})+(SELECT count(*) FROM pg_prepared_xacts WHERE database=${literal(p.db)}))::text`)!=='0')fail('ACTIVATION_DB_CONNECTIONS');}
 async function fence(p,allow){await checkOwner(p,null);await idle(p);await query(maintenance,`ALTER DATABASE ${ident(p.db)} WITH ALLOW_CONNECTIONS ${allow?'true':'false'}`);await checkOwner(p,allow);if(!allow)await idle(p);}
 async function verifySchema(p){
  const v=await checkRecoveredDatabase(dbEnv(p),p.db,query,{allowLocal:true});if(!v.compatible)fail('ACTIVATION_SCHEMA_MISMATCH');
  const f=JSON.parse(await fs.readFile(new URL('../../config/foundation.json',import.meta.url),'utf8'));
  if(f.tables.some(x=>!/^\w+\.\w+$/.test(x)))fail('ACTIVATION_SCHEMA_MISMATCH');
  if(await query(dbEnv(p),`SELECT count(*)::text FROM unnest(ARRAY[${f.tables.map(literal).join(',')}]::text[]) AS name WHERE to_regclass(name) IS NULL`)!=='0')fail('ACTIVATION_SCHEMA_MISMATCH');
  if(await query(dbEnv(p),`SELECT CASE WHEN EXISTS (SELECT 1 FROM system.users u JOIN system.user_roles ur ON ur.user_id=u.id JOIN system.roles r ON r.id=ur.role_id WHERE u.active AND r.active AND r.code='system_admin') THEN 'ok' ELSE 'no' END`)!=='ok')fail('ACTIVATION_NO_ADMIN');
  return v;
 }
 async function revoke(p){await query(dbEnv(p),'UPDATE system.sessions SET revoked_at=now() WHERE revoked_at IS NULL');}
 async function safety(p){
  await checkOwner(p);await idle(p);await verifySchema(p);if(!c.BACKUP_MIRROR_DIR)fail('ACTIVATION_MIRROR_REQUIRED');
  const active=cfg(p),v=await open(active,run,query);const before=await tableCounts(dbEnv(p),query),files=await manifest(p.docs);
  const name=await v.create('activation','release',randomUUID());const verified=await v.verify('activation',name);
  if(verified.documents!==files.length)fail('ACTIVATION_SAFETY_DOC_MISMATCH');
  const restored=await v.restoreIsolated('activation',name);if(!restored.compatible||restored.documents!==files.length)fail('ACTIVATION_SAFETY_RESTORE_FAILED');
  const recovery=await recoveryTarget(active,pgOptions,query);same(before,await tableCounts({...recovery,PGDATABASE:restored.target},query),'ACTIVATION_SAFETY_COUNT_MISMATCH');
  same(files,await manifest(restored.documents?join(c.RESTORE_DOCUMENT_DIR,restored.target,'documents'):null),'ACTIVATION_SAFETY_DOC_MISMATCH');
  same(before,await tableCounts(dbEnv(p),query),'ACTIVATION_SOURCE_CHANGED');same(files,await manifest(p.docs),'ACTIVATION_SOURCE_CHANGED');await idle(p);
  control.audit(c,'safety-restored',{database:p.db,archive:name,drill:restored.target,tables:before.length,documents:files.length});return {name,drill:restored.target};
 }
 async function exclusive(fn){
  const unlockRuntime=control.lock(c,'runtime');let unlockOperation;const leases=[];
  try{
   unlockOperation=control.lock(c,'operation');await checkCluster();await fs.mkdir(jobsRoot,{recursive:true,mode:0o700});
   if(!(await fs.lstat(jobsRoot)).isDirectory())fail('ACTIVATION_RECOVERY_BUSY');
   for(const name of ['.active','.upload-lock']){
    const path=join(jobsRoot,name);try{await fs.mkdir(path,{mode:0o700});}catch(e){
     if(e.code!=='EEXIST')throw e;
     // Only reclaim leases created by a dead local activation process. Other recovery jobs require manual inspection.
     const o=await fs.readFile(join(path,'owner.json'),'utf8').then(JSON.parse).catch(()=>null);
     if(o?.kind!=='activation'||!control.isDead(o))fail('ACTIVATION_RECOVERY_BUSY');
     await fs.rename(path,path+'.retired.'+randomUUID());await fs.mkdir(path,{mode:0o700});
    }
    leases.push(path);control.atomic(join(path,'owner.json'),{kind:'activation',pid:process.pid,host:hostname()});
   }
   if(!await absent(join(jobsRoot,'.workspace'))||!await absent(join(c.BACKUP_DIR,'.lock')))fail('ACTIVATION_RECOVERY_BUSY');
   return await fn();
  }finally{try{for(const p of leases.reverse())await fs.rm(p,{recursive:true});}finally{try{unlockOperation?.();}finally{unlockRuntime();}}}
 }
 function maintenanceState(s,kind,pending,extra){const m={...s,phase:'maintenance',pending:{kind,pointer:pending,...extra},updatedAt:now()};control.write(c,m);control.audit(c,'maintenance-entered',{kind,from:s.active.db,to:pending.db});return m;}
 function publish(s,p,previous,last){const n={...s,phase:'ready',generation:s.generation+1,active:p,previous,quarantine:true,updatedAt:now(),last};delete n.pending;control.audit(c,'publish-intent',{generation:n.generation,database:p.db,previous:previous.db,...last});control.write(c,n);try{control.audit(c,'published',{generation:n.generation,database:p.db});}catch{console.error('ACTIVATION_AUDIT_FINAL_WRITE_FAILED');}return control.publicState(c);}
 async function checkApprover(pointer,actor){
  if(!/^[1-9]\d{0,19}$/.test(actor)||await query(dbEnv(pointer),`SELECT CASE WHEN EXISTS (SELECT 1 FROM system.users u JOIN system.user_roles ur ON ur.user_id=u.id JOIN system.roles r ON r.id=ur.role_id WHERE u.id=${literal(actor)}::bigint AND u.active AND NOT u.must_change_password AND (u.locked_until IS NULL OR u.locked_until<=now()) AND r.active AND r.code='system_admin') AND (SELECT count(DISTINCT p.code) FROM system.user_roles ur JOIN system.roles r ON r.id=ur.role_id AND r.active JOIN system.role_permissions rp ON rp.role_id=r.id JOIN system.permissions p ON p.id=rp.permission_id WHERE ur.user_id=${literal(actor)}::bigint AND p.code IN ('backups.recovery.execute','audit.audit-logs.read'))=2 THEN 'ok' ELSE 'no' END`)!=='ok')fail('ACTIVATION_APPROVER_REVOKED');
 }
 async function activate(ticketId){return exclusive(async()=>{
  const s=control.read(c);if(s.phase!=='ready')fail('ERP_MAINTENANCE');const t=control.ticket(c,ticketId,s);
  await checkOwner(s.active);await idle(s.active);if(!c.BACKUP_MIRROR_DIR)fail('ACTIVATION_MIRROR_REQUIRED');
   await checkApprover(s.active,t.actor);
  const job=JSON.parse(await fs.readFile(join(jobsRoot,t.jobId,'state.json'),'utf8'));
  if(job.id!==t.jobId||String(job.actor)!==t.actor||job.name!==t.name||job.status!=='restored'||job.result?.target!==t.target||job.result.unknownMigrations!==0)fail('ACTIVATION_INVALID_JOB');
  // This is a new clone of the immutable restore, NEVER the mutable preparation previously opened by the user.
  const active=cfg(s.active),workspace=workspaceFactory(active),recovery=await recoveryTarget(active,pgOptions,query);
  const prepared=await workspace.prepare({...job,preparation:undefined});
  const preparedEnv={...recovery,PGDATABASE:prepared.target};const rows=await tableCounts(preparedEnv,query);
  const files=await manifest(prepared.documents?join(c.RESTORE_DOCUMENT_DIR,prepared.target,'documents'):null);
  if(files.length!==job.result.documents||Boolean(files.length)!==Boolean(base.docs))fail('ACTIVATION_DOCUMENT_CONFIG_MISMATCH');
  const p={db:'erp_live_'+randomBytes(10).toString('hex'),docs:null};if(base.docs)p.docs=join(base.docRoot,p.db);
  try{
   await run('createdb',['--no-password','--maintenance-db=postgres','--template=template0',p.db],targetEnv);
   await checkOwner(p);
   // Stream the dump directly; do not leave a second plaintext database dump on disk.
   const pipe=new PassThrough();
   const transfers=[run('pg_dump',['--format=custom','--no-password','--no-owner','--no-privileges','--no-tablespaces'],preparedEnv,{output:[pipe]}),run('pg_restore',['--no-password','--exit-on-error','--single-transaction','--no-owner','--no-privileges','--no-tablespaces','--dbname='+p.db],targetEnv,{input:[pipe]})];
   try{await Promise.all(transfers);}catch(e){pipe.destroy();await Promise.allSettled(transfers);throw e;}

   await verifySchema(p);same(rows,await tableCounts(dbEnv(p),query),'ACTIVATION_TARGET_COUNT_MISMATCH');
   if(p.docs){await fs.mkdir(p.docs,{mode:0o700});const copyContents=async(src,dst)=>{
  for(const name of await fs.readdir(src)){
    const from=join(src,name),to=join(dst,name);
    const st=await fs.lstat(from);
    if(st.isDirectory()&&!st.isSymbolicLink()){
      await fs.mkdir(to,{mode:0o700});
      await copyContents(from,to);
    }else if(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1){
      await fs.copyFile(from,to,fs.constants.COPYFILE_EXCL);
    }else fail('ACTIVATION_DOCUMENT_INVALID');
  }
};
await copyContents(join(c.RESTORE_DOCUMENT_DIR,prepared.target,'documents'),p.docs);same(files,await manifest(p.docs),'ACTIVATION_TARGET_DOC_MISMATCH');}
   await revoke(p);await probe(cfg(p));await idle(p);
   const backup=await safety(s.active);
   // Persist recovery intent BEFORE changing connection flags. No automatic rollback after a crash.
   maintenanceState(s,'activate',p,{backup,job:t.jobId,ticket:t.id});
   await fence(s.active,false);await checkOwner(p);await verifySchema(p);
   return publish(s,p,s.active,{action:'activate',job:t.jobId,archive:job.name,safety:backup.name,drill:backup.drill});
  }catch(e){control.audit(c,'activation-failed',{candidate:p.db,job:t.jobId,phase:control.read(c).phase});throw e;}
 });}
 async function rollback(approval){return exclusive(async()=>{
  const s=control.read(c);if(s.phase!=='ready'||!s.previous||s.previous.db===s.active.db)fail('ACTIVATION_ROLLBACK_UNAVAILABLE');
  if(approval){if(approval.generation!==s.generation)fail('ACTIVATION_INVALID_TICKET');await checkApprover(s.active,approval.actor);}
  await checkOwner(s.previous,false);await idle(s.previous);
  const backup=await safety(s.active);
  maintenanceState(s,'rollback',s.previous,{backup});await fence(s.active,false);await fence(s.previous,true);
  await verifySchema(s.previous);await revoke(s.previous);await probe(cfg(s.previous));await idle(s.previous);
  return publish(s,s.previous,s.active,{action:'rollback',safety:backup.name,drill:backup.drill});
 });}
 async function recover(){return exclusive(async()=>{
  const s=control.read(c);if(s.phase!=='maintenance'||!s.pending?.pointer)fail('ACTIVATION_RECOVER_UNAVAILABLE');
  const p=s.pending.pointer;control.configFor(c,p,true); // validate persisted pointer, never accept an arbitrary database name
  await idle(p);await fence(p,false);await idle(s.active);await fence(s.active,true);await verifySchema(s.active);await revoke(s.active);await probe(cfg(s.active));await idle(s.active);
  const next={...s,phase:'ready',quarantine:true,generation:s.generation+1,updatedAt:now(),last:{action:'recover-aborted',safety:s.pending.backup?.name??null}};delete next.pending;
  control.audit(c,'recover-intent',{database:s.active.db,candidate:p.db});control.write(c,next);control.audit(c,'recovered',{database:s.active.db});return control.publicState(c);
 });}
 // Read-only reconciliation totals. Never sends mail or marks deliveries as completed.
 async function quarantineStatus(){
  const s=control.read(c);if(s.phase!=='ready')fail('ERP_MAINTENANCE');
  const sql=`SELECT json_build_object('mail',COALESCE((SELECT json_object_agg(status,n) FROM (SELECT status,count(*)::int n FROM sales.quote_email_deliveries GROUP BY status)t),'{}'::json),'outbox',COALESCE((SELECT json_object_agg(status,n) FROM (SELECT status,count(*)::int n FROM core.event_deliveries GROUP BY status)t),'{}'::json))::text`;
  await checkCluster();await checkOwner(s.active);
  let data;try{data=JSON.parse(await query(dbEnv(s.active),sql));}catch{fail('ACTIVATION_RECONCILIATION_UNVERIFIED');}
  const validate=(v,known)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([k,n])=>known.includes(k)&&Number.isSafeInteger(n)&&n>=0);
  if(!validate(data.mail,['pending','accepted','failed','unknown','confirmed_accepted','confirmed_not_sent'])||!validate(data.outbox,['pending','processing','done','dead']))fail('ACTIVATION_RECONCILIATION_UNVERIFIED');
  return {generation:s.generation,quarantine:s.quarantine,mail:data.mail,outbox:data.outbox,blocked:Boolean(data.mail.pending||data.mail.unknown||data.outbox.processing)};
 }
 async function releaseQuarantine(generation,reference){return exclusive(async()=>{
  if(!Number.isSafeInteger(generation)||typeof reference!=='string'||!/^[A-Za-z0-9_-]{3,80}$/.test(reference))fail('ACTIVATION_RECONCILIATION_REFERENCE');
  const s=control.read(c);if(!s.quarantine||s.phase!=='ready'||s.generation!==generation)fail('ACTIVATION_RECONCILIATION_STATE');
  await idle(s.active);const review=await quarantineStatus();
  if(review.blocked)fail('ACTIVATION_RECONCILIATION_PENDING');
  const backup=await safety(s.active);
  await idle(s.active);same(review,await quarantineStatus(),'ACTIVATION_RECONCILIATION_CHANGED');
  control.audit(c,'quarantine-release-intent',{generation,reference,review,safety:backup.name});
  control.write(c,{...s,quarantine:false,updatedAt:now(),lastReconciliation:{reference,at:now(),generation,safety:backup.name}});
  control.audit(c,'quarantine-released',{generation,reference});
  return control.publicState(c);
 });}
 return {activate,rollback,recover,checkCluster,quarantineStatus,releaseQuarantine};
}
