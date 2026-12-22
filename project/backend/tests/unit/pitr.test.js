import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {Readable} from 'node:stream';
import {putBoth,unseal,aad,privateKey,readPair,putObject,equalDigest,lock,regular} from '../../pitr/storage.mjs';
import {pack,unpack,untar,extractBase} from '../../pitr/pack.mjs';
import {segments,chainFor,targetFor,rangeFromManifest,baseMeta,markMeta} from '../../pitr/chain.mjs';
import {archive,restoreWal} from '../../pitr/hook.mjs';
import {scan,recover,recoveryConfiguration,createMark,commitTimeBoundary} from '../../pitr/operations.mjs';
import {localUrl,restorePort} from '../../pitr/pg.mjs';
import {config,installWrappers,commandFor} from '../../pitr/config.mjs';
import {publicStatus} from '../../pitr/status.mjs';
const cluster='7709914629972107404',segSize=1048576;
const runtime={max_connections:100,max_prepared_transactions:0,max_locks_per_transaction:64,max_worker_processes:8,max_wal_senders:10,max_replication_slots:10};
const at='2026-12-20T12:00:00.000Z',to='2026-12-20T12:05:00.000Z',target='2026-12-20T12:02:30.000Z';
const bid='b-1760000000000-aaaaaaaaaaaaaaaa',mid='m-1760000000001-bbbbbbbbbbbbbbbb';
function metas(hash={bytes:10,sha256:'c'.repeat(64)}){
 const common={version:1,cluster,generation:4,database:'erp_local',documentsConfigured:true,segmentSize:segSize,timeline:1,runtime};
 return {base:{...common,id:bid,major:17,startLsn:'0/100000',endLsn:'0/180000',startedAt:'2026-12-20T11:59:00.000Z',finishedAt:at,pack:hash},
 mark:{...common,id:mid,baseId:bid,point:'admasol_'+mid.replaceAll('-','_'),at:to,lsn:'0/280000',segment:'000000010000000000000002'}};
}
async function fixture(t){
 const root=await fs.mkdtemp(join(tmpdir(),'admasol-pitr-unit-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const primary=join(root,'primary'),mirror=join(root,'mirror'),scratch=join(root,'scratch'),sourceDataDir=join(root,'source'),pgBin=join(root,'bin'),keyFile=join(root,'secret'),file=join(root,'pitr.json');
 for(const dir of [primary,mirror,scratch,sourceDataDir,pgBin])await fs.mkdir(dir);
 await fs.mkdir(join(sourceDataDir,'pg_wal'));await fs.writeFile(keyFile,'ab'.repeat(32));
 await fs.writeFile(file,JSON.stringify({version:1,systemIdentifier:cluster,segmentSize:segSize,sourcePort:5432,clusterScopeAccepted:true,primaryDir:primary,mirrorDir:mirror,scratchDir:scratch,sourceDataDir,keyFile,pgBin}));
 const c=await config(file,{init:true,scratch:true,tools:true});await installWrappers(c);return {root,c};
}
const cap=8*1048576;
test('Encrypted compressed archive: both copies, no plaintext, duplicate idempotent, conflict refuses overwrite',async t=>{
 const {c}=await fixture(t),name='one.pwal',input=Buffer.from('secret-business-data'.repeat(10000));
 const a=await putBoth(c.roots,'wal',name,input,c.key,cluster,{limit:cap}),b=await putBoth(c.roots,'wal',name,input,c.key,cluster,{limit:cap});
 assert.deepEqual(a,b);
 for(const root of c.roots){
  const p=join(root,'wal',name);assert.ok(!(await fs.readFile(p)).includes('secret-business-data'));
  assert.deepEqual((await unseal(p,c.key,aad(cluster,'wal',name),{capture:true,limit:cap})).data,input);
 }
 await assert.rejects(putBoth(c.roots,'wal',name,Buffer.from('other'),c.key,cluster,{limit:cap}),/PITR_ARCHIVE_CONFLICT/);
 assert.equal((await unseal(join(c.primary,'wal',name),c.key,aad(cluster,'wal',name),{limit:cap})).sha256,a.sha256);
});
test('Cipher tamper, wrong key, name substitution, cluster substitution, decompression limit fail closed',async t=>{
 const {c}=await fixture(t),name='one.pwal',p=join(c.primary,'wal',name);
 await putBoth(c.roots,'wal',name,Buffer.alloc(65536,42),c.key,cluster,{limit:cap});
 for(const [key,ad,limit] of [[randomBytes(32),aad(cluster,'wal',name),cap],[c.key,aad(cluster,'wal','two.pwal'),cap],[c.key,aad('7720276129160239660','wal',name),cap],[c.key,aad(cluster,'wal',name),100]])await assert.rejects(unseal(p,key,ad,{limit}));
 const bytes=await fs.readFile(p);bytes[bytes.length-1]^=7;await fs.writeFile(p,bytes);
 const out=join(c.scratch,'plaintext');
 await assert.rejects(unseal(p,c.key,aad(cluster,'wal',name),{output:out,limit:cap}));await assert.rejects(fs.stat(out),{code:'ENOENT'});
});
test('Mirror failure never acknowledges and retry repairs missing copy without overwrite',async t=>{
 const {c}=await fixture(t),name='one.pwal',body=Buffer.from('hello');
 await fs.rename(join(c.mirror,'wal'),join(c.mirror,'wal-down'));
 await assert.rejects(putBoth(c.roots,'wal',name,body,c.key,cluster));
 assert.equal((await unseal(join(c.primary,'wal',name),c.key,aad(cluster,'wal',name))).bytes,5);
 await fs.rename(join(c.mirror,'wal-down'),join(c.mirror,'wal'));
 await putBoth(c.roots,'wal',name,body,c.key,cluster);
 assert.equal((await unseal(join(c.mirror,'wal',name),c.key,aad(cluster,'wal',name))).bytes,5);
});
test('Meta commit needs authenticated pair; config rejects overlap, symlink, unsafe paths',async t=>{
 const {root,c}=await fixture(t);
 await putObject(c.roots,'marks',mid+'.meta',{safe:true},c.key,cluster);
 assert.deepEqual(await readPair(c.roots,'marks',mid,c.key,cluster),{safe:true});
 await fs.unlink(join(c.mirror,'marks',mid+'.meta'));await assert.rejects(readPair(c.roots,'marks',mid,c.key,cluster));
 const x=JSON.parse(await fs.readFile(c.file));x.mirrorDir=x.primaryDir;await fs.writeFile(c.file,JSON.stringify(x));
 await assert.rejects(config(c.file),/PITR_PATH_OVERLAP/);
 const link=join(root,'linked');try{await fs.symlink(c.keyFile,link);await assert.rejects(privateKey(link));}catch(e){if(!['EPERM','EACCES'].includes(e.code))throw e;}
});
test('Pack round trip keeps empty directories, rejects links, no overwrite of existing destination',async t=>{
 const {root,c}=await fixture(t),s=join(root,'tree'),dest=join(root,'dest'),p=join(c.scratch,'plain.pack');
 await fs.mkdir(s);await fs.mkdir(join(s,'empty'));await fs.writeFile(join(s,'file'),Buffer.from('a'.repeat(140000)));
 await fs.writeFile(p,Buffer.concat(await Array.fromAsync(pack(s))));
 await unpack(p,dest);assert.equal(await fs.readFile(join(dest,'file'),'utf8'),'a'.repeat(140000));assert.ok((await fs.stat(join(dest,'empty'))).isDirectory());
 await assert.rejects(unpack(p,dest),{code:'EEXIST'});
 try{await fs.symlink(join(root,'secret'),join(s,'symlink'));await assert.rejects(Array.fromAsync(pack(s)));}catch(e){if(!['EPERM','EACCES'].includes(e.code))throw e;}
});
function tar(entries){
 const all=[];const write=(b,at,len,s)=>b.write(s,at,len,'ascii');
 for(const {name,data='',type='0'} of entries){
  const d=Buffer.from(data),h=Buffer.alloc(512);write(h,0,100,name);write(h,100,8,'0000600');write(h,108,8,'0000000');write(h,116,8,'0000000');write(h,124,12,d.length.toString(8).padStart(11,'0'));write(h,136,12,'00000000000');h.fill(32,148,156);write(h,156,1,type);write(h,257,6,'ustar');const sum=h.reduce((a,b)=>a+b,0);write(h,148,8,sum.toString(8).padStart(6,'0')+'\0 ');all.push(h,d,Buffer.alloc((512-d.length%512)%512));
 }
 all.push(Buffer.alloc(1024));return Buffer.concat(all);
}
test('PG tar extraction preserves only regular files, rejects traversal, symlink and external tablespaces',async t=>{
 const {root}=await fixture(t);
 const file=join(root,'x.tar'),dest=join(root,'tree');await fs.mkdir(dest);
 await fs.writeFile(file,tar([{name:'empty/',type:'5'},{name:'a/file',data:'data'}]));
 await untar(file,dest);assert.equal(await fs.readFile(join(dest,'a','file'),'utf8'),'data');
 for(const e of [{name:'../bad',data:'x'},{name:'link',type:'2'},{name:'C:/bad',data:'x'}]){
  await fs.writeFile(file,tar([e]));await assert.rejects(untar(file,dest));
 }
 const tars=join(root,'tars');await fs.mkdir(tars);for(const name of ['base.tar','pg_wal.tar','backup_manifest','16389.tar'])await fs.writeFile(join(tars,name),'x');
 await assert.rejects(extractBase(tars,join(root,'new')),/PITR_TABLESPACE_UNSUPPORTED/);
});
test('PG17 tar permits one leading dot slash, rejects dot escape and canonical aliases',async t=>{
 const {root}=await fixture(t),file=join(root,'pg17.tar'),dest=join(root,'pg17');await fs.mkdir(dest);
 await fs.writeFile(file,tar([{name:'pg_wal/',type:'5'},{name:'./pg_wal/archive_status',type:'5'},{name:'./pg_wal/archive_status/test.done'}]));
 await untar(file,dest);
 assert.ok((await fs.stat(join(dest,'pg_wal','archive_status'))).isDirectory());
 assert.equal((await fs.stat(join(dest,'pg_wal','archive_status','test.done'))).size,0);
 for(const name of ['./../escape','././escape','./C:/escape','.//escape','./a/../escape','./NUL','./','./a/./escape']){
  await fs.writeFile(file,tar([{name,data:'x'}]));
  await assert.rejects(untar(file,dest),/PITR_PACK_PATH/);
 }
 await fs.writeFile(file,tar([{name:'./alias/',type:'5'},{name:'alias/',type:'5'}]));
 await assert.rejects(untar(file,dest),/PITR_TAR_ENTRY/);
 await fs.writeFile(file,tar([{name:'./link',type:'2'}]));
 await assert.rejects(untar(file,dest),/PITR_TAR_LINK_OR_UNSUPPORTED/);
});
test('WAL segment arithmetic includes rollover, target bounds, generation and timeline safety',()=>{
 assert.deepEqual(segments(1,16*1048576,'0/FF000000','1/01000000'),['0000000100000000000000FF','000000010000000100000000']);
 const {base,mark}=metas();
 assert.equal(chainFor(base,mark,cluster).length,2);assert.equal(targetFor(base,mark,target),target);
 for(const value of [at,to,'2026-12-20T15:02:30+03:00','bad'])assert.throws(()=>targetFor(base,mark,value));
 for(const modified of [{...mark,generation:5},{...mark,database:'erp_live_other'},{...mark,timeline:2},{...mark,segment:'000000010000000000000003'}])assert.throws(()=>chainFor(base,modified,cluster));
 assert.throws(()=>rangeFromManifest({'WAL-Ranges':[{},{}]}));
});
test('Archive hook checks actual source and acknowledges both copies; recovery hook restricted to fresh job and verified range',async t=>{
 const {c}=await fixture(t),name='000000010000000000000001',file=join(c.sourceDataDir,'pg_wal',name);
 const wal=Buffer.alloc(segSize,17);await fs.writeFile(file,wal);
 const pg={identity:async()=>cluster};
 await assert.rejects(archive(c,'pg_wal/'+name,name,{cwd:c.scratch,pg}),/PITR_ARCHIVE_SOURCE/);
 await assert.rejects(archive(c,'pg_wal/'+name,name,{cwd:c.sourceDataDir,pg:{identity:async()=> '7720276129160239660'}}),/PITR_ARCHIVE_SOURCE/);
 await archive(c,'pg_wal/'+name,name,{cwd:c.sourceDataDir,pg});
 const id=randomUUID(),work=join(c.scratch,'restore-'+id),data=join(work,'data');await fs.mkdir(join(data,'pg_wal'),{recursive:true});
 await fs.writeFile(join(work,'restore-job.json'),JSON.stringify({version:1,id,data,cluster,side:'mirror',first:name,last:name}));
 const out=join(data,'pg_wal','RECOVERYXLOG');
 await restoreWal(c,'mirror','pg_wal/RECOVERYXLOG',name,{cwd:data});assert.deepEqual(await fs.readFile(out),wal);
 await assert.rejects(restoreWal(c,'mirror','../../victim',name,{cwd:data}),/PITR_WAL_PATH/);
 await assert.rejects(restoreWal(c,'mirror','pg_wal/RECOVERYXLOG','000000010000000000000002',{cwd:data}),/PITR_WAL_NOT_FOUND/);
 const p=join(c.mirror,'wal',name+'.pwal'),b=await fs.readFile(p);b[b.length-1]^=1;await fs.writeFile(p,b);
 await assert.rejects(restoreWal(c,'mirror','pg_wal/RECOVERYXLOG',name,{cwd:data}));assert.deepEqual(await fs.readFile(out),wal);
 assert.match(await fs.readFile(join(work,'wal-errors.log'),'utf8'),/WAL_READ_FAILED/);
});
async function prepared(t){
 const {c,root}=await fixture(t),tars=join(root,'tars');await fs.mkdir(tars);
 await fs.writeFile(join(tars,'base.tar'),tar([{name:'PG_VERSION',data:'17\n'},{name:'pg_wal/',type:'5'},{name:'postgresql.conf',data:'shared_preload_libraries = dangerous\n'},{name:'postgresql.auto.conf',data:'data_directory=bad\n'}]));
 await fs.writeFile(join(tars,'pg_wal.tar'),tar([{name:'000000010000000000000001',data:'simulated'}]));
 await fs.writeFile(join(tars,'backup_manifest'),'{}');
 const packed=await putBoth(c.roots,'bases',bid+'.pbase',Readable.from(pack(tars)),c.key,cluster),{base,mark}=metas(packed);
 for(const name of chainFor(base,mark,cluster))await putBoth(c.roots,'wal',name+'.pwal',Buffer.alloc(segSize,36),c.key,cluster,{limit:segSize});
 return {c,root,base,mark};
}
test('Chain checks all required segments of both copies and denies gap or corrupt mirrored base',async t=>{
 const {c,base,mark}=await prepared(t);assert.equal((await scan(c,base,mark)).length,2);
 await fs.unlink(join(c.mirror,'wal',mark.segment+'.pwal'));await assert.rejects(scan(c,base,mark));
 assert.equal((await scan(c,base,mark,[c.primary])).length,2);
});
async function availablePort(){const s=createServer();await new Promise(ok=>s.listen(0,'127.0.0.1',ok));const n=s.address().port;await new Promise(ok=>s.close(ok));return n;}
function fakePg({paused=true,proof=true,stop=true}={}){
 const calls=[];
 return {calls,versions:async()=>{},verify:async()=>{calls.push('verify');},identity:async()=>cluster,start:async(dir,log)=>{calls.push('start');const conf=await fs.readFile(join(dir,'postgresql.conf'),'utf8');assert.match(conf,/archive_mode = off/);assert.match(conf,/recovery_target_action = 'pause'/);assert.ok(!conf.includes('dangerous'));assert.equal(await fs.readFile(join(dir,'postgresql.auto.conf'),'utf8'),'# intentionally empty\n');await fs.writeFile(log,proof?'recovery stopping before commit of transaction 123\npausing at the end of recovery\n':'server ready');},running:async()=>true,sql:async(_env,s)=>s.includes('pg_is_in_recovery')?JSON.stringify({inRecovery:true,readOnly:'on',pause:paused?'paused':'not paused',db:'erp_local',role:'reader',cluster,port:Number(_env.PGPORT),lastReplayAt:at}):JSON.stringify({tables:92,migrations:53,customers:2,quotes:5}),stop:async()=>{calls.push('stop');return stop;}};
}
test('Recover starts only a new directory, validates paused target + business readback, stops before success',async t=>{
 const {c,base,mark}=await prepared(t),pg=fakePg(),port=await availablePort();
 const r=await recover(c,pg,base,mark,{side:'mirror',target,port,user:'reader',password:'private'});
 assert.deepEqual(pg.calls,['verify','start','stop']);
 assert.equal(r.report.status,'restored');assert.equal(r.report.stopped,true);assert.equal(r.report.activeERPChanged,false);assert.equal(r.report.documentsRecovered,false);assert.equal(r.report.counts.customers,2);
 assert.ok(!(await fs.readFile(join(r.work,'recovery-report.json'),'utf8')).includes('private'));
});
test('Read-only connection alone is not proof; failed stop cannot report success',async t=>{
 const {c,base,mark}=await prepared(t),port=await availablePort();
 await assert.rejects(recover(c,fakePg({proof:false}),base,mark,{side:'mirror',target,port,user:'reader',password:'private'}),/PITR_TARGET_NOT_PROVEN/);
 await assert.rejects(recover(c,fakePg({stop:false}),base,mark,{side:'mirror',target,port,user:'reader',password:'private'}),/PITR_STOP_NOT_VERIFIED/);
 for(const d of await fs.readdir(c.scratch)){const r=JSON.parse(await fs.readFile(join(c.scratch,d,'recovery-report.json')));assert.equal(r.status,'failed');}
});
test('Local-only connection, explicit UTC, reserved ports, isolated restore config and disabled UI',async t=>{
 const {c,base,mark}=await prepared(t);
 assert.throws(()=>localUrl('postgres://test:pw@evil.com/postgres'));
 assert.throws(()=>localUrl('postgres://test:pw@localhost/postgres?host=evil'));
 assert.throws(()=>restorePort(5432));assert.throws(()=>restorePort(55490,[55490]));
 const conf=recoveryConfiguration(c,base,mark,55434,target,'mirror');assert.match(conf,/listen_addresses = '127.0.0.1'/);assert.match(conf,/recovery_target_timeline = 'current'/);
 assert.deepEqual(await publicStatus({PITR_ENABLED:'false'}),{state:'off'});
 assert.deepEqual(await publicStatus({PITR_ENABLED:'true'}),{state:'unknown'});
});
test('PG17 recovery target uses an explicit numeric UTC offset instead of Z, preserving milliseconds',async t=>{
 const {c,base,mark}=await prepared(t), instant='2026-12-20T12:02:30.658Z';
 const conf=recoveryConfiguration(c,base,mark,55434,instant,'mirror');
 const m=conf.match(/^recovery_target_time = '([^']+)'$/m);
 assert.equal(m?.[1],'2026-12-20 12:02:30.658+00:00');
 assert.equal(new Date(m[1].replace(' ','T')).toISOString(),instant);
 assert.throws(()=>recoveryConfiguration(c,base,mark,55434,'2026-12-20T15:02:30.658+03:00','mirror'));
});
test('Concurrent maintenance is exclusive and stale lock not automatically reaped',async t=>{
 const {c}=await fixture(t);
 let release;const a=lock(c.primary,()=>new Promise(r=>{release=r;}));
 while(!release)await new Promise(r=>setTimeout(r,1));
 await assert.rejects(lock(c.primary,async()=>{}),/PITR_BUSY/);release();await a;
 await lock(c.primary,async()=>{});
});

test('PITR target timestamp stays authenticated in both .erp archive readers; inconsistent document claim refused',async()=>{
 const {bundle,inspect}=await import('../../src/modules/backups/bundle.js');
 const offline=await import('../../../tools/admasol-recovery/bundle.mjs');
 const meta={format:2,startedAt:'2026-12-21T00:00:00.000Z',release:'10.8',applicationVersion:'0.3.0',includesDocuments:false,pointInTime:{targetAt:target,documents:'not-configured'}};
 const bytes=Buffer.concat(await Array.fromAsync(bundle(null,meta)(Readable.from([Buffer.from('PGDMP-test')]))));
 for(const read of [inspect,offline.inspect]){
  const r=await read([Readable.from([bytes])],undefined,{details:true});assert.deepEqual(r.metadata.pointInTime,meta.pointInTime);
 }
 await assert.rejects(Array.fromAsync(bundle(null,{...meta,pointInTime:{targetAt:target,documents:'operator-confirmed'}})(Readable.from([Buffer.from('PGDMP-test')]))));
});

test('Idle heartbeat commits on postgres only, before the restore point; old marks remain readable',async t=>{
 const {c}=await fixture(t),{base,mark:legacy}=metas();
 assert.equal(markMeta(legacy,cluster).timeBoundary,undefined);
 assert.throws(()=>markMeta({...legacy,timeBoundary:'invented'},cluster),/PITR_MARK_META/);
 const seg='000000010000000000000002';
 await putBoth(c.roots,'wal',seg+'.pwal',Buffer.alloc(segSize,12),c.key,cluster,{limit:segSize});
 const order=[],beatAt='2026-12-20T12:04:59.000Z',restoreAt=to;
 let markId;
 const live={cluster,major:17,standby:false,archive:'on',walLevel:'replica',port:5432,runtime,segmentSize:segSize,command:commandFor(c,'archive'),library:'',data:c.sourceDataDir,timeline:1,externalTablespaces:0,at:'2026-12-20T12:04:58.000Z',canReplicate:true};
 const pg={sql:async(env,sql)=>{
  assert.equal(env.PGDATABASE,'postgres');
  if(sql.includes('pg_stat_archiver')){order.push('source');return JSON.stringify({...live,at:order.includes('switch')?restoreAt:live.at});}
  if(sql.includes('UPDATE admasol_pitr_internal.heartbeat')){
   order.push('heartbeat');
   assert.match(sql,/BEGIN;/);assert.match(sql,/SET LOCAL synchronous_commit = on;/);assert.match(sql,/relpersistence='p'/);assert.match(sql,/COMMIT;$/);
   markId=sql.match(/marker_id='([^']+)'/)[1];
   return JSON.stringify({id:markId,at:beatAt});
  }
  if(sql.includes('pg_create_restore_point')){order.push('restore-point');assert.ok(order.includes('heartbeat'));return JSON.stringify({lsn:'0/280000',segment:seg,at:restoreAt});}
  if(sql.includes('pg_switch_wal')){order.push('switch');return '';}
  throw Error('unexpected SQL');
 }};
 const actual=await createMark(c,pg,{PGDATABASE:'postgres'},base,base);
 assert.deepEqual(order,['source','heartbeat','restore-point','switch','source']);
 assert.equal(actual.at,beatAt);assert.equal(actual.timeBoundary,'committed-heartbeat-v1');assert.equal(actual.id,markId);
 assert.deepEqual(await readPair(c.roots,'marks',actual.id,c.key,cluster),actual);
});
test('Heartbeat failure or missing committed row does not publish a marker',async t=>{
 const {c}=await fixture(t),{base}=metas(),env={PGDATABASE:'postgres'};
 const live={cluster,major:17,standby:false,archive:'on',walLevel:'replica',port:5432,runtime,segmentSize:segSize,command:commandFor(c,'archive'),library:'',data:c.sourceDataDir,timeline:1,externalTablespaces:0,at:'2026-12-20T12:04:58.000Z',canReplicate:true};
 for(const outcome of ['missing','wrong-id','error','clock-backwards']){
  const calls=[];
  const pg={sql:async(_env,sql)=>{
   if(sql.includes('pg_stat_archiver'))return JSON.stringify(live);
   calls.push(sql);
   if(outcome==='missing')return '';
   if(outcome==='wrong-id')return JSON.stringify({id:mid,at:to});
   if(outcome==='clock-backwards')return JSON.stringify({id:sql.match(/marker_id='([^']+)'/)[1],at});
   throw Error('permission refused');
  }};
  await assert.rejects(createMark(c,pg,env,base,base),outcome==='clock-backwards'?/PITR_CLOCK_CHANGED/:/PITR_HEARTBEAT_NOT_READY/);
  assert.equal(calls.length,1);
  assert.equal((await fs.readdir(join(c.primary,'marks'))).length,0);
 }
 await assert.rejects(commitTimeBoundary({sql:async()=>assert.fail('wrong scope')},{PGDATABASE:'erp_local'},mid),/PITR_HEARTBEAT_SCOPE/);
});
