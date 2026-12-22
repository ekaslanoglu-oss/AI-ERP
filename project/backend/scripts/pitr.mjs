// Local IT CLI, opt-in. No automated promotion, source configuration changes,
// deletion, credential output, or existing-directory recovery.
import * as fs from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import control from '../config/active-state.cjs';
import {config,checkOtherPaths,installWrappers,setupSql,commandFor} from '../pitr/config.mjs';
import {localUrl,postgres,source} from '../pitr/pg.mjs';
import {lock,reap,readObject,readPair,fail,idPattern,safeDb,iso} from '../pitr/storage.mjs';
import {baseMeta,markMeta,chainFor,committedBoundary} from '../pitr/chain.mjs';
import {createBase,createMark,scan,evidence,recover,newestPair,publicError} from '../pitr/operations.mjs';
import {publicStatus} from '../pitr/status.mjs';
import {recordRun,readRun} from '../pitr/status-record.mjs';
import {notify,alertConfigured} from '../src/modules/backups/protection.js';
import {storageHealth,exportChain,retentionPlan,publicPlan,applyRetention} from '../pitr/final-protection.mjs';
import {captureDocuments,listDocuments,extractDocuments,archiveOldDocuments} from '../pitr/documents.mjs';
import {candidateExporter} from '../pitr/candidate.mjs';

