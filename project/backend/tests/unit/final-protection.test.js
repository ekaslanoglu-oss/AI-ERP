import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import {vault} from '../../src/modules/backups/service.js';
import {diskPolicy,diskState} from '../../src/modules/backups/protection.js';
import {config} from '../../pitr/config.mjs';
import {putBoth,putObject,exists,readObject,unseal,aad} from '../../pitr/storage.mjs';
import {chainFor} from '../../pitr/chain.mjs';
import {scan} from '../../pitr/operations.mjs';
import {exportChain,retentionPlan,applyRetention,storageHealth,publicPlan} from '../../pitr/final-protection.mjs';
import {captureDocuments,extractDocuments,listDocuments,archiveOldDocuments} from '../../pitr/documents.mjs';

const fakeDump=Buffer.from('PGDMP-fake-test');
const run=async(cmd,args,env,streams)=>{assert.equal(cmd,'pg_dump');await pipeline(Readable.from([fakeDump]),...streams.output);};
async function temp(t){
 const root=await fs.mkdtemp(join(tmpdir(),'admasol-final-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));return root;
}
async function logical(t){
 const root=await temp(t),c={BACKUP_DIR:join(root,'local'),BACKUP_MIRROR_DIR:join(root,'mirror'),BACKUP_OFFSITE_DIR:join(root,'offsite'),BACKUP_DOCUMENT_DIR:join(root,'docs'),RESTORE_DOCUMENT_DIR:join(root,'restore'),BACKUP_KEY_FILE:join(root,'secret'),DATABASE_URL:'postgres://test@localhost/erp'};
 for(const p of [c.BACKUP_DIR,c.BACKUP_MIRROR_DIR,c.BACKUP_OFFSITE_DIR,c.BACKUP_DOCUMENT_DIR,c.RESTORE_DOCUMENT_DIR])await fs.mkdir(p);
 await fs.writeFile(c.BACKUP_KEY_FILE,'aa'.repeat(32));await fs.writeFile(join(c.BACKUP_DOCUMENT_DIR,'A.txt'),'version-one');
 return {root,c,v:await vault(c,run)};
}
test('10.9 logical third copy, encrypted bytes, capacity and document-only extraction',async t=>{
 const {c,v}=await logical(t);const name=await v.create('cli');
 const original=await fs.readFile(join(c.BACKUP_DIR,name));assert(!original.includes('version-one'));
 for(const root of [c.BACKUP_MIRROR_DIR,c.BACKUP_OFFSITE_DIR])assert.deepEqual(await fs.readFile(join(root,name)),original);
 const status=await v.status();assert.equal(status.offsiteState,'reachable');assert.equal(status.items[0].offsitePresent,true);assert.equal(status.capacity.local.state,'ok');
 await fs.writeFile(join(c.BACKUP_DOCUMENT_DIR,'A.txt'),'version-two');
 const result=await v.extractDocuments('cli',name);
 assert.equal(await fs.readFile(join(result.documentDir,'A.txt'),'utf8'),'version-one');
 assert.equal(await exists(join(result.work,'database.dump')),false);
 const report=JSON.parse(await fs.readFile(result.report,'utf8'));assert.equal(report.activeERPChanged,false);assert.equal(report.exactPitrTimeProven,false);assert.match(report.files[0].sha256,/^[a-f0-9]{64}$/);
});
test('Offsite failure preserves local and mirror, conflicts are never overwritten, reconciliation repairs missing copy',async t=>{
 const {c,v}=await logical(t);await fs.rename(c.BACKUP_OFFSITE_DIR,c.BACKUP_OFFSITE_DIR+'-down');
 await assert.rejects(v.create('cli'));const [r]=(await v.status()).items;assert(r);assert.equal(r.copyPresent,true);
 await fs.rename(c.BACKUP_OFFSITE_DIR+'-down',c.BACKUP_OFFSITE_DIR);
 assert.equal(await v.reconcile(),1);
 const p=join(c.BACKUP_OFFSITE_DIR,r.name);await fs.writeFile(p,'conflict');await assert.rejects(v.reconcile());assert.equal(await fs.readFile(p,'utf8'),'conflict');
 assert.equal((await v.status()).events.some(e=>e.event==='offsite.failed'),true);
});
test('Logical prune leaves manual and release and requires verified third copy for automatic mode',async t=>{
 const {c,v}=await logical(t);const old=await v.tick(new Date('2026-01-12T12:00:00Z'));const manual=await v.create('cli');
 c.BACKUP_AUTO_PRUNE='true';
 await v.tick(new Date('2026-12-11T12:00:00Z'));
 assert.equal(await exists(join(c.BACKUP_DIR,old)),false);
 assert.equal(await exists(join(c.BACKUP_MIRROR_DIR,old)),true);assert.equal(await exists(join(c.BACKUP_OFFSITE_DIR,old)),true);
 assert.equal(await exists(join(c.BACKUP_DIR,manual)),true);
 const legacy={...c,BACKUP_OFFSITE_DIR:''};await assert.rejects((await vault(legacy,run)).tick(new Date('2026-12-12T12:00:00Z')),/BACKUP_PRUNE_THIRD_REQUIRED/);
});
test('Disk policy rejects invalid thresholds and unknown path is not safe',async t=>{
 assert.throws(()=>diskPolicy({BACKUP_MIN_FREE_MB:'100'}));assert.throws(()=>diskPolicy({BACKUP_MIN_FREE_MB:'4096',BACKUP_WARN_FREE_MB:'256'}));
 const root=await temp(t);assert.equal((await diskState(join(root,'absent'),diskPolicy())).state,'unknown');
 const {c}=await logical(t);const v=await vault({...c,BACKUP_MIN_FREE_MB:'1048576',BACKUP_WARN_FREE_MB:'1048576'},run);await assert.rejects(v.create('cli'),/BACKUP_DISK_LOW/);assert.equal((await v.status()).items.length,0);
});

const cluster='7709914629972107404',size=1048576,runtime={max_connections:100,max_prepared_transactions:0,max_locks_per_transaction:64,max_worker_processes:8,max_wal_senders:10,max_replication_slots:10};
const fixed=Date.parse('2026-12-21T12:00:00.000Z');
async function physical(t){
 const root=await temp(t),x={version:1,systemIdentifier:cluster,sourcePort:5432,segmentSize:size,clusterScopeAccepted:true,sourceDataDir:join(root,'source'),primaryDir:join(root,'primary'),mirrorDir:join(root,'mirror'),scratchDir:join(root,'scratch'),pgBin:join(root,'bin'),keyFile:join(root,'key'),offsiteDir:join(root,'cold'),retentionDays:30,autoRetention:true,documentSnapshots:true};
 for(const dir of [x.sourceDataDir,x.primaryDir,x.mirrorDir,x.scratchDir,x.pgBin,x.offsiteDir])await fs.mkdir(dir);
 await fs.writeFile(x.keyFile,'aa'.repeat(32));const file=join(root,'cfg.json');await fs.writeFile(file,JSON.stringify(x));
 const c=await config(file,{init:true,scratch:true,tools:true});
 return {root,c,x,file};
}
function date(days,minutes=0){return new Date(fixed-days*86400000+minutes*60000).toISOString();}
async function makeChain(c,i,days){
 const id='b-'+String(fixed-days*86400000)+'-'+String(i).padStart(16,'0'),mid='m-'+String(fixed-days*86400000+60000)+'-'+String(i).padStart(16,'0');
 const shared={version:1,cluster,generation:6,database:'erp_local',documentsConfigured:true,segmentSize:size,timeline:1,runtime};
 const hex=n=>n.toString(16).toUpperCase();
 const n=i*2+1,pack=await putBoth(c.roots,'bases',id+'.pbase',Buffer.from('base-'+i),c.key,cluster);
 const base={...shared,id,major:17,startLsn:'0/'+hex(n*size),endLsn:'0/'+hex(n*size+10),startedAt:date(days,-1),finishedAt:date(days),pack};
 const mark={...shared,id:mid,baseId:id,point:'admasol_'+mid.replaceAll('-','_'),at:date(days,1),lsn:'0/'+hex((n+1)*size+10),segment:'0000000100000000'+hex(n+1).padStart(8,'0')};
 for(const name of chainFor(base,mark,cluster))await putBoth(c.roots,'wal',name+'.pwal',Buffer.alloc(size,i),c.key,cluster,{limit:size});
 await putObject(c.roots,'bases',id+'.meta',base,c.key,cluster);await putObject(c.roots,'marks',mid+'.meta',mark,c.key,cluster);return {base,mark};
}
async function proof(c,{base,mark}){
 const e={version:1,id:'e-'+String(fixed-1000)+'-cccccccccccccccc',cluster,baseId:base.id,markId:mark.id,generation:6,database:'erp_local',from:base.finishedAt,to:mark.at,segments:chainFor(base,mark,cluster).length,checkedAt:new Date(fixed-1000).toISOString(),actualDrill:true,target:new Date((Date.parse(base.finishedAt)+Date.parse(mark.at))/2).toISOString()};
 await putObject(c.roots,'evidence',e.id+'.meta',e,c.key,cluster);
}
const active={generation:6,database:'erp_local',documentsConfigured:true};
async function populated(t,withProof=true){
 const {c,root}=await physical(t),a=await makeChain(c,0,45),b=await makeChain(c,1,10),d=await makeChain(c,2,1);
 if(withProof)await proof(c,d);return {c,root,a,b,d};
}
test('PITR retention refuses no real drill; expired generations not deleted without proof',async t=>{
 const {c,a}=await populated(t,false);const p=await retentionPlan(c,{now:fixed,active});
 assert.equal(p.state,'drill-required');assert.equal(p.expired,1);
 await assert.rejects(applyRetention(c,p),/PITR_RETENTION_DRILL_REQUIRED/);assert.equal(await exists(join(c.primary,'bases',a.base.id+'.pbase')),true);
});
test('PITR cold sync restores full chain from third copy without local archives',async t=>{
 const {c,a}=await populated(t);const r=await exportChain(c,a.base,a.mark);assert.equal(r.verified,true);assert.equal(r.actualDrill,false);
 assert.equal((await scan(c,a.base,a.mark,[c.offsite])).length,2);
 assert.equal((await readObject(c.offsite,'marks',a.mark.id+'.meta',c.key,cluster)).id,a.mark.id);
});
test('PITR expiry moves exact old chain to cold and keeps two recent complete chains and source untouched',async t=>{
 const {c,a,b,d}=await populated(t);const p=await retentionPlan(c,{now:fixed,active});
 assert.equal(publicPlan(p).state,'ready');assert.equal(p.expired,1);assert.equal(p.retained,2);
 const sentinel=join(c.sourceDataDir,'do-not-delete');await fs.writeFile(sentinel,'source');
 const r=await applyRetention(c,p);assert.equal(r.state,'completed');
 for(const root of c.roots){assert.equal(await exists(join(root,'bases',a.base.id+'.pbase')),false);assert.equal((await scan(c,b.base,b.mark,[root])).length,2);assert.equal((await scan(c,d.base,d.mark,[root])).length,2);}
 assert.equal((await scan(c,a.base,a.mark,[c.offsite])).length,2);assert.equal(await fs.readFile(sentinel,'utf8'),'source');
 assert.equal((await retentionPlan(c,{now:fixed,active})).state,'nothing-eligible');
});
test('Bad cold copy or unpaired WAL cannot remove any old local base',async t=>{
 const {c,a}=await populated(t);const p=await retentionPlan(c,{now:fixed,active});
 await exportChain(c,a.base,a.mark);
 const file=join(c.offsite,'bases',a.base.id+'.pbase');const bytes=await fs.readFile(file);bytes[bytes.length-1]^=1;await fs.writeFile(file,bytes);
 await assert.rejects(applyRetention(c,p));for(const root of c.roots)assert.equal(await exists(join(root,'bases',a.base.id+'.pbase')),true);
 await fs.unlink(join(c.mirror,'wal',a.mark.segment+'.pwal'));await assert.rejects(retentionPlan(c,{now:fixed,active}),/PITR_RETENTION_UNPAIRED_WAL/);
});
test('Incomplete expiry intent and wrong current generation block retention',async t=>{
 const {c}=await populated(t);assert.equal((await retentionPlan(c,{now:fixed,active:{...active,generation:7}})).ready,false);
 await fs.writeFile(join(c.primary,'retention-'+'a'.repeat(64)+'.json'),'{}');
 await assert.rejects(retentionPlan(c,{now:fixed,active}),/PITR_RETENTION_INTENT_REVIEW/);
});
test('PITR offsite not reachable does not block archive configuration, capacity warns',async t=>{
 const {c,file}=await physical(t);await fs.rename(c.offsite,c.offsite+'-down');const cfg=await config(file);
 assert.equal(cfg.roots.length,2);assert.equal((await storageHealth(cfg)).offsite.state,'unknown');
});
test('Document history detects versions, deduplicates unchanged content, extracts old verified file, no same-time claim',async t=>{
 const {c,root}=await physical(t),source=join(root,'docs'),dest=join(root,'historical');
 await fs.mkdir(source);await fs.mkdir(dest);await fs.writeFile(join(source,'A.txt'),'a');
 const first=await captureDocuments(c,source,active);assert.equal(first.reused,false);assert.equal(first.offsiteVerified,true);
 assert.equal((await captureDocuments(c,source,active)).reused,true);
 await fs.writeFile(join(source,'A.txt'),'b');const second=await captureDocuments(c,source,active);assert.notEqual(first.snapshot.id,second.snapshot.id);
 assert.equal((await listDocuments(c)).length,2);
 const report=await extractDocuments(c,first.snapshot.id,dest,[source]);assert.equal(await fs.readFile(join(report.documentDir,'A.txt'),'utf8'),'a');assert.equal(report.exactPitrTimeProven,false);assert.equal(report.activeERPChanged,false);
 await assert.rejects(extractDocuments(c,first.snapshot.id,source,[source]),/PITR_DOCUMENT_PATH/);
 await assert.rejects(captureDocuments(c,c.primary,active),/PITR_DOCUMENT_PATH/);
 const cold={...c,roots:[c.offsite]};const recovered=await extractDocuments(cold,second.snapshot.id,dest,[source]);assert.equal(await fs.readFile(join(recovered.documentDir,'A.txt'),'utf8'),'b');
});
test('Corrupt document snapshot never produces a usable extraction',async t=>{
 const {c,root}=await physical(t),source=join(root,'docs'),dest=join(root,'out');await fs.mkdir(source);await fs.mkdir(dest);await fs.writeFile(join(source,'A'),'test');
 const r=await captureDocuments(c,source,active);const p=join(c.mirror,'documents',r.snapshot.id+'.pdoc');const b=await fs.readFile(p);b[b.length-1]^=1;await fs.writeFile(p,b);
 await assert.rejects(extractDocuments(c,r.snapshot.id,dest));assert.deepEqual(await fs.readdir(dest),[]);
 await assert.rejects(captureDocuments(c,source,active));
});

test('Old document versions move to cold only after verification and two newest local versions remain',async t=>{
 const {c,root}=await physical(t),source=join(root,'docs'),dest=join(root,'out');await fs.mkdir(source);await fs.mkdir(dest);
 const rows=[];for(const contents of ['old','newer','latest']){await fs.writeFile(join(source,'A.txt'),contents);rows.push((await captureDocuments(c,source,active)).snapshot);}
 const now=Date.now()+31*86400000;const r=await archiveOldDocuments({...c,autoRetention:true},now);
 assert.equal(r.expired,1);assert.equal((await listDocuments(c)).length,2);
 for(const root of c.roots)assert.equal(await exists(join(root,'documents',rows[0].id+'.pdoc')),false);
 const cold={...c,roots:[c.offsite]};const report=await extractDocuments(cold,rows[0].id,dest,[source]);
 assert.equal(await fs.readFile(join(report.documentDir,'A.txt'),'utf8'),'old');
 assert.equal(await fs.readFile(join(source,'A.txt'),'utf8'),'latest');
});

test('Final readiness report distinguishes inspection from end-to-end acceptance',async()=>{
 const {finalCheck}=await import('../../src/modules/backups/final-check.js');
 const missing=finalCheck();assert.equal(missing.state,'review');assert.equal(missing.productionAcceptance,false);
 const now=Date.now(),at=new Date(now).toISOString(),space={state:'ok'};
 const healthy=finalCheck({now,logical:{configured:true,items:[{copyPresent:true,offsitePresent:true}],overdue:false,lastCheck:at,mirrorState:'reachable',offsiteState:'reachable',capacity:{local:space,mirror:space,offsite:space},documents:true,alertConfigured:true},pitr:{state:'observed',checked:{drill:true,at,from:at},candidate:{from:at},offsiteConfigured:true,capacity:{offsite:space},lastProtection:{ok:true,at},documentSnapshots:true},active:{enabled:true,phase:'ready',quarantine:false},tool:true});
 assert.equal(healthy.state,'observed');assert.equal(healthy.productionAcceptance,false);
});

test('10.10.11 mirror failure does not prevent independent third copy; reports partial failure',async t=>{
 const {c,v}=await logical(t);await fs.rename(c.BACKUP_MIRROR_DIR,c.BACKUP_MIRROR_DIR+'-offline');
 await assert.rejects(v.create('cli'));
 const [row]=(await v.status()).items;assert(row);assert.equal(row.offsitePresent,true);
 assert.deepEqual(await fs.readFile(join(c.BACKUP_OFFSITE_DIR,row.name)),await fs.readFile(join(c.BACKUP_DIR,row.name)));
});

test('10.10.11 verification receipt survives reopening but never survives a changed archive',async t=>{
 const {c,v}=await logical(t);const name=await v.create('cli');
 assert.equal((await v.status()).items[0].verification,null);
 await v.verify('cli',name);
 const reopened=await vault(c,run);assert.equal((await reopened.status()).items[0].verification.documents,1);
 const path=join(c.BACKUP_DIR,name),bytes=await fs.readFile(path);bytes[50]^=1;await fs.writeFile(path,bytes);
 assert.equal((await reopened.status()).items[0].verification,null);
 await assert.rejects(reopened.verify('cli',name));
 assert.equal((await reopened.status()).items[0].verification,null);
 assert((await reopened.history()).some(e=>e.event==='verify.failed'));
});

test('10.10.11 historical document search authenticates paired snapshots and reads old bytes without touching source',async t=>{
 const {c,root}=await physical(t),source=join(root,'docs');await fs.mkdir(source);
 const {createSnapshotAccess}=await import('../../src/modules/backups/document-snapshots.js');
 await fs.writeFile(join(source,'A.txt'),'first');const first=await captureDocuments(c,source,active);
 await fs.writeFile(join(source,'A.txt'),'second');await captureDocuments(c,source,active);
 const access=createSnapshotAccess({PITR_ENABLED:'true',PITR_CONFIG_FILE:'test'},{load:async()=>c,validate:async()=>{}});
 assert.equal((await access.list()).total,2);
 const history=await access.history('A.txt',0);assert.equal(history.items.length,2);
 assert.notEqual(history.items[0].items[0].sha256,history.items[1].items[0].sha256);
 const a=await access.browse(first.snapshot.id,{q:'A.txt',page:0,limit:50});
 assert.equal(a.total,1);
 const result=await access.file(first.snapshot.id,'A.txt',a.items[0].sha256);
 assert.equal(result.bytes.toString(),'first');assert.equal(await fs.readFile(join(source,'A.txt'),'utf8'),'second');
 assert.deepEqual(await fs.readdir(c.scratch),[]);
});
