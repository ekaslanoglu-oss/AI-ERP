import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {archiveSpec,readArchive,directory,fail} from './archive.mjs';
import {tools,cluster,client,adminRole,appRole,dbName,validatePort,passwords,freePort} from './postgres.mjs';

const manifest=JSON.parse(await fs.readFile(new URL('./migrations.json',import.meta.url),'utf8'));
const businessTables=[
 ['customers','sales.customers','Müşteriler'],
 ['quotes','sales.quotes','Teklifler'],
 ['orders','sales.orders','Siparişler'],
 ['workOrders','production.work_orders','İş emirleri'],
 ['stock','stock.items','Stok kartları']
];
const asCount=text=>{if(!/^\d+$/.test(text)||!Number.isSafeInteger(Number(text)))fail('READBACK_FAILED');return Number(text);};
const ident='SELECT system_identifier::text FROM pg_catalog.pg_control_system();';
const reportName='recovery-report.json';
const same=(a,b)=>a.sha256===b.sha256&&a.name===b.name&&a.documents===b.documents&&JSON.stringify(a.metadata)===JSON.stringify(b.metadata);
export async function writeReport(folder,status){
 // Unique scratch file, then atomic replacement. Never update other jobs.
 const tmp=join(folder,'.report-'+randomUUID()+'.tmp');
 try{await fs.writeFile(tmp,JSON.stringify(status,null,2)+'\n',{flag:'wx',mode:0o600});await fs.rename(tmp,join(folder,reportName));}
 finally{await fs.rm(tmp,{force:true});}
}
export async function documentManifest(dir){
 const output=[];
 async function walk(folder,prefix=''){
  for(const entry of (await fs.readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
   const path=join(folder,entry.name),name=prefix+entry.name,st=await fs.lstat(path);
   if(st.isDirectory()&&!st.isSymbolicLink())await walk(path,name+'/');
   else if(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1){
    const hash=createHash('sha256');for await(const chunk of createReadStream(path))hash.update(chunk);
    output.push({name,bytes:st.size,sha256:hash.digest('hex')});
   }else fail('DOCUMENT_VALIDATION_FAILED');
  }
 }
 await walk(dir);return output;
}
export async function inspectDatabase(pg,env){
 const tables=asCount(await pg.sql(env,"SELECT count(*)::text FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema NOT IN ('pg_catalog','information_schema');"));
 if(tables<1)fail('READBACK_FAILED');
 const migrations=(await pg.sql(env,'SELECT name FROM public."SequelizeMeta" ORDER BY name;')).split(/\r?\n/).filter(Boolean);
 if(!migrations.length||new Set(migrations).size!==migrations.length||migrations.some(n=>!/^\d{14}-[a-zA-Z0-9_.-]+\.js$/.test(n)))fail('MIGRATION_INVALID');
 const known=new Set(manifest),found=new Set(migrations);
 const missing=manifest.filter(n=>!found.has(n)),unknown=migrations.filter(n=>!known.has(n));
 const business=[];
 for(const [id,table,label] of businessTables){
  const present=await pg.sql(env,"SELECT CASE WHEN to_regclass('"+table+"') IS NULL THEN 'no' ELSE 'yes' END;");
  if(!['yes','no'].includes(present))fail('READBACK_FAILED');
  business.push({id,label,count:present==='yes'?asCount(await pg.sql(env,'SELECT count(*)::text FROM '+table+';')):null});
 }
 return {tables,migrationCount:migrations.length,expectedMigrationCount:manifest.length,missing,unknown,compatible:!missing.length&&!unknown.length&&business.every(x=>x.count!==null),business};
}
export async function verify(input){
 const spec=await archiveSpec(input);
 return {spec,verified:await readArchive(spec)};
}
export async function restore({verification,outputParent,pgBin,port,adminPassword,appPassword,confirmed},progress=()=>{},deps={}){
 if(confirmed!==true||!verification?.spec||!verification?.verified)fail('CONFIRMATION_REQUIRED');
 port=validatePort(port);passwords(adminPassword,appPassword);
 const {spec,verified}=verification;
 const parent=await directory(outputParent);
 const t=await (deps.tools||tools)(pgBin),pg=(deps.cluster||cluster)(t);
 await (deps.freePort||freePort)(port);
 const space=await fs.statfs(parent).catch(()=>null);
 if(space&&Number(space.bavail)*Number(space.bsize)<verified.bytes*2+128*1024*1024)fail('DISK_SPACE_LOW');
 const id=randomUUID(),folder=join(parent,'ADMASOL-Recovery-'+id);
 await fs.mkdir(folder,{mode:0o700}); // exclusive by default; never reuse a previous result
 const stage=join(folder,'.staging'),data=join(folder,'data'),pwd=join(folder,'.initpw'),log=join(folder,'postgres.log'),docs=join(folder,'documents');
 const admin=client(port,adminRole,adminPassword),app=client(port,appRole,appPassword,dbName);
 let report={format:1,toolVersion:'10.7',id,status:'in_progress',phase:'extract',folder,startedAt:new Date().toISOString(),archive:verified,postgres:{major:t.major,bin:t.bin,port,host:'127.0.0.1',database:dbName,adminRole,appRole,systemIdentifier:null,data,stopped:null},documentsDirectory:null,activeERPChanged:false,cutoverPerformed:false};
 let attemptedStart=false,started=false,success=false,phase='extract';
 async function step(next,extra={}){phase=next;report={...report,...extra,phase,updatedAt:new Date().toISOString()};await writeReport(folder,report);progress({phase,folder});}
 try{
  await step('extract');
  await fs.mkdir(stage,{mode:0o700});
  const extracted=await readArchive(spec,stage);
  if(!same(extracted,verified))fail('ARCHIVE_CHANGED');
  const dump=join(stage,'database.dump');
  const dumpVersion=await pg.dumpVersion(dump);
  if(extracted.documents){const items=await documentManifest(join(stage,'documents'));if(items.length!==extracted.documents)fail('DOCUMENT_VALIDATION_FAILED');report={...report,documentFiles:items};}
  else report={...report,documentFiles:[]};
  await step('initialize',{dumpVersion});
  await fs.writeFile(pwd,adminPassword+'\n',{mode:0o600,flag:'wx'});
  try{await pg.init(data,pwd);}finally{await fs.rm(pwd,{force:true});}
  const systemIdentifier=await pg.identity(data);
  report.postgres.systemIdentifier=systemIdentifier;
  await pg.configure(data,port);
  await step('start');
  await (deps.freePort||freePort)(port); // recheck right before new cluster starts
  attemptedStart=true;await pg.start(data,log);started=true;
  if(await pg.sql(admin,ident)!==systemIdentifier)fail('CLUSTER_ID_MISMATCH');
  await step('create_database');
  // Password policy disallows quotes and backslashes; only fixed identifiers.
  await pg.sql(admin,"CREATE ROLE "+appRole+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '"+appPassword+"';");
  await pg.sql(admin,'CREATE DATABASE '+dbName+' OWNER '+appRole+' TEMPLATE template0;');
  await pg.sql(admin,'REVOKE CONNECT ON DATABASE '+dbName+' FROM PUBLIC;');
  const permission=await pg.sql(app,"SELECT CASE WHEN current_database()='"+dbName+"' AND current_user='"+appRole+"' AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members WHERE member=pg_roles.oid) THEN 'ok' ELSE 'unsafe' END FROM pg_catalog.pg_roles WHERE rolname=current_user;");
  if(permission!=='ok'||await pg.sql(admin,ident)!==systemIdentifier)fail('TARGET_ROLE_INVALID');
  await step('restore_database');
  await pg.restore(app,dump);
  await step('validate');
  if(await pg.sql(admin,ident)!==systemIdentifier)fail('CLUSTER_ID_MISMATCH');
  const database=await inspectDatabase(pg,app);
  await step('stop',{database});
  if(!await pg.stop(data))fail('CLUSTER_STOP_UNVERIFIED');
  started=false;attemptedStart=false;report.postgres.stopped=true;
  if(extracted.documents){
   // Preserve original structure, never copy them into existing ERP folders.
   await fs.rename(join(stage,'documents'),docs);
   const confirmedDocs=await documentManifest(docs);
   if(JSON.stringify(confirmedDocs)!==JSON.stringify(report.documentFiles))fail('DOCUMENT_VALIDATION_FAILED');
  }
  await fs.rm(stage,{recursive:true,force:true});
  await step('complete',{status:'restored',documentsDirectory:extracted.documents?docs:null,completedAt:new Date().toISOString()});
  success=true;
  return report;
 }catch(e){
  const failedPhase=phase;
  let stopped=report.postgres.stopped;
  if(attemptedStart||started){try{stopped=await pg.stop(data);}catch{stopped=false;}}
  report.postgres.stopped=stopped;
  const error=/^[A-Z][A-Z0-9_]{2,80}$/.test(e?.message||'')?e.message:'RECOVERY_FAILED';
  const diagnostic=e?.pgTool?{tool:e.pgTool,exitCode:e.pgExitCode,hint:e.pgHint}:null;
  report={...report,status:'failed',phase:'failed',failedPhase,error,diagnostic,updatedAt:new Date().toISOString()};
  // Keep only this new cluster and any diagnostics for investigation, never advertise as restored.
  await fs.rm(stage,{recursive:true,force:true}).catch(()=>{report.stagingCleanupFailed=true;});
  await fs.rm(pwd,{force:true}).catch(()=>{report.passwordFileCleanupFailed=true;});
  await writeReport(folder,report).catch(()=>{});
  progress({phase:'failed',folder,report});
  const err=new Error(error);err.report=report;throw err;
 }finally{
  if(!success)await fs.rm(pwd,{force:true}).catch(()=>{});
 }
}
