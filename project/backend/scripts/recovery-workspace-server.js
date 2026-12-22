// Only launched by the recovery manager. No .env, no normal startup workers, loopback only.
import express from 'express';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {pgOptions} from '../src/modules/backups/service.js';
import {queryRecovery,checkRecoveredDatabase} from '../src/modules/backups/recovery-isolation.js';
let server,db,stopping=false;
async function stop(){if(stopping)return;stopping=true;const deadline=setTimeout(()=>process.exit(1),10000);deadline.unref();if(server){await new Promise(r=>{server.close(r);server.closeIdleConnections?.();});}await db?.close();process.exit(0);}
process.on('disconnect',()=>void stop());process.on('message',m=>{if(m==='stop')void stop();});process.on('SIGTERM',()=>void stop());
try{
 if(!process.connected||process.env.ERP_RECOVERY_WORKSPACE!=='true'||process.env.NODE_ENV!=='development'||process.env.MAIL_ENABLED!=='false'||process.env.OUTBOX_RUNNER!=='off'||process.env.RECOVERY_ENABLED!=='false')throw Error('REFUSED');
 const port=Number(process.env.PORT),origin='http://127.0.0.1:'+port;
 if(!Number.isInteger(port)||port<1024||port>65535||process.env.CLIENT_URL!==origin)throw Error('REFUSED');
 const env=pgOptions(process.env.DATABASE_URL,true),target=env.PGDATABASE;
 if(!/^erp_check_[a-f0-9]{20}$/.test(target)||!/^\d{10,20}$/.test(process.env.RECOVERY_WORKSPACE_CLUSTER||''))throw Error('REFUSED');
 const maintenance={...env,PGDATABASE:'postgres'};
 if(await queryRecovery(maintenance,'SELECT system_identifier::text FROM pg_catalog.pg_control_system()')!==process.env.RECOVERY_WORKSPACE_CLUSTER)throw Error('REFUSED');
 if(await queryRecovery(maintenance,`SELECT CASE WHEN rolcreatedb AND NOT (rolsuper OR rolcreaterole OR rolreplication OR rolbypassrls) AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members WHERE member=pg_roles.oid) THEN 'ok' ELSE 'unsafe' END FROM pg_catalog.pg_roles WHERE rolname=current_user`)!=='ok')throw Error('REFUSED');
 if(await queryRecovery(maintenance,`SELECT CASE WHEN datdba=(SELECT oid FROM pg_roles WHERE rolname=current_user) AND datallowconn AND NOT datistemplate THEN 'ok' ELSE 'unsafe' END FROM pg_database WHERE datname='${target}'`)!=='ok')throw Error('REFUSED');
 if(!(await checkRecoveredDatabase(env,target)).compatible)throw Error('REFUSED');
 const root=fileURLToPath(new URL('../../frontend/dist/',import.meta.url));
 const html=await readFile(root+'index.html','utf8');
 if(!html.includes('</head>')||!html.includes('name="erp-recovery-build" content="10.3"'))throw Error('BUILD_REQUIRED');
 const {app}=await import('../src/app.js');
 const {sequelize,checkReadiness}=await import('../src/config/database-sequelize.js');db=sequelize;
 if(!(await checkReadiness()).migrationsReady)throw Error('NOT_READY');
 const outer=express();outer.disable('x-powered-by');
 outer.use((req,res,next)=>{
  // Stop DNS rebinding and other origins before routing. All UI and API requests are same-origin.
  if(req.get('host')!=='127.0.0.1:'+port||(req.get('origin')&&req.get('origin')!==origin))return res.sendStatus(403);
  res.set('Cache-Control','no-store');res.set('Referrer-Policy','no-referrer');res.set('X-Frame-Options','DENY');res.set('X-Content-Type-Options','nosniff');
  res.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");next();
 });
 // Never expose original vault, recovery manager, or quote outbound mail from the workspace.
 outer.use('/api/v1/backups',(_q,r)=>r.status(403).json({error:'RECOVERY_WORKSPACE_RESTRICTED'}));
 outer.use((req,res,next)=>{if(/^\/api\/v1\/.*(?:email|mail|failed-deliveries)(?:\/|$)/i.test(req.path))return res.status(403).json({error:'RECOVERY_WORKSPACE_RESTRICTED'});next();});
 outer.use((req,res,next)=>req.path.startsWith('/api/')?app(req,res,next):next());
 outer.get(['/','/index.html',/^\/erp(?:\/[A-Za-z0-9_%:-]+){0,2}\/?$/],(_req,res)=>res.type('html').send(html.replace('</head>','<meta name="erp-recovery-workspace" content="true"></head>')));
 outer.use(express.static(root,{index:false,redirect:false,dotfiles:'deny'}));
 outer.use((_q,r)=>r.sendStatus(404));
 server=outer.listen(port,'127.0.0.1');await new Promise((ok,no)=>{server.once('listening',ok);server.once('error',no);});
 process.send('ready');
}catch{process.send?.('failed');await db?.close().catch(()=>{});process.exit(1);}