const backend=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const command=process.argv[2]||'help',args=process.argv.slice(3);
function option(name){const matches=args.filter(x=>x.startsWith('--'+name+'='));if(matches.length>1)fail('PITR_ARGUMENT');return matches[0]?.slice(name.length+3);}
const allowed={
 help:[],inspect:[],reap:['config','scope','confirm'],init:['config','confirm'],plan:['config'],status:['config'],
 capacity:['config'],'documents-list':['config','side'],'documents-capture':['config','confirm'],'documents-extract':['config','id','destination','side','confirm'],offsite:['config','base','mark','confirm'],'retention-preview':['config'],'retention-apply':['config','plan','confirm'],protect:['config'],
 base:['config','confirm'],mark:['config','confirm'],tick:['config'],verify:['config','base','mark'],
 drill:['config','base','mark','target','port','confirm','logical-key','document-dir','document-confirm'],
 restore:['config','base','mark','target','port','side','confirm','logical-key','document-dir','document-confirm'],
 'offline-prepare':['config','side','confirm']
};
function checkArgs(){if(!Object.hasOwn(allowed,command)||args.some(x=>!x.startsWith('--')||!x.includes('=')||![...allowed[command],'operator-env'].includes(x.slice(2,x.indexOf('=')))))fail('PITR_ARGUMENT');for(const n of [...allowed[command],'operator-env'])option(n);}
const confirm=text=>{if(option('confirm')!==text)fail('PITR_EXPLICIT_CONFIRMATION');};
const output=v=>console.log(JSON.stringify(v,null,2));
let observedConfig;
const offline=['restore','offline-prepare'].includes(command)||['documents-list','documents-extract'].includes(command)&&args.some(a=>a.startsWith('--side='));
function loadEnvironment(){
 if(!offline){try{process.loadEnvFile(join(backend,'.env'));}catch(e){if(e.code!=='ENOENT')throw e;}}
 const privateEnv=option('operator-env')||process.env.PITR_OPERATOR_ENV_FILE;if(privateEnv)process.loadEnvFile(privateEnv);
}
function id(value,kind){if(!idPattern.test(value||'')||!value.startsWith(kind+'-'))fail('PITR_ID');return value;}
async function byId(c,category,kind,validate,requested){
 if(!requested){
  if(c.roots.length!==2)fail('PITR_EXPLICIT_BASE_MARK');
  const x=await newestPair(c,category,kind,validate);if(!x)fail('PITR_NO_'+category.toUpperCase());return x;
 }
 id(requested,kind);
 const x=c.roots.length===2?await readPair(c.roots,category,requested,c.key,c.cluster):await readObject(c.roots[0],category,requested+'.meta',c.key,c.cluster);
 const v=validate(x,c.cluster);if(v.id!==requested)fail('PITR_META_ID_MISMATCH');return v;
}
async function selection(c){
 const mark=await byId(c,'marks','m',markMeta,option('mark'));
 const base=await byId(c,'bases','b',baseMeta,option('base')||mark.baseId);
 chainFor(base,mark,c.cluster);return {base,mark};
}
async function current(c){
 const cfg=control.resolve(process.env),env=localUrl(cfg.DATABASE_URL),op=localUrl(process.env.PITR_OPERATOR_URL,{database:'postgres'});
 if(cfg.DB_SSL==='true'||Number(env.PGPORT)!==c.sourcePort||Number(op.PGPORT)!==c.sourcePort||cfg.ERP_RECOVERY_WORKSPACE==='true'||!safeDb(env.PGDATABASE))fail('PITR_SOURCE_MISMATCH');
 await checkOtherPaths(c,cfg);
 return {cfg,env,op,active:{database:env.PGDATABASE,generation:Number(cfg.ERP_ACTIVATION_GENERATION||0),documentsConfigured:Boolean(cfg.BACKUP_DOCUMENT_DIR)}};
}
async function verifyActive(c,pg,ctx){
 if(await pg.sql(ctx.env,'SELECT system_identifier::text FROM pg_catalog.pg_control_system()')!==c.cluster)fail('PITR_ACTIVE_IDENTITY');
 if(!Number.isSafeInteger(ctx.active.generation)||ctx.active.generation<0)fail('PITR_GENERATION');
}
const progress=(done,total)=>{if(process.stdout.isTTY)console.error('WAL:',done+'/'+total);};
const onStage=stage=>console.error('PITR:',stage);
async function main(){
 checkArgs();
 if(command==='help'){console.log('ADMASOL PITR 10.9.1 | inspect, init, plan, status, base, mark, tick, verify, drill, offline-prepare, restore, reap, capacity, offsite, retention-preview, retention-apply, protect, documents-list, documents-capture, documents-extract. PAKET-10.9-FINAL.md');return;}
 loadEnvironment();const file=option('config')||process.env.PITR_CONFIG_FILE;
 if(command==='inspect'){
  // Read-only first contact. Operator credentials may be supplied in a private file.
  const cfg=control.resolve(process.env),env=localUrl(process.env.PITR_OPERATOR_URL||cfg.DATABASE_URL);
  const {run}=await import('../../tools/admasol-recovery/postgres.mjs');
  const r=await run('psql',['-X','-w','-qAt','-v','ON_ERROR_STOP=1','-f','-'],{env,input:`SELECT json_build_object('cluster',(SELECT system_identifier::text FROM pg_catalog.pg_control_system()),'port',current_setting('port')::int,'major',current_setting('server_version_num')::int/10000,'segmentSize',pg_size_bytes(current_setting('wal_segment_size')),'archiveMode',current_setting('archive_mode'),'walLevel',current_setting('wal_level'),'dataDirectory',current_setting('data_directory',true),'standby',pg_is_in_recovery());\n`,timeout:45000});
  output(JSON.parse(r.stdout));return;
 }
 if(command==='status'){output(await publicStatus({...process.env,PITR_CONFIG_FILE:file}));return;}
 const side=option('side')||'mirror';
 if(offline&&!['primary','mirror'].includes(side))fail('PITR_ROOT');
 if(command==='init')confirm('KUME_KAPSAMI_ONAY');
 if(command==='offline-prepare')confirm('AYRI_ORTAM_ONAY');
 if(command==='restore'||command==='drill')confirm('AYRI_ORTAM_ONAY');
 if(command==='base'||command==='mark')confirm('PITR_KAYNAK_ONAY');
 const c=await config(file,{roots:offline?side:'both',scratch:true,tools:true,init:command==='init'});
 observedConfig=c;const pg=postgres(c);
 if(command==='documents-list'){output(await listDocuments(c));return;}
 if(command==='documents-extract'){
  confirm('PITR_BELGE_AYRI_ORTAM_ONAY');
  const existing=offline?await fs.readFile(join(backend,'.env'),'utf8').then(parseEnv).catch(()=>({})):process.env;
  const paths=['BACKUP_DOCUMENT_DIR','ACTIVATION_DOCUMENT_ROOT','BACKUP_DIR','BACKUP_MIRROR_DIR','BACKUP_OFFSITE_DIR','RESTORE_DOCUMENT_DIR'].map(k=>existing[k]);
  const perform=()=>lock(c.scratch,async()=>output(await extractDocuments(c,option('id'),option('destination'),paths)));
  if(offline)await perform();else await lock(c.primary,perform);return;
 }
 if(command==='documents-capture'){
  confirm('PITR_BELGE_KOPYA_ONAY');if(process.env.PITR_ENABLED!=='true')fail('PITR_NOT_ENABLED');
  let release;try{if(control.enabled(process.env))release=control.lock(process.env,'operation');const ctx=await current(c);await verifyActive(c,pg,ctx);await lock(c.primary,()=>lock(c.scratch,async()=>output(await captureDocuments(c,ctx.cfg.BACKUP_DOCUMENT_DIR,ctx.active))));}finally{release?.();}return;
 }
 if(command==='capacity'){output(await storageHealth(c));return;}
 if(command==='offsite'){confirm('PITR_UZAK_KOPYA_ONAY');await lock(c.primary,async()=>{const {base,mark}=await selection(c);output(await exportChain(c,base,mark,{progress}));});return;}
 if(['retention-preview','retention-apply','protect'].includes(command)){
  if(command==='retention-apply')confirm('PITR_SAKLAMA_ONAY');
  if(command!=='retention-preview'&&process.env.PITR_ENABLED!=='true')fail('PITR_NOT_ENABLED');
  let release;
  try{
   if(control.enabled(process.env))release=control.lock(process.env,'operation');
   const ctx=await current(c);await verifyActive(c,pg,ctx);
   await lock(c.primary,()=>lock(c.scratch,async()=>{
    if(command==='protect'){
     if(c.offsite){const {base,mark}=await selection(c);if(base.generation!==ctx.active.generation||base.database!==ctx.active.database)fail('PITR_FRESH_BASE_REQUIRED');output({offsite:await exportChain(c,base,mark,{progress})});}
     if(c.documentSnapshots)output({documents:await captureDocuments(c,ctx.cfg.BACKUP_DOCUMENT_DIR,ctx.active)});
     output({capacity:await storageHealth(c)});
     if(!c.autoRetention)return;
     if(c.documentSnapshots)output({documentRetention:await archiveOldDocuments(c)});
    }
    const plan=await retentionPlan(c,{active:ctx.active});
    if(command==='retention-preview'){output(publicPlan(plan));return;}
    if(command==='retention-apply'&&(!option('plan')||option('plan')!==plan.planId))fail('PITR_RETENTION_PLAN_CHANGED');
    if(plan.state==='nothing-eligible'||command==='protect'&&!plan.ready){output(publicPlan(plan));return;}
    output(await applyRetention(c,plan,{progress}));
   }));
  }finally{release?.();}
  return;
 }
 if(command==='reap'){confirm('PITR_KILIT_KONTROL');const scope=option('scope');if(!['primary','scratch'].includes(scope))fail('PITR_ARGUMENT');output({retired:await reap(c[scope]),scope});return;}
 if(command==='offline-prepare'){await installWrappers(c);output({prepared:true,side,sourceUntouched:true});return;}
 if(command==='init'){
  const ctx=await current(c);await verifyActive(c,pg,ctx);await source(c,pg,ctx.op,{strict:false});await installWrappers(c);
  output({initialized:true,sourceUntouched:true,next:'plan'});return;
 }
 if(command==='plan'){
  const ctx=await current(c);await verifyActive(c,pg,ctx);const s=await source(c,pg,ctx.op,{strict:false});
  if(s.archive==='always'||s.library||s.command&&!['(disabled)',commandFor(c,'archive')].includes(s.command))fail('PITR_EXISTING_ARCHIVER_REVIEW');
  console.log(setupSql(c,s));console.log('-- Uygulama yapmadı. Yetkili PostgreSQL yöneticisi bakım penceresinde uygular.');return;
 }
 if(command==='restore'||command==='drill'){
  const {base,mark}=await selection(c);
  if(!iso(option('target')))fail('PITR_UTC_REQUIRED');
  let exporter=null;
  if(option('logical-key')||option('document-dir')||option('document-confirm')){
   if(!option('logical-key'))fail('PITR_CANDIDATE_KEY_REQUIRED');
   await pg.versions(['pg_dump']);
   // If an active .env is available, historical document staging must not
   // overlap any configured ERP paths. Offline operation still requires
   // explicit operator confirmation of historical document provenance.
   const existing=offline?await fs.readFile(join(backend,'.env'),'utf8').then(parseEnv).catch(()=>({})):process.env;
   const livePaths=['BACKUP_DOCUMENT_DIR','ACTIVATION_DOCUMENT_ROOT','BACKUP_DIR','BACKUP_MIRROR_DIR','BACKUP_OFFSITE_DIR','RESTORE_DOCUMENT_DIR'].map(k=>existing[k]);
   exporter=await candidateExporter(c,{keyFile:option('logical-key'),docDir:option('document-dir'),confirm:option('document-confirm'),livePaths});
  }
  const perform=async()=>{
   const list=command==='drill'?await scan(c,base,mark,c.roots,{progress}):null;
   const r=await recover(c,pg,base,mark,{side,target:option('target'),port:option('port'),user:process.env.PITR_RESTORE_USER,password:process.env.PITR_RESTORE_PASSWORD,exportCandidate:exporter,progress,onStage});
   if(list)await evidence(c,base,mark,list,r.report);
   output({...r.report,work:r.work});
  };
  // Scratch operation lock also guards the standalone/offline path.
  if(command==='drill')await lock(c.primary,()=>lock(c.scratch,perform));else await lock(c.scratch,perform);return;
 }
 if(command==='verify'){
  await lock(c.primary,async()=>{const {base,mark}=await selection(c),list=await scan(c,base,mark,c.roots,{progress});output(await evidence(c,base,mark,list));});return;
 }
 if(process.env.PITR_ENABLED!=='true')fail('PITR_NOT_ENABLED');
 // Bind live base and marker to a single active ERP generation; the existing
 // operation lock serializes against cutovers and scheduled logical backups.
 let release;
 try{
  if(control.enabled(process.env))release=control.lock(process.env,'operation');
  const ctx=await current(c);await verifyActive(c,pg,ctx);const s=await source(c,pg,ctx.op);
  await lock(c.primary,async()=>{
   let b=await newestPair(c,'bases','b',baseMeta);
   const currentBase=b&&b.generation===ctx.active.generation&&b.database===ctx.active.database&&b.documentsConfigured===ctx.active.documentsConfigured&&b.timeline===s.timeline;
   if(command==='base'||command==='tick'&&(!currentBase||Date.parse(b.finishedAt)>Date.parse(s.at)||Date.parse(s.at)-Date.parse(b.finishedAt)>=24*3600000)){
    b=await createBase(c,pg,ctx.op,ctx.active,{onStage});output({base:b});
    if(command==='base')return;
   }else if(!currentBase)fail('PITR_FRESH_BASE_REQUIRED');
   const old=await newestPair(c,'marks','m',markMeta);
   if(command==='tick'&&old?.baseId===b.id&&old.timeBoundary===committedBoundary&&Date.parse(old.at)<=Date.parse(s.at)&&Date.parse(s.at)-Date.parse(old.at)<15*60000){output({status:'recent-marker',baseId:b.id,markId:old.id});return;}
   const mark=await createMark(c,pg,ctx.op,ctx.active,b,{onStage});output({mark,notice:'Son WAL iki kopyada doğrulandı. Tam zincir için verify; gerçek kurtarma için drill.'});
  });
 }finally{release?.();}
}
try{await main();if(observedConfig&&!offline)await recordRun(observedConfig,command,true);}catch(e){
 const code=publicError(e);if(observedConfig&&!offline){
  const scheduled=['tick','protect'].includes(command),previous=scheduled?await readRun(observedConfig,command).catch(()=>null):null;
  await recordRun(observedConfig,command,false,code).catch(()=>{});
  if(scheduled&&code!=='PITR_BUSY'&&(!previous||previous.ok||previous.error!==code||Date.now()-Date.parse(previous.at)>3600000)){
   try{const cfg=control.resolve(process.env);if(alertConfigured(cfg))await notify(cfg,'backup.failed');}catch{console.error('PITR hata bildirimi doğrulanmadı.');}
  }
 }
 console.error(code,'— işlem başarısı doğrulanmadı. Kılavuzdaki kontrol adımlarını uygulayın.');process.exitCode=1;
}
