import dotenv from 'dotenv';
import {fileURLToPath} from 'node:url';
import {supervised} from './modules/backups/managed-bridge.js';
import control from '../config/active-state.cjs';
import {pgOptions} from './modules/backups/service.js';
import {queryRecovery} from './modules/backups/recovery-isolation.js';
dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url))});
try{
 if(process.env.ERP_MANAGED_CHILD==='true'&&!supervised())throw Error('MANAGED_PARENT_REQUIRED');
 if(control.enabled(process.env)){
  const release=control.lock(process.env,'runtime');process.once('exit',()=>{try{release();}catch{console.error('ACTIVATION_RUNTIME_LOCK_REMAINS');}});
  const c=control.resolve(process.env);const pg=pgOptions(c.DATABASE_URL,true);
  if(await queryRecovery(pg,'SELECT system_identifier::text FROM pg_catalog.pg_control_system()')!==c.RECOVERY_SOURCE_CLUSTER_ID)throw Error('ACTIVATION_CLUSTER_MISMATCH');
  const {checkReadiness}=await import('./config/database-sequelize.js');
  const ready=await checkReadiness();if(!ready.connected||!ready.migrationsReady)throw Error('ACTIVATION_DB_NOT_READY');
 }else control.checkDisabled(process.env);
 await import('./server-runtime.js');
}catch(e){console.error('ERP başlatılamadı. Aktif sistem durumu, bakım kilidi ve veritabanını kontrol edin.');process.exit(1);}
