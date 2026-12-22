import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readdir} from 'node:fs/promises';
import {HttpError} from '../../core/http-error.js';
const exec=promisify(execFile);
const reject=()=>{throw new HttpError(503,'RECOVERY_ISOLATION_REQUIRED');};
export async function queryRecovery(env,sql){
 const {stdout}=await exec('psql',['-X','--no-password','--no-align','--tuples-only','--set=ON_ERROR_STOP=1','--command',sql],{env:{...env,PGCLIENTENCODING:'UTF8'},encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:1024*1024});
 return stdout.trim();
}
const identitySql='SELECT system_identifier::text FROM pg_catalog.pg_control_system()';
// Host name or database name alone is not isolation. Physical cluster identity is checked at every recovery.
export async function recoveryTarget(config,pgOptions,query=queryRecovery){
 if(config.RECOVERY_ENABLED!=='true'||!/^\d{10,20}$/.test(config.RECOVERY_CLUSTER_ID||'')||!config.RESTORE_LOCAL_URL||!config.RESTORE_DOCUMENT_DIR)reject();
 const env=pgOptions(config.RESTORE_LOCAL_URL,true);
 if(env.PGDATABASE!=='postgres')reject();
 const target=await query(env,identitySql);
 if(target!==config.RECOVERY_CLUSTER_ID)reject();
 let source=config.RECOVERY_SOURCE_CLUSTER_ID;
 if(config.DATABASE_URL){
  const actual=await query(pgOptions(config.DATABASE_URL),identitySql);
  if(source&&source!==actual)reject();
  source=actual;
 }
 if(!/^\d{10,20}$/.test(source||'')||source===target)reject();
 const role=await query(env,`SELECT CASE WHEN rolcreatedb AND NOT (rolsuper OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members WHERE member=pg_roles.oid) THEN 'ok' ELSE 'unsafe' END FROM pg_catalog.pg_roles WHERE rolname=current_user`);
 if(role!=='ok')reject();
 return env;
}
export async function checkRecoveredDatabase(env,target,query=queryRecovery,{allowLocal=false}={}){
 if(!/^erp_check_[a-f0-9]{20}$/.test(target)&&!(allowLocal&&/^[a-zA-Z0-9_]{1,63}$/.test(target)&&!['postgres','template0','template1'].includes(target)))reject();
 const db={...env,PGDATABASE:target};
 const migrations=(await query(db,'SELECT name FROM public."SequelizeMeta" ORDER BY name')).split('\n').filter(Boolean).map(x=>x.trim());
 const expected=(await readdir(new URL('../../../migrations/',import.meta.url))).filter(x=>/^\d{14}-.+\.js$/.test(x)).sort();
 const found=new Set(migrations),wanted=new Set(expected);
 const tables=await query(db,"SELECT count(*)::text FROM information_schema.tables WHERE table_type='BASE TABLE' AND table_schema NOT IN ('pg_catalog','information_schema')");
 if(!/^\d+$/.test(tables)||Number(tables)<1)throw Error('RECOVERY_READBACK_FAILED');
 return {tables:Number(tables),migrationCount:migrations.length,missingMigrations:expected.filter(x=>!found.has(x)).length,unknownMigrations:migrations.filter(x=>!wanted.has(x)).length,compatible:expected.length>0&&migrations.length===expected.length&&expected.every(x=>found.has(x))};
}
