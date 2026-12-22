import dotenv from 'dotenv';
import {fileURLToPath} from 'node:url';
dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url))});
if(process.env.ERP_MANAGED_ACTIVE_RESTORE==='true'&&process.env.ERP_RECOVERY_WORKSPACE!=='true'){
 try{const {runSupervisor}=await import('../src/modules/backups/managed-supervisor.js');await runSupervisor();}
 catch{console.error('Yönetilen ERP başlatılamadı; durum ve yerel kurulum kontrollerini yapın.');process.exitCode=1;}
}else await import('../src/server.js');
