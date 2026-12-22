import * as fs from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {pack,unpack,extractBase} from './pack.mjs';
import {source,recoveryClient,restorePort,freePort} from './pg.mjs';
import {commandFor,selectedRoot,verifyWrapper} from './config.mjs';
import {baseMeta,markMeta,chainFor,targetFor,rangeFromManifest,runtime,committedBoundary} from './chain.mjs';
import {fail,regular,directory,freeBytes,putBoth,putObject,readObject,readPair,listIds,unseal,aad,equalDigest,newId,exists,safeDb,iso,idPattern,syncFile} from './storage.mjs';

const MiB=1024*1024;
const scope=(active)=>({generation:active.generation,database:active.database,documentsConfigured:active.documentsConfigured});
function checkScope(a,b){if(a.generation!==b.generation||a.database!==b.database||a.documentsConfigured!==b.documentsConfigured)fail('PITR_ACTIVE_CHANGED');}
const stamp=()=>new Date().toISOString();
async function jsonFile(file,value){await fs.writeFile(file,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});await syncFile(file);}
const stages=['base','mark','scan','drill'];
export function publicError(e){return /^PITR_[A-Z0-9_]+$/.test(e?.message||'')?e.message:e?.pgHint?'PITR_'+e.pgHint:/^PG_TOOL_/.test(e?.message||'')?e.message:'PITR_OPERATION_FAILED';}
export async function newestPair(c,category,prefix,validate){
 const ids=await listIds(c.primary,category,prefix),other=new Set(await listIds(c.mirror,category,prefix));
 const id=ids.find(x=>other.has(x));
 if(!id)return null;const v=validate(await readPair(c.roots,category,id,c.key,c.cluster),c.cluster);if(v.id!==id)fail('PITR_META_ID_MISMATCH');return v;
}
export async function createBase(c,pg,env,active,{onStage=()=>{}}={}){
 if(!safeDb(active.database))fail('PITR_DATABASE');
 const before=await source(c,pg,env);runtime(before.runtime);
 await pg.versions(['pg_basebackup','pg_verifybackup','pg_controldata']);
 for(const root of [...c.roots,c.scratch])if(await freeBytes(root)<Math.max(512*MiB,c.policy?.criticalBytes||0))fail('PITR_DISK_LOW');
 const id=newId('b'),work=join(c.scratch,'base-'+id),tars=join(work,'tars'),data=join(work,'data');
 await fs.mkdir(work,{mode:0o700});
 try{
  // Tar prevents same-machine writes to absolute external tablespaces.
  onStage('Fiziksel PostgreSQL yedeği alınıyor');await pg.base(env,tars);
  onStage('Fiziksel yedek manifest ve WAL kontrolü');await extractBase(tars,data);
  await pg.verify(data);
  if(await pg.identity(data)!==c.cluster)fail('PITR_BASE_IDENTITY');
  const m=join(data,'backup_manifest');if((await regular(m)).size>128*MiB)fail('PITR_MANIFEST_LIMIT');
  const range=rangeFromManifest(JSON.parse(await fs.readFile(m,'utf8')));
  const after=await source(c,pg,env);
  if(before.timeline!==range.timeline||after.timeline!==range.timeline||!iso(before.at)||!iso(after.at)||after.at<before.at)fail('PITR_TIMELINE_CHANGED');
  const r1=runtime(before.runtime),r2=runtime(after.runtime);
  const high=Object.fromEntries(Object.keys(r1).map(k=>[k,Math.max(r1[k],r2[k])]));
  // Encrypt both copies first; the authenticated metadata is the commit marker.
  onStage('Fiziksel yedek şifreleniyor ve iki kopya doğrulanıyor');const encrypted=await putBoth(c.roots,'bases',id+'.pbase',pack(tars),c.key,c.cluster);
  const meta=baseMeta({version:1,id,cluster:c.cluster,major:17,...scope(active),...range,segmentSize:c.segmentSize,startedAt:before.at,finishedAt:after.at,runtime:high,pack:encrypted},c.cluster);
  await putObject(c.roots,'bases',id+'.meta',meta,c.key,c.cluster);
  return meta;
 }finally{await fs.rm(work,{recursive:true,force:true});}
}
async function walDigest(c,root,name){
 const out=await unseal(join(root,'wal',name+'.pwal'),c.key,aad(c.cluster,'wal',name+'.pwal'),{limit:c.segmentSize});
 if(out.bytes!==c.segmentSize)fail('PITR_WAL_SIZE');return out;
}
// A named restore point alone does not produce a transaction commit timestamp.
// Record the conservative time boundary inside a small, permanent, dedicated
// postgres-database transaction and wait for COMMIT before collecting the WAL
// endpoint. This makes idle time targets provable without touching business data.
export async function commitTimeBoundary(pg,env,id){
 if(env.PGDATABASE!=='postgres'||!idPattern.test(id||'')||!id.startsWith('m-'))fail('PITR_HEARTBEAT_SCOPE');
 let result;
 try{
  result=JSON.parse(await pg.sql(env,`BEGIN;
 SET LOCAL synchronous_commit = on;
 UPDATE admasol_pitr_internal.heartbeat SET marker_id='${id}',marked_at=clock_timestamp()
 WHERE singleton=1 AND EXISTS (
  SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='admasol_pitr_internal' AND c.relname='heartbeat' AND c.relkind='r' AND c.relpersistence='p'
 )
 RETURNING json_build_object('id',marker_id,'at',to_char(date_trunc('milliseconds',marked_at) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
 COMMIT;`));
 }catch{fail('PITR_HEARTBEAT_NOT_READY');}
 if(result?.id!==id||!iso(result.at))fail('PITR_HEARTBEAT_NOT_READY');
 return result.at;
}
export async function createMark(c,pg,env,active,base,{waitMs=180000,onStage=()=>{}}={}){
 baseMeta(base,c.cluster);checkScope(base,active);
 const now=await source(c,pg,env);
 if(now.timeline!==base.timeline)fail('PITR_TIMELINE_CHANGED');
 const id=newId('m'),point='admasol_'+id.replaceAll('-','_');
 onStage('Hareketsiz saatler için işlem zamanı kanıtı oluşturuluyor');
 const at=await commitTimeBoundary(pg,env,id);
 if(!iso(now.at)||at<now.at)fail('PITR_CLOCK_CHANGED');
 const v=JSON.parse(await pg.sql(env,`WITH r AS MATERIALIZED (SELECT pg_create_restore_point('${point}') AS lsn)
 SELECT json_build_object('lsn',lsn::text,'segment',pg_walfile_name(lsn),'at',to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) FROM r`));
 if(!iso(v.at)||v.at<at)fail('PITR_CLOCK_CHANGED');
 const mark=markMeta({version:1,id,baseId:base.id,cluster:c.cluster,...scope(active),...v,at,timeBoundary:committedBoundary,point,segmentSize:c.segmentSize,timeline:now.timeline,runtime:runtime(now.runtime)},c.cluster);
 chainFor(base,mark,c.cluster);
 onStage('WAL arşivinin iki konuma yazılması bekleniyor');await pg.sql(env,'SELECT pg_switch_wal()');
 const deadline=Date.now()+waitMs;
 while(!await exists(join(c.primary,'wal',mark.segment+'.pwal'))||!await exists(join(c.mirror,'wal',mark.segment+'.pwal'))){
  if(Date.now()>=deadline)fail('PITR_ARCHIVE_NOT_ACKNOWLEDGED');await delay(1000);
 }
 // The last segment is necessary but cannot prove the entire interval.
 const first=await walDigest(c,c.primary,mark.segment),second=await walDigest(c,c.mirror,mark.segment);
 if(!equalDigest(first,second))fail('PITR_MIRROR_MISMATCH');
 const after=await source(c,pg,env);if(after.timeline!==base.timeline)fail('PITR_TIMELINE_CHANGED');
 if(!iso(after.at)||after.at<v.at)fail('PITR_CLOCK_CHANGED');
 await putObject(c.roots,'marks',id+'.meta',mark,c.key,c.cluster);return mark;
}
export async function scan(c,base,mark,roots=c.roots,{progress=()=>{}}={}){
 const list=chainFor(base,mark,c.cluster);
 // Every base and every required WAL segment must authenticate. Compare both when available.
 for(const root of roots){
  const actual=await unseal(join(root,'bases',base.id+'.pbase'),c.key,aad(c.cluster,'bases',base.id+'.pbase'),{limit:base.pack.bytes});
  if(!equalDigest(actual,base.pack))fail('PITR_BASE_DIGEST');
 }
 for(let i=0;i<list.length;i++){
  let previous=null;
  for(const root of roots){const v=await walDigest(c,root,list[i]);if(previous&&!equalDigest(previous,v))fail('PITR_MIRROR_MISMATCH');previous=v;}
  if(i%32===0)progress(i+1,list.length);
 }
 return list;
}
export async function evidence(c,base,mark,list,drill){
 const e={version:1,id:newId('e'),cluster:c.cluster,baseId:base.id,markId:mark.id,generation:base.generation,database:base.database,from:base.finishedAt,to:mark.at,checkedAt:stamp(),segments:list.length,actualDrill:Boolean(drill),...(drill?{target:drill.target,drillId:drill.id}: {})};
 await putObject(c.roots,'evidence',e.id+'.meta',e,c.key,c.cluster);return e;
}
export function recoveryConfiguration(c,base,mark,port,target,side){
 // PostgreSQL recovery_target_time disallows timezone abbreviations at startup
 // unless timezone_abbreviations is already initialized. Use explicit numeric
 // UTC offset, preserving the exact validated ISO millisecond target.
 const pgTarget=targetFor(base,mark,target).replace('T',' ').replace(/Z$/,'+00:00');
 const r1=runtime(base.runtime),r2=runtime(mark.runtime);
 const r=Object.keys(r1).map(k=>k+' = '+Math.max(r1[k],r2[k]));
 // postgresql.conf single quoted strings escape backslash and apostrophe.
 const q=s=>"'"+s.replaceAll('\\','\\\\').replaceAll("'","''")+"'";
 return [
  "# ADMASOL PITR — independently rebuilt settings",
  "listen_addresses = '127.0.0.1'","unix_socket_directories = ''","port = "+port,
  "ssl = off","archive_mode = off","archive_command = ''","archive_library = ''",
  "primary_conninfo = ''","primary_slot_name = ''","shared_preload_libraries = ''","local_preload_libraries = ''","session_preload_libraries = ''",
  "hot_standby = on","default_transaction_read_only = on","wal_level = replica",
  "recovery_target_timeline = 'current'","recovery_target_action = 'pause'","recovery_target_inclusive = on",
  "recovery_target_time = "+q(pgTarget),"restore_command = "+q(commandFor(c,'restore',side)),
  "log_destination = 'stderr'","logging_collector = off","lc_messages = 'C'","log_statement = 'none'","log_min_error_statement = panic","timezone = 'UTC'",
  ...r
 ].join('\n')+'\n';
}
async function configure(c,data,base,mark,port,target,side,user){
 // Never execute configurations copied from the primary, including ALTER SYSTEM.
 await verifyWrapper(c,'restore',side);
 if(await exists(join(data,'postmaster.pid')))fail('PITR_UNEXPECTED_PID_FILE');
 if(await exists(join(data,'postmaster.opts'))){await regular(join(data,'postmaster.opts'));await fs.unlink(join(data,'postmaster.opts'));}
 for(const f of ['postgresql.conf','postgresql.auto.conf','pg_hba.conf','pg_ident.conf','standby.signal','recovery.signal']){
  const p=join(data,f);if(await exists(p)){await regular(p);await fs.unlink(p);}
 }
 await fs.writeFile(join(data,'postgresql.conf'),recoveryConfiguration(c,base,mark,port,target,side),{flag:'wx',mode:0o600});
 await fs.writeFile(join(data,'postgresql.auto.conf'),'# intentionally empty\n',{flag:'wx',mode:0o600});
 await fs.writeFile(join(data,'pg_ident.conf'),'# intentionally empty\n',{flag:'wx',mode:0o600});
 await fs.writeFile(join(data,'pg_hba.conf'),`host "${base.database}" "${user}" 127.0.0.1/32 scram-sha-256\n`,{flag:'wx',mode:0o600});
 // pg_basebackup may include backup_label, tablespace_map and pg_wal; leave those intact.
 await fs.writeFile(join(data,'recovery.signal'),'',{flag:'wx',mode:0o600});
}
const pausedSql=`SELECT json_build_object('inRecovery',pg_is_in_recovery(),'pause',pg_get_wal_replay_pause_state(),'readOnly',current_setting('transaction_read_only'),'db',current_database(),'role',current_user,'cluster',(SELECT system_identifier::text FROM pg_catalog.pg_control_system()),'port',inet_server_port(),'dataDirectory',(SELECT setting FROM pg_settings WHERE name='data_directory'),'lastReplayAt',pg_last_xact_replay_timestamp())`;
const checksSql=`SELECT json_build_object('tables',(SELECT count(*) FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema NOT IN ('pg_catalog','information_schema')),'migrations',(SELECT count(*) FROM public."SequelizeMeta"),'customers',(SELECT count(*) FROM sales.customers),'quotes',(SELECT count(*) FROM sales.quotes))`;
export async function recover(c,pg,base,mark,{side,target,port,user,password,exportCandidate,progress=()=>{},onStage=()=>{},timeoutMs=20*60*1000}){
 targetFor(base,mark,target);const root=selectedRoot(c,side),n=restorePort(port,[c.sourcePort]),env=recoveryClient(n,base.database,user,password);
 await pg.versions(['pg_verifybackup','pg_controldata','pg_ctl','psql']);
 await freePort(n);
 // Recovery from mirror alone works even if the primary has been lost.
 onStage('Şifreli temel yedek ve WAL zinciri kontrol ediliyor');const list=await scan(c,base,mark,[root],{progress});
 if(await freeBytes(c.scratch)<base.pack.bytes*3+Math.max(512*MiB,c.policy?.criticalBytes||0))fail('PITR_RECOVERY_DISK_LOW');
 const id=randomUUID(),work=join(c.scratch,'restore-'+id),data=join(work,'data'),tars=join(work,'tars'),plain=join(work,'base.pack'),log=join(work,'postgres.log');
 await fs.mkdir(work,{mode:0o700});
 let stage='decrypt',started=false,stopped=false,result=null,error=null;
 const info={version:1,id,cluster:c.cluster,side,data,first:list[0],last:list.at(-1),baseId:base.id,markId:mark.id,target,port:n,database:base.database};
 await jsonFile(join(work,'restore-job.json'),info);
 try{
  onStage('Şifreli temel yedek açılıyor (özel kurtarma klasörü)');const hash=await unseal(join(root,'bases',base.id+'.pbase'),c.key,aad(c.cluster,'bases',base.id+'.pbase'),{output:plain,limit:base.pack.bytes});
  if(!equalDigest(hash,base.pack))fail('PITR_BASE_DIGEST');
  stage='extract';await unpack(plain,tars);await fs.unlink(plain);await extractBase(tars,data);await fs.rm(tars,{recursive:true});
  stage='verify';await pg.verify(data);if(await pg.identity(data)!==c.cluster)fail('PITR_BASE_IDENTITY');
  await configure(c,data,base,mark,n,target,side,user);
  // Check again just before starting, never stop any server by port.
  await freePort(n);stage='start';onStage('Ayrı PostgreSQL başlatılıyor');started=true;await pg.start(data,log);
  stage='target';onStage('Hedef zamana ulaşılması bekleniyor');let state;const deadline=Date.now()+timeoutMs;
  for(;;){
   try{state=JSON.parse(await pg.sql(env,pausedSql));}catch(e){
    if(['AUTHENTICATION','ACCESS_DENIED'].includes(e.pgHint))fail('PITR_'+e.pgHint);
    if(!await pg.running(data))fail('PITR_TARGET_NOT_REACHED');state=null;
   }
   if(state&&(state.inRecovery!==true||state.readOnly!=='on'||state.db!==base.database||state.role!==user||state.cluster!==c.cluster||state.port!==n||state.dataDirectory&&(process.platform==='win32'?resolve(state.dataDirectory).toLowerCase()!==resolve(data).toLowerCase():resolve(state.dataDirectory)!==resolve(data))))fail('PITR_RECOVERY_NOT_ISOLATED');
   if(state?.pause==='paused'){if(!await pg.running(data))fail('PITR_RECOVERY_NOT_ISOLATED');break;}
   if(Date.now()>=deadline)fail('PITR_TARGET_NOT_REACHED');await delay(1000);
  }
  // PostgreSQL must specifically report a configured time-target stop; a manually
  // paused server or a server merely accepting read-only connections is not proof.
  const text=await fs.readFile(log,'utf8');
  if(!/recovery stopping (?:before|after) (?:commit|abort) of transaction/i.test(text)||!/pausing at the end of recovery/i.test(text)||await exists(join(work,'wal-errors.log')))fail('PITR_TARGET_NOT_PROVEN');
  stage='readback';onStage('Hedef zaman ve iş kayıtları okunuyor');const counts=JSON.parse(await pg.sql(env,checksSql));
  if(!Number.isSafeInteger(counts.tables)||counts.tables<1||['migrations','customers','quotes'].some(k=>!Number.isSafeInteger(counts[k])||counts[k]<0))fail('PITR_READBACK');
  const candidate=exportCandidate?await exportCandidate({data,work,env,target,base,mark,counts}):null;
  result={...info,finishedAt:stamp(),status:'restored',phase:'complete',targetReached:true,readOnly:true,activeERPChanged:false,cutoverPerformed:false,documentsRecovered:false,documentsNeedIndependentValidation:base.documentsConfigured,counts,candidate,lastReplayAt:state.lastReplayAt};
 }catch(e){error=e;}
 finally{
  if(started){onStage('Ayrı PostgreSQL güvenle kapatılıyor');try{stopped=await pg.stop(data,n);}catch{stopped=false;}}
  else stopped=true;
  // Only our private scratch paths are cleaned. Preserve recovered data and reports.
  await fs.rm(plain,{force:true}).catch(()=>{});await fs.rm(tars,{recursive:true,force:true}).catch(()=>{});
 }
 if(error||!stopped||!result){
  await jsonFile(join(work,'recovery-report.json'),{...info,status:'failed',phase:stage,stopped,error:!stopped?'PITR_STOP_NOT_VERIFIED':publicError(error),activeERPChanged:false,cutoverPerformed:false});
  fail(!stopped?'PITR_STOP_NOT_VERIFIED':publicError(error));
 }
 if(result.candidate)await fs.rename(join(work,'candidate-pending'),join(work,'candidate'));
 const report={...result,stopped};await jsonFile(join(work,'recovery-report.json'),report);
 return {report,work,list};
}
