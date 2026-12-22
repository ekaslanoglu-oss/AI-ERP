// Readiness check only; no listener, no migration, no outbox, no outbound email.
let db;
try{
 if(process.env.ERP_RECOVERY_WORKSPACE!=='true'||process.env.MAIL_ENABLED!=='false'||process.env.OUTBOX_RUNNER!=='off')throw Error('PROBE_REFUSED');
 const d=await import('../src/config/database-sequelize.js');db=d.sequelize;
 await import('../src/app.js');
 const r=await d.checkReadiness();if(!r.connected||!r.migrationsReady)throw Error('PROBE_NOT_READY');
 await db.close();process.exitCode=0;
}catch{await db?.close().catch(()=>{});process.exitCode=1;}
