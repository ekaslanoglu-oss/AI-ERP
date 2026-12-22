import * as fs from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {run,environment,freePort} from '../../tools/admasol-recovery/postgres.mjs';
import {binary,commandFor,verifyWrapper} from './config.mjs';
import {fail,safeDb,safeRole,numericId,regular} from './storage.mjs';
export {freePort};
export function localUrl(value,{database}={}){
 let u;try{u=new URL(value);}catch{fail('PITR_OPERATOR_URL');}
 if(!['postgres:','postgresql:'].includes(u.protocol)||!['127.0.0.1','localhost'].includes(u.hostname)||!u.username||!u.password||!/^\/[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(u.pathname)||[...u.searchParams.keys()].some(x=>!['sslmode','channel_binding'].includes(x))||!['disable',null].includes(u.searchParams.get('sslmode'))||!['disable','prefer','require',null].includes(u.searchParams.get('channel_binding')))fail('PITR_LOCAL_ONLY');
 const db=u.pathname.slice(1);if(database&&db!==database)fail('PITR_DATABASE');
 return {...environment(),PGHOST:'127.0.0.1',PGHOSTADDR:'127.0.0.1',PGPORT:u.port||'5432',PGDATABASE:db,PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5',PGOPTIONS:'-c statement_timeout=30000 -c lock_timeout=10000'};
}
export const recoveryClient=(port,database,user,password)=>{
 if(!safeDb(database)||!safeRole(user)||typeof password!=='string'||!password||password.length>512)fail('PITR_RESTORE_LOGIN');
 return {...environment(),PGHOST:'127.0.0.1',PGHOSTADDR:'127.0.0.1',PGPORT:String(port),PGDATABASE:database,PGUSER:user,PGPASSWORD:password,PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5',PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=30000'};
};
export function restorePort(value,blocked=[]){
 const n=Number(value);if(!Number.isSafeInteger(n)||n<1024||n>65535||[3000,5432,5173,55432,4174,4175,17643,...blocked.map(Number)].includes(n))fail('PITR_RESTORE_PORT');return n;
}
export function postgres(c,execute=run){
 const call=(name,args,opts={})=>execute(binary(c,name),args,opts);
 const sql=async(env,statement,{timeout=45000}={})=> (await call('psql',['-X','-w','-qAt','-v','ON_ERROR_STOP=1','-f','-'],{env,input:statement+'\n',timeout})).stdout;
 return {
  call,sql,
  async versions(names){for(const n of names){await regular(binary(c,n));const r=await call(n,['--version']);if(!/\(PostgreSQL\)\s+17(?:\.|\b)/.test(r.stdout))fail('PITR_PG17_REQUIRED');}},
  async identity(dir){const r=await call('pg_controldata',[dir]);const m=/Database system identifier:\s*(\d{10,20})(?:\s|$)/.exec(r.stdout);if(!m||!numericId(m[1]))fail('PITR_IDENTITY');return m[1];},
  async base(env,dir){await call('pg_basebackup',['--no-password','--pgdata='+dir,'--format=tar','--wal-method=stream','--checkpoint=spread','--manifest-checksums=SHA256'],{env:{...env,PGOPTIONS:''},timeout:6*60*60*1000});},
  async verify(dir){await call('pg_verifybackup',[dir],{timeout:6*60*60*1000});},
  async start(dir,log){await call('pg_ctl',['-D',dir,'-l',log,'-w','-t','120','start'],{capture:false,timeout:140000});},
  async running(dir){return (await call('pg_ctl',['-D',dir,'status'],{codes:[0,3],timeout:15000})).code===0;},
  async stop(dir,port){const r=await call('pg_ctl',['-D',dir,'status'],{codes:[0,3],timeout:15000});if(r.code===0){const file=join(dir,'postmaster.pid');await regular(file);const lines=(await fs.readFile(file,'utf8')).split(/\r?\n/);const canon=p=>process.platform==='win32'?resolve(p).toLowerCase():resolve(p);if(!/^[1-9]\d*$/.test(lines[0])||!lines[1]||canon(lines[1])!==canon(dir)||(port!==undefined&&Number(lines[3])!==port))fail('PITR_STOP_SCOPE');await call('pg_ctl',['-D',dir,'-m','fast','-w','-t','90','stop'],{timeout:110000});}return (await call('pg_ctl',['-D',dir,'status'],{codes:[3],timeout:15000})).code===3;}
 };
}
const sourceSql=`SELECT json_build_object(
 'cluster',(SELECT system_identifier::text FROM pg_catalog.pg_control_system()),
 'major',current_setting('server_version_num')::int/10000,
 'standby',pg_is_in_recovery(),
 'archive',current_setting('archive_mode'),
 'walLevel',current_setting('wal_level'),
 'port',current_setting('port')::int,
 'runtime',json_build_object('max_connections',current_setting('max_connections')::int,'max_prepared_transactions',current_setting('max_prepared_transactions')::int,'max_locks_per_transaction',current_setting('max_locks_per_transaction')::int,'max_worker_processes',current_setting('max_worker_processes')::int,'max_wal_senders',current_setting('max_wal_senders')::int,'max_replication_slots',current_setting('max_replication_slots')::int),
 'segmentSize',pg_size_bytes(current_setting('wal_segment_size')),
 'command',current_setting('archive_command'),
 'library',current_setting('archive_library'),
 'timeout',current_setting('archive_timeout'),
 'data',current_setting('data_directory'),
 'timeline',(pg_control_checkpoint()).timeline_id,
 'externalTablespaces',(SELECT count(*) FROM pg_tablespace WHERE spcname NOT IN ('pg_default','pg_global')),
 'at',to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 'lastArchived',last_archived_wal,
 'lastArchivedAt',last_archived_time,
 'lastFailedAt',last_failed_time,
 'failedCount',failed_count,
 'canReplicate',(SELECT rolreplication OR rolsuper FROM pg_roles WHERE rolname=current_user)
 ) FROM pg_stat_archiver`;
export async function source(c,pg,env,{strict=true}={}){
 const s=JSON.parse(await pg.sql(env,sourceSql));
 const canon=p=>process.platform==='win32'?resolve(p).toLowerCase():resolve(p);
 if(s.cluster!==c.cluster||s.major!==17||s.port!==c.sourcePort||s.standby!==false||canon(s.data)!==canon(c.sourceDataDir)||s.segmentSize!==c.segmentSize||s.externalTablespaces!==0)fail('PITR_SOURCE_MISMATCH');
 if(strict){await verifyWrapper(c,'archive');if(s.archive!=='on'||!['replica','logical'].includes(s.walLevel)||s.command!==commandFor(c,'archive')||s.library!==''||!s.canReplicate)fail('PITR_SOURCE_NOT_READY');}
 return s;
}
