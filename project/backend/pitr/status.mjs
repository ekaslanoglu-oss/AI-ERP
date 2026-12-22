// Read-only UI projection. Never returns paths, credentials, raw PG errors or commands.
import control from '../config/active-state.cjs';
import {config,checkOtherPaths,commandFor,verifyWrapper} from './config.mjs';
import {baseMeta,markMeta,evidenceMeta,chainFor,committedBoundary} from './chain.mjs';
import {newestPair} from './operations.mjs';
import {storageHealth} from './final-protection.mjs';
import {freeBytes,readPair,iso} from './storage.mjs';
import {readRun} from './status-record.mjs';
import {localUrl,postgres} from './pg.mjs';

export async function publicStatus(env=process.env,{load=config,pgFactory=postgres,now=Date.now()}={}){
 if(env.PITR_ENABLED!=='true')return {state:'off'};
 let c,active;
 try{
  active=control.resolve(env);c=await load(env.PITR_CONFIG_FILE,{tools:true});
  await checkOtherPaths(c,active);
  const generation=Number(active.ERP_ACTIVATION_GENERATION||0),db=localUrl(active.DATABASE_URL);
  // Only the existing ERP role is used; the separate replication credentials
  // are never required by the HTTP process.
  if(Number(db.PGPORT)!==c.sourcePort||active.DB_SSL==='true')throw Error();
  const live=JSON.parse(await pgFactory(c).sql(db,`SELECT json_build_object('cluster',(SELECT system_identifier::text FROM pg_catalog.pg_control_system()),'mode',current_setting('archive_mode'),'level',current_setting('wal_level'),'standby',pg_is_in_recovery(),'command',(SELECT setting FROM pg_settings WHERE name='archive_command'),'lastArchived',last_archived_time,'lastFailed',last_failed_time) FROM pg_stat_archiver`,{timeout:7000}));
  if(live.cluster!==c.cluster||live.standby!==false)throw Error();
  const disk=await Promise.all(c.roots.map(freeBytes)),capacity=await storageHealth(c);const lastTick=await readRun(c,'tick'),lastOperator=await readRun(c,'operator'),lastProtection=await readRun(c,'protect');
  const b=await newestPair(c,'bases','b',baseMeta),m=await newestPair(c,'marks','m',markMeta),e=await newestPair(c,'evidence','e',evidenceMeta);
  const matching=x=>x&&x.generation===generation&&x.database===db.PGDATABASE;
  const bm=matching(b)&&matching(m)&&m.baseId===b.id;
  let candidate=null;if(bm){chainFor(b,m,c.cluster);candidate={baseId:b.id,markId:m.id,from:b.finishedAt,to:m.at,timeBoundary:m.timeBoundary??'legacy'};}
  let checked=null;
  if(matching(e)){
   // Bind historical evidence to the exact authenticated base & marker.
   const eb=baseMeta(await readPair(c.roots,'bases',e.baseId,c.key,c.cluster),c.cluster);
   const em=markMeta(await readPair(c.roots,'marks',e.markId,c.key,c.cluster),c.cluster);
   const chain=chainFor(eb,em,c.cluster);
   if(e.from!==eb.finishedAt||e.to!==em.at||e.segments!==chain.length||!matching(eb)||!matching(em))throw Error();
   checked={at:e.checkedAt,from:e.from,to:e.to,segments:e.segments,drill:e.actualDrill,target:e.target??null};
  }
  const parsed=v=>Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
  const archived=parsed(live.lastArchived),failed=parsed(live.lastFailed);
  let archiveCommandVerified=false;try{await verifyWrapper(c,'archive');archiveCommandVerified=live.command===commandFor(c,'archive');}catch{}
  const liveOk=archiveCommandVerified&&live.mode==='on'&&['replica','logical'].includes(live.level)&&archived&&Date.parse(archived)<=now&&now-Date.parse(archived)<30*60000&&(!failed||failed<archived)&&disk.every(x=>x>=(c.policy?.warningBytes||2048*1024*1024))&&![capacity.source,capacity.scratch,capacity.offsite].filter(Boolean).some(x=>['warning','critical','unknown'].includes(x.state));
  const tickHealthy=lastTick?.ok===true&&Date.parse(lastTick.at)<=now&&now-Date.parse(lastTick.at)<45*60000;
  const protectionHealthy=!(c.offsite||c.documentSnapshots||c.autoRetention)||lastProtection?.ok===true&&Date.parse(lastProtection.at)<=now&&now-Date.parse(lastProtection.at)<26*3600000;
  const recent=candidate&&candidate.timeBoundary===committedBoundary&&Date.parse(candidate.to)<=now&&now-Date.parse(candidate.to)<45*60000;
  // "observed" is not a green recovery guarantee, even with recent full verification.
  return {state:liveOk&&recent&&tickHealthy&&protectionHealthy?'observed':'warning',archiveMode:live.mode==='on'?'on':'off',archiveCommandVerified,lastArchivedAt:archived,lastFailedAt:failed,lastTick,lastOperator,lastProtection,baseAt:matching(b)?b.finishedAt:null,candidate,checked,minimumFreeBytes:Math.min(...disk),capacity,offsiteConfigured:Boolean(c.offsite),documentSnapshots:Boolean(c.documentSnapshots),autoRetention:Boolean(c.autoRetention),documentsConfigured:Boolean(active.BACKUP_DOCUMENT_DIR)};
 }catch{return {state:'unknown'};}
}
