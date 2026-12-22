import {documentManifest} from '../../../pitr/documents.mjs';
import {execFile, fork} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes} from 'node:crypto';
import * as fs from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {HttpError} from '../../core/http-error.js';
import {pgOptions,tool} from './service.js';
import {recoveryTarget,checkRecoveredDatabase,queryRecovery} from './recovery-isolation.js';
import {digest,separate} from './protection.js';
import {documentPage,verifiedDocument} from './document-access.js';
const exec=promisify(execFile);
const backend=fileURLToPath(new URL('../../../',import.meta.url));
const safeName=/^erp_check_[a-f0-9]{20}$/;
const fail=(status,code)=>{throw new HttpError(status,code);};
const fixed=[
 ['customers','Müşteriler','sales.customers',"SELECT c.code AS code, p.legal_name AS title, CASE WHEN p.active THEN 'Aktif' ELSE 'Pasif' END AS status FROM sales.customers c JOIN accounting.parties p ON p.id=c.party_id ORDER BY c.id DESC"],
 ['quotes','Teklifler','sales.quotes','SELECT number AS code, currency AS title, status FROM sales.quotes ORDER BY id DESC'],
 ['orders','Siparişler','sales.orders',"SELECT COALESCE(customer_po,chr(8212)) AS code, order_date::text AS title, status FROM sales.orders ORDER BY id DESC"],
 ['workOrders','İş emirleri','production.work_orders','SELECT number AS code, quantity::text AS title, status FROM production.work_orders ORDER BY id DESC'],
 ['stock','Stok kartları','stock.items',"SELECT code, name AS title, CASE WHEN active THEN 'Aktif' ELSE 'Pasif' END AS status FROM stock.items ORDER BY id DESC"],
 ['quality','Uygunsuzluklar','quality.nonconformances','SELECT number AS code, quantity::text AS title, status FROM quality.nonconformances ORDER BY id DESC'],
];
const checked=name=>{if(typeof name!=='string'||!safeName.test(name))fail(409,'RECOVERY_WORKSPACE_INVALID');return name;};
const children=new Map(); // one local workspace per backend; never attach to an unknown existing process
export async function closeAllWorkspaces(){
 for(const entry of [...children.values()]){
  if(entry.child.exitCode!==null||entry.child.signalCode!==null)continue;
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('RECOVERY_WORKSPACE_STOP_TIMEOUT')),8000);entry.child.once('exit',()=>{clearTimeout(timer);resolve();});entry.child.send('stop',e=>{if(e){clearTimeout(timer);reject(e);}});});
  await entry.releasePromise;
 }
}
export function workspaceState(id){const child=children.get(id);return child?.ready?{running:true,url:child.url}: {running:false};}
export function workspaceAvailable(config){
 if(config.RECOVERY_WORKSPACE_ENABLED!=='true')return false;
 if(!config.NODE_ENV||config.NODE_ENV==='development')return true;
 if(config.NODE_ENV!=='production'||config.RECOVERY_WORKSPACE_LOCAL_PRODUCTION!=='true')return false;
 try{
  const local=u=>['127.0.0.1','localhost'].includes(new URL(u).hostname);
  const origins=String(config.CLIENT_URL||'').split(',').map(x=>x.trim()).filter(Boolean);
  return origins.length>0&&origins.every(local)&&local(config.DATABASE_URL)&&local(config.RESTORE_LOCAL_URL);
 }catch{return false;}
}
function targetUrl(config,name){const u=new URL(config.RESTORE_LOCAL_URL);u.pathname='/'+checked(name);return u.toString();}
function cleanEnv(env){const result={};for(const k of ['PATH','Path','SystemRoot','TEMP','TMP','HOME','APPDATA','USERPROFILE','LANG'])if(env[k])result[k]=env[k];return result;}
async function migrationRun(config,name,env){
 const url=targetUrl(config,name);
 const cli=join(backend,'node_modules','sequelize-cli','lib','sequelize');
 const args=[cli,'db:migrate','--options-path',join(backend,'config','recovery-cli-options.json'),'--env','recovery','--config',join(backend,'config','recovery-migration.cjs'),'--migrations-path',join(backend,'migrations')];
 // Dedicated config never loads .env or falls back to DATABASE_URL. Output can contain private data: never relay it.
 try{await exec(process.execPath,args,{cwd:backend,env:{...cleanEnv(env),RECOVERY_MIGRATION_URL:url,RECOVERY_MIGRATION_CLUSTER:config.RECOVERY_CLUSTER_ID,RECOVERY_MIGRATION_SOURCE_CLUSTER:config.RECOVERY_SOURCE_CLUSTER_ID},windowsHide:true,timeout:300000,maxBuffer:2*1024*1024});}
 catch(e){
  // Never log a raw child error, its environment, SQL, or database credentials.
  const output=String(e.stderr||'')+'\n'+String(e.stdout||'');
  const reason=/RECOVERY_MIGRATION_REFUSED/.test(output)?'ISOLATION_REFUSED':/module is not defined|ERR_REQUIRE_ESM|require is not defined/.test(output)?'MODULE_FORMAT':/permission denied|must be owner/i.test(output)?'PERMISSION':/already exists|duplicate key/i.test(output)?'CONFLICT':/does not exist/i.test(output)?'MISSING_OBJECT':/ECONNREFUSED|connection refused/i.test(output)?'CONNECTION':e.killed?'TIMEOUT':'OTHER';
  const migrations=[...output.matchAll(/== (\d{14}-[a-z0-9-]+): migrating/gi)];
  console.error(JSON.stringify({code:'RECOVERY_MIGRATION_DIAGNOSTIC',reason,migration:migrations.at(-1)?.[1]||null}));throw e;
 }
}
async function filesAt(dir,base=''){
 const out=[];
 for(const e of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const rel=base+e.name,path=join(dir,e.name),st=await fs.lstat(path);
  if(st.isDirectory()&&!st.isSymbolicLink())out.push(...await filesAt(path,rel+'/'));
  else if(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1)out.push({name:rel,bytes:st.size,sha256:await digest(path)});
  else fail(409,'RECOVERY_WORKSPACE_INVALID');
  if(out.length>100000)fail(409,'RECOVERY_WORKSPACE_INVALID');
 }
 return out;
}
async function documentRoot(config){
 const roots=await Promise.all([backend,config.BACKUP_DIR,config.BACKUP_KEY_FILE].map(p=>fs.realpath(resolve(p))));
 for(const p of [config.BACKUP_MIRROR_DIR,config.BACKUP_OFFSITE_DIR,config.BACKUP_DOCUMENT_DIR])if(p)roots.push(await fs.realpath(p));
 return separate(config.RESTORE_DOCUMENT_DIR,roots);
}
async function docs(config,target,count,expected){
 if(!Number.isSafeInteger(count)||count<0)fail(409,'RECOVERY_WORKSPACE_INVALID');
 if(!count)return [];
 const root=await documentRoot(config),dir=join(root,checked(target),'documents');
 if(await fs.realpath(dir)!==dir && process.platform!=='win32')fail(409,'RECOVERY_WORKSPACE_INVALID');
 // Explicitly reject symlinks on both path components (including Windows junctions).
 for(const path of [join(root,target),dir])if(!(await fs.lstat(path)).isDirectory())fail(409,'RECOVERY_WORKSPACE_INVALID');
 const verified=expected?await documentManifest(dir):null;
 if(verified&&verified.sha256!==expected)fail(409,'RECOVERY_DOCUMENT_UNAVAILABLE');
 const entries=verified?verified.files:await filesAt(dir);
 if(entries.length!==count)fail(409,'RECOVERY_WORKSPACE_INVALID');return entries;
}
export function createWorkspace(config=process.env,{query=queryRecovery,run=tool,migrate=migrationRun,check=checkRecoveredDatabase,readDocs=docs}={}){
 async function envFor(name){
  const env=await recoveryTarget(config,pgOptions,query);checked(name);
  const owner=await query(env,`SELECT CASE WHEN datdba=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname=current_user) AND datallowconn AND NOT datistemplate THEN 'ok' ELSE 'unsafe' END FROM pg_catalog.pg_database WHERE datname='${name}'`);
  if(owner!=='ok')fail(409,'RECOVERY_WORKSPACE_INVALID');return env;
 }
 async function preview(job,working=false){
  const target=working?job.preparation?.target:job.result?.target;
  const env=await envFor(target),db={...env,PGDATABASE:target,PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=15000'};
  const validation=await check(db,target,query);
  const sections=[];
  for(const [key,label,table,sql] of fixed){
   const present=await query(db,`SELECT CASE WHEN to_regclass('${table}') IS NULL THEN 'no' ELSE 'yes' END`);
   if(present!=='yes'){sections.push({key,label,available:false,count:null,rows:[]});continue;}
   const count=await query(db,`SELECT count(*)::text FROM ${table}`);
   if(!/^\d+$/.test(count))fail(503,'RECOVERY_WORKSPACE_INVALID');
   const rows=JSON.parse(await query(db,`SELECT COALESCE(json_agg(r),'[]'::json)::text FROM (${sql} LIMIT 20) r`));
   if(!Array.isArray(rows)||rows.length>20)fail(503,'RECOVERY_WORKSPACE_INVALID');
   sections.push({key,label,available:true,count,rows:rows.map(r=>({code:String(r.code??''),title:String(r.title??''),status:String(r.status??'')}))});
  }
  const documents=await readDocs(config,target,job.result.documents,job.result.documentManifestSha256);
  return {target,validation,sections,documents:documents.slice(0,100),documentCount:documents.length};
 }
 async function documentEntries(job,options){
  const target=checked(job.result?.target);await envFor(target);
  return documentPage(await readDocs(config,target,job.result.documents,job.result.documentManifestSha256),options);
 }
 async function readDocument(job,name,hash){
  const target=checked(job.result?.target);await envFor(target);
  if(job.result.documents&&!/^[a-f0-9]{64}$/.test(job.result.documentManifestSha256||''))fail(409,'RECOVERY_DOCUMENT_UNAVAILABLE');
  const rows=await readDocs(config,target,job.result.documents,job.result.documentManifestSha256);
  if(!rows.length)fail(404,'RECOVERY_DOCUMENT_UNAVAILABLE');
  const root=join(await documentRoot(config),target,'documents');
  return verifiedDocument(root,rows,name,hash);
 }
 async function compare(job){
  const snapshot=await preview(job);
  // Fixed table allowlist; a single read-only SQL statement observes counts.
  const env={...pgOptions(config.DATABASE_URL),PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=15000'};
  const select=fixed.map(([key,,table])=>"SELECT '"+key+"' AS key,count(*)::text AS count FROM "+table).join(' UNION ALL ');
  const active=JSON.parse(await query(env,"SELECT json_agg(r)::text FROM ("+select+") r"));
  if(!Array.isArray(active)||active.length!==fixed.length||active.some(r=>!/^\d+$/.test(r.count)))fail(503,'RECOVERY_FAILED');
  return {at:new Date().toISOString(),target:snapshot.target,metadata:job.result.metadata,rows:snapshot.sections.map(row=>({key:row.key,label:row.label,active:active.find(v=>v.key===row.key)?.count??null,target:row.available?row.count:null})),documents:job.result.documents,compatible:snapshot.validation.compatible,observational:true};
 }
 async function prepare(job){
  const original=checked(job.result?.target),env=await envFor(original),before=await preview(job);
  if(before.validation.unknownMigrations!==0)fail(409,'RECOVERY_MIGRATION_UNKNOWN');
  const target='erp_check_'+randomBytes(10).toString('hex');let created=false,dir,dirCreated=false,phase='CLONE_DATABASE';
  try{
   // The original restored DB is never migrated. PostgreSQL rejects template cloning if other sessions use it.
   await run('createdb',['--no-password','--maintenance-db=postgres','--template='+original,target],env);created=true;
   phase='VERIFY_CLONE';await envFor(target);
   phase='MIGRATE';if(before.validation.missingMigrations)await migrate(config,target,env);
   phase='CHECK_SCHEMA';const validation=await check(env,target,query);
   const foundation=JSON.parse(await fs.readFile(join(backend,'src','config','foundation.json'),'utf8'));
   if(!Array.isArray(foundation.tables)||foundation.tables.some(x=>!/^([a-z_]+)\.([a-z_]+)$/.test(x)))fail(503,'RECOVERY_WORKSPACE_INVALID');
   const expected=foundation.tables.map(x=>"'"+x+"'").join(',');
   const missingTables=await query({...env,PGDATABASE:target,PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=15000'},`SELECT count(*)::text FROM unnest(ARRAY[${expected}]::text[]) AS name WHERE to_regclass(name) IS NULL`);
   if(missingTables!=='0')fail(409,'RECOVERY_WORKSPACE_INVALID');
   if(!validation.compatible)fail(409,'RECOVERY_MIGRATION_UNKNOWN');
   phase='COPY_DOCUMENTS';if(job.result.documents){
    const root=await documentRoot(config);dir=join(root,target);await fs.mkdir(dir,{mode:0o700});dirCreated=true;
    await fs.cp(join(root,original,'documents'),join(dir,'documents'),{recursive:true,errorOnExist:true,force:false});
    const after=await readDocs(config,target,job.result.documents,job.result.documentManifestSha256);
    // Compare full manifests, not just a capped display list.
    const originals=await readDocs(config,original,job.result.documents,job.result.documentManifestSha256);
    if(JSON.stringify(after)!==JSON.stringify(originals))fail(409,'RECOVERY_WORKSPACE_INVALID');
   }
   phase='CHECK_BUSINESS_DATA';const prepared={...job,preparation:{target}};
   const after=await preview(prepared,true);
   // Counts for these core business groups should remain unchanged by schema upgrade.
   for(const s of before.sections){const other=after.sections.find(x=>x.key===s.key);if(s.available&&(!other?.available||s.count!==other.count||JSON.stringify(s.rows)!==JSON.stringify(other.rows)))fail(409,'RECOVERY_BUSINESS_MISMATCH');}
   return {target,...validation,documents:job.result.documents,validatedAt:new Date().toISOString()};
  }catch(e){
   console.error(JSON.stringify({code:'RECOVERY_PREPARE_DIAGNOSTIC',phase,reason:e instanceof HttpError?e.code:'INTERNAL_ERROR'}));
   if(created){try{await envFor(target);await run('dropdb',['--no-password','--if-exists','--maintenance-db=postgres',target],env);}catch{console.error('RECOVERY_WORKSPACE_CLEANUP_REQUIRED');}}
   if(dirCreated)await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});throw e;
  }
 }
 async function open(job,{onExit=()=>{},onSpawn=()=>{}}={}){
  if(!workspaceAvailable(config))fail(503,'RECOVERY_WORKSPACE_DISABLED');
  if(job.preparation?.status!=='prepared')fail(409,'RECOVERY_CONFLICT');
  const target=checked(job.preparation.target),env=await envFor(target);
  if(!(await check(env,target,query)).compatible)fail(409,'RECOVERY_MIGRATION_UNKNOWN');
  if(children.size)fail(409,'RECOVERY_WORKSPACE_BUSY');
  const port=Number(config.RECOVERY_WORKSPACE_PORT||4174);
  if(!Number.isInteger(port)||port<1024||port>65535||port===Number(config.PORT||3000))fail(503,'RECOVERY_WORKSPACE_DISABLED');
  const url='http://127.0.0.1:'+port;
  const html=await fs.readFile(join(backend,'..','frontend','dist','index.html'),'utf8').catch(()=>null);
  if(!html?.includes('name="erp-recovery-build" content="10.3"'))fail(503,'RECOVERY_WORKSPACE_FAILED');
  // Revokes old archived sessions in the WORKING copy only. The untouched restored source remains available.
  await query({...env,PGDATABASE:target},'UPDATE system.sessions SET revoked_at=now() WHERE revoked_at IS NULL');
  const child=fork(join(backend,'scripts','recovery-workspace-server.js'),[],{cwd:backend,execArgv:[],env:{...cleanEnv(env),ERP_RECOVERY_WORKSPACE:'true',NODE_ENV:'development',PORT:String(port),CLIENT_URL:url,DATABASE_URL:targetUrl(config,target),RECOVERY_WORKSPACE_CLUSTER:config.RECOVERY_CLUSTER_ID,AUTH_SECRET:randomBytes(32).toString('hex'),DB_SSL:env.PGSSLMODE==='disable'?'false':'true',OUTBOX_RUNNER:'off',MAIL_ENABLED:'false',RECOVERY_ENABLED:'false'},stdio:['ignore','ignore','ignore','ipc'],windowsHide:true});
  const entry={child,url,ready:false};children.set(job.id,entry);
  child.once('exit',()=>{if(children.get(job.id)===entry)children.delete(job.id);entry.releasePromise=Promise.resolve().then(onExit).catch(()=>console.error('RECOVERY_WORKSPACE_LOCK_REMAINS'));});
  try{await onSpawn(child.pid);}catch{const stopped=new Promise(r=>child.once('exit',r));child.kill();await stopped;fail(503,'RECOVERY_WORKSPACE_FAILED');}
  try{await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('WORKSPACE_TIMEOUT')),30000);const done=e=>{clearTimeout(timer);child.off('message',msg);child.off('error',error);child.off('exit',exited);e?no(e):ok();};const msg=m=>{if(m==='ready')done();else if(m==='failed')done(Error('WORKSPACE_FAILED'));};const error=()=>done(Error('WORKSPACE_FAILED'));const exited=()=>done(Error('WORKSPACE_FAILED'));child.on('message',msg);child.once('error',error);child.once('exit',exited);});entry.ready=true;return {running:true,url};}
  catch{if(child.exitCode===null&&child.signalCode===null){const stopped=new Promise(r=>child.once('exit',r));child.kill();await Promise.race([stopped,new Promise(r=>setTimeout(r,2000))]);}fail(503,'RECOVERY_WORKSPACE_FAILED');}
 }
 async function close(job){const entry=children.get(job.id);if(!entry)return {running:false};await new Promise((ok,no)=>{const timer=setTimeout(()=>no(new HttpError(503,'RECOVERY_WORKSPACE_FAILED')),15000);entry.child.once('exit',()=>{clearTimeout(timer);ok();});entry.child.send('stop',e=>{if(e){clearTimeout(timer);no(e);}});});await entry.releasePromise;return {running:false};}
 return {preview,prepare,open,close,documentEntries,readDocument,compare};
}
