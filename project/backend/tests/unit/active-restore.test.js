import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir,hostname} from 'node:os';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import control from '../../config/active-state.cjs';
import {createActivation,manifest} from '../../src/modules/backups/activation.js';
import {reclaimWorkspaceLease} from '../../src/modules/backups/recovery-jobs.js';
import {vault} from '../../src/modules/backups/service.js';
import {bundle,inspect} from '../../src/modules/backups/bundle.js';
const original='erp_check_'+'a'.repeat(20),prepared='erp_check_'+'b'.repeat(20),modified='erp_check_'+'c'.repeat(20);
const cluster='7123456789012345678',recoveryCluster='8123456789012345678';
const migrations=(await fs.readdir(new URL('../../migrations/',import.meta.url))).filter(x=>/^\d{14}-.+\.js$/.test(x)).sort();
const data=Buffer.from('PGDMPfixture');
async function setup(t){
 const root=await fs.mkdtemp(join(tmpdir(),'erp-activation-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const c={NODE_ENV:'development',ERP_ACTIVE_RESTORE:'true',DATABASE_URL:'postgresql://postgres:fixture@127.0.0.1:5432/erp_local?sslmode=disable',ACTIVATION_TARGET_URL:'postgresql://activator:fixture@127.0.0.1:5432/postgres?sslmode=disable',BACKUP_DIR:join(root,'backup'),BACKUP_KEY_FILE:join(root,'key'),BACKUP_MIRROR_DIR:join(root,'mirror'),BACKUP_DOCUMENT_DIR:join(root,'docs'),ACTIVATION_DOCUMENT_ROOT:join(root,'active-docs'),RESTORE_DOCUMENT_DIR:join(root,'restore'),RECOVERY_ENABLED:'true',RESTORE_LOCAL_URL:'postgresql://recover:fixture@127.0.0.1:55432/postgres?sslmode=disable',RECOVERY_SOURCE_CLUSTER_ID:cluster,RECOVERY_CLUSTER_ID:recoveryCluster,MAIL_ENABLED:'true',OUTBOX_RUNNER:'on'};
 for(const k of ['BACKUP_DIR','BACKUP_MIRROR_DIR','BACKUP_DOCUMENT_DIR','ACTIVATION_DOCUMENT_ROOT','RESTORE_DOCUMENT_DIR'])await fs.mkdir(c[k]);
 await fs.writeFile(c.BACKUP_KEY_FILE,'ab'.repeat(32));await fs.writeFile(join(c.BACKUP_DOCUMENT_DIR,'old.txt'),'current record');
 for(const n of [original,modified]){await fs.mkdir(join(c.RESTORE_DOCUMENT_DIR,n,'documents'),{recursive:true});await fs.writeFile(join(c.RESTORE_DOCUMENT_DIR,n,'documents','snapshot.txt'),n===original?'archive document':'mutable test document');}
 control.init(c);
 const job={id:randomUUID(),actor:'1',name:'manual-'+randomUUID()+'.erp',status:'restored',result:{target:original,documents:1,unknownMigrations:0},preparation:{status:'prepared',target:modified}};
 const folder=join(c.BACKUP_DIR,'.recovery-jobs',job.id);await fs.mkdir(folder,{recursive:true});await fs.writeFile(join(folder,'state.json'),JSON.stringify(job));
 const ticket=control.issue(c,job,'1');
 const db=new Map([['erp_local',{owner:'postgres',allowed:true,count:'2'}],[original,{owner:'recover',allowed:true,count:'1'}],[modified,{owner:'recover',allowed:true,count:'99'}]]);
 const calls=[],options={};
 const query=async(env,sql)=>{
  calls.push({op:'query',db:env.PGDATABASE,port:env.PGPORT,user:env.PGUSER,sql});
  if(sql.includes('json_object_agg(status,n)'))return JSON.stringify(options.reconciliation||{mail:{accepted:1},outbox:{pending:2}});
  if(sql.includes('pg_control_system'))return env.PGPORT==='55432'?recoveryCluster:(options.wrongCluster&&env.PGUSER==='activator'?recoveryCluster:cluster);
  if(sql.includes('rolcreatedb'))return options.unsafeRole&&env.PGUSER==='activator'?'unsafe':'ok';
  if(sql.includes('CASE WHEN rolsuper'))return 'ok';
  if(sql.includes('FROM pg_database WHERE datname=')){const n=sql.match(/datname='([^']+)'/)[1],d=db.get(n),o=sql.match(/rolname='([^']+)'/)[1];return d&&d.owner===o&&(!sql.includes('datallowconn=')||d.allowed===(sql.includes('datallowconn=true')))?'ok':'unsafe';}
  if(sql.includes('pg_stat_activity'))return options.busy?'1':'0';
  if(sql.startsWith('ALTER DATABASE')){const [,n,flag]=sql.match(/ALTER DATABASE "([^"]+)" WITH ALLOW_CONNECTIONS (true|false)/);db.get(n).allowed=flag==='true';if(options.failFence&&n==='erp_local'&&flag==='false'){options.failFence=false;throw Error('TEST_INTERRUPTED');}return '';}
  if(sql.includes('SequelizeMeta'))return migrations.join('\n');
  if(sql.includes('information_schema.tables'))return '2';
  if(sql.includes('unnest(ARRAY'))return '0';
  if(sql.includes('system.user_roles'))return options.revokedApprover&&sql.includes('count(DISTINCT p.code)')?'no':'ok';
  if(sql.includes('FROM pg_catalog.pg_tables'))return JSON.stringify([['sales','customers'],['system','users']]);
  if(sql.includes('json_agg(r ORDER BY name)'))return JSON.stringify([{name:'sales.customers',n:db.get(env.PGDATABASE).count},{name:'system.users',n:'1'}]);
  if(sql.includes('UPDATE system.sessions'))return '';
  throw Error('Unexpected test query: '+sql);
 };
 const run=async(cmd,args,env,streams)=>{
  calls.push({op:cmd,db:env.PGDATABASE,port:env.PGPORT,user:env.PGUSER,args});
  if(cmd==='createdb'){db.set(args.at(-1),{owner:env.PGUSER,allowed:true,count:'0'});return;}
  if(cmd==='pg_dump'){assert.equal(env.PGDATABASE,prepared);await pipeline(Readable.from([Buffer.from(db.get(prepared).count)]),...streams.output);return;}
  if(cmd==='pg_restore'){let s='';for await(const chunk of streams.input[0])s+=chunk.toString();const n=args.find(a=>a.startsWith('--dbname=')).slice(9);db.get(n).count=s;return;}
  throw Error('Unexpected test tool');
 };
 const workspaceFactory=()=>({prepare:async j=>{assert.equal(j.result.target,original);assert.equal(j.preparation,undefined);db.set(prepared,{owner:'recover',allowed:true,count:db.get(original).count});await fs.mkdir(join(c.RESTORE_DOCUMENT_DIR,prepared,'documents'),{recursive:true});await fs.copyFile(join(c.RESTORE_DOCUMENT_DIR,original,'documents','snapshot.txt'),join(c.RESTORE_DOCUMENT_DIR,prepared,'documents','snapshot.txt'));return {target:prepared,documents:1,compatible:true};}});
 const open=async config=>{
  const name=new URL(config.DATABASE_URL).pathname.slice(1),docDir=config.BACKUP_DOCUMENT_DIR;
  return {create:async()=>{calls.push({op:'safety-create',db:name});if(options.failSafety)throw Error('ACTIVATION_TEST_SAFETY_FAILED');return 'release-'+randomUUID()+'.erp';},verify:async()=>({documents:1}),restoreIsolated:async()=>{const n='erp_check_'+randomUUID().replaceAll('-','').slice(0,20);db.set(n,{...db.get(name),owner:'recover'});await fs.mkdir(join(c.RESTORE_DOCUMENT_DIR,n,'documents'),{recursive:true});await fs.cp(docDir,join(c.RESTORE_DOCUMENT_DIR,n,'documents'),{recursive:true});return {target:n,documents:1,compatible:true};}};
 };
 const probe=async config=>{calls.push({op:'probe',db:new URL(config.DATABASE_URL).pathname.slice(1)});if(options.failProbe)throw Error('ACTIVATION_TEST_PROBE_FAILED');assert.equal(config.MAIL_ENABLED,'false');};
 const activation=createActivation(c,{query,run,open,workspaceFactory,probe});return {c,job,ticket,db,calls,options,activation,root};
}
test('Pointer is opt-in, bound to baseline, fail-closed during maintenance; lock excludes concurrent runtime',async t=>{
 const {c}=await setup(t);assert.equal(new URL(control.resolve(c).DATABASE_URL).pathname,'/erp_local');assert.throws(()=>control.resolve({...c,ERP_ACTIVE_RESTORE:'false'}),/ACTIVATION_FLAG_REQUIRED/);assert.throws(()=>control.resolve({...c,DATABASE_URL:c.DATABASE_URL.replace('erp_local','wrong')}),/ACTIVATION_STATE_INVALID/);assert.throws(()=>control.baseline({...c,NODE_ENV:'production'}),/ACTIVATION_LOCAL_ONLY/);
 const release=control.lock(c,'runtime');assert.throws(()=>control.lock(c,'runtime'),/ACTIVATION_BUSY/);assert.throws(()=>control.reap(c,'runtime'),/ACTIVATION_BUSY/);release();
 const s=control.read(c),p={db:'erp_live_'+'a'.repeat(20),docs:join(c.ACTIVATION_DOCUMENT_ROOT,'erp_live_'+'a'.repeat(20))};control.write(c,{...s,phase:'maintenance',pending:{pointer:p}});assert.throws(()=>control.resolve(c),/ERP_MAINTENANCE/);
});
test('Approval requires original owned restore, expiry and generation binding',async t=>{
 const {c,job,ticket}=await setup(t);assert.throws(()=>control.issue(c,job,'2'));assert.throws(()=>control.issue(c,{...job,result:{...job.result,unknownMigrations:1}},'1'));assert.throws(()=>control.ticket(c,ticket.id,{generation:1}));const expired={...ticket,expiresAt:'2020-01-01T00:00:00.000Z'};control.atomic(join(control.root(c),'tickets',ticket.id+'.json'),expired);assert.throws(()=>control.ticket(c,ticket.id,control.read(c)),/ACTIVATION_INVALID_TICKET/);
});
test('Activation streams immutable clone as non-superuser, verifies safety first, switches DB and docs together; rollback preserves new branch',async t=>{
 const {c,ticket,db,calls,activation}=await setup(t);const state=await activation.activate(ticket.id),target=state.activeDatabase;assert.match(target,/^erp_live_/);assert.equal(state.generation,1);assert.equal(state.previousDatabase,'erp_local');assert.equal(state.quarantine,true);assert.equal(db.get(target).count,'1');assert.equal(db.get('erp_local').allowed,false);assert.equal(db.get(modified).count,'99');assert.equal(await fs.readFile(join(control.resolve(c).BACKUP_DOCUMENT_DIR,'snapshot.txt'),'utf8'),'archive document');assert.equal(await fs.readFile(join(c.BACKUP_DOCUMENT_DIR,'old.txt'),'utf8'),'current record');assert.equal(control.resolve(c).MAIL_ENABLED,'false');assert.equal(control.resolve(c).OUTBOX_RUNNER,'off');assert.equal(control.resolve(c).ERP_ACTIVATION_GENERATION,'1');assert.equal(calls.find(x=>x.op==='pg_restore').user,'activator');assert(calls.findIndex(x=>x.op==='safety-create')<calls.findIndex(x=>x.sql?.startsWith('ALTER DATABASE')));await assert.rejects(activation.activate(ticket.id),/ACTIVATION_INVALID_TICKET/);
 db.get(target).count='3';const rollback=await activation.rollback();assert.equal(rollback.activeDatabase,'erp_local');assert.equal(rollback.previousDatabase,target);assert.equal(rollback.generation,2);assert.equal(db.get(target).allowed,false);assert.equal(db.get(target).count,'3');assert.equal(db.get('erp_local').allowed,true);assert.equal(control.resolve(c).BACKUP_DOCUMENT_DIR,c.BACKUP_DOCUMENT_DIR);assert.equal(calls.filter(x=>x.op==='safety-create').at(-1).db,target);
});
test('Unsafe role, wrong cluster, open connection, failed safety or failed app probe never publishes a new pointer',async t=>{
 for(const option of ['unsafeRole','wrongCluster','busy','failSafety','failProbe']){const {c,ticket,options,db,activation}=await setup(t);options[option]=true;await assert.rejects(activation.activate(ticket.id));const s=control.read(c);assert.equal(s.generation,0);assert.equal(s.phase,'ready');assert.equal(s.active.db,'erp_local');assert.equal(db.get('erp_local').allowed,true);}
});
test('Interrupted fence leaves maintenance state; explicit recover reopens only old pointer and fences candidate',async t=>{
 const {c,ticket,options,db,activation}=await setup(t);options.failFence=true;await assert.rejects(activation.activate(ticket.id),/TEST_INTERRUPTED/);const s=control.read(c);assert.equal(s.phase,'maintenance');assert.equal(db.get('erp_local').allowed,false);assert.throws(()=>control.resolve(c),/ERP_MAINTENANCE/);const candidate=s.pending.pointer.db;const restored=await activation.recover();assert.equal(restored.activeDatabase,'erp_local');assert.equal(restored.generation,1);assert.equal(db.get(candidate).allowed,false);assert.equal(db.get('erp_local').allowed,true);
});
test('Runtime lease blocks activation before touching DB',async t=>{const {c,ticket,calls,activation}=await setup(t);const release=control.lock(c,'runtime');try{await assert.rejects(activation.activate(ticket.id),/ACTIVATION_BUSY/);assert.equal(calls.length,0);}finally{release();}});
test('Manifest refuses symlinks and workspace stale lease requires both dead PIDs and free port',async t=>{
 const {root}=await setup(t);const p=join(root,'lease');await fs.mkdir(p);const owner={kind:'workspace',pid:123,childPid:456,host:hostname(),port:4174};await fs.writeFile(join(p,'owner.json'),JSON.stringify(owner));assert.equal(await reclaimWorkspaceLease(p,4174,{dead:o=>o.pid===123,portFree:async()=>true}),false);assert.equal(await reclaimWorkspaceLease(p,4174,{dead:()=>true,portFree:async()=>false}),false);assert.equal(await reclaimWorkspaceLease(p,4174,{dead:()=>true,portFree:async()=>true}),true);await fs.mkdir(p);await fs.symlink(root,join(p,'unsafe'),'junction');await assert.rejects(manifest(p));
});
test('ADMF2 metadata authenticated in vault; legacy raw PGDMP and ADMF1 readable; generation schedule new name',async t=>{
 const {c}=await setup(t);const run=async(_cmd,_args,_env,streams)=>pipeline(Readable.from([data]),...streams.output);const v=await vault(c,run);const name=await v.create('cli');const r=await v.verify('cli',name);assert.equal(r.metadata.release,'10.9.1');assert.equal(r.metadata.includesDocuments,true);assert.equal(r.documents,1);assert.equal(await inspect([Readable.from([data])]),0);assert.equal((await inspect([Readable.from([data]),bundle(c.BACKUP_DOCUMENT_DIR)],undefined,{details:true})).metadata,null);
 const day=new Date('2026-12-17T12:00:00Z');const a=await v.tick(day);const next=await vault({...c,ERP_ACTIVATION_GENERATION:'1'},run);const b=await next.tick(day);assert.notEqual(a,b);assert.match(b,/^daily-00000001-/);
});

test('Managed rollback rechecks the current generation and approver before touching the old database',async t=>{
 const {c,ticket,db,activation,options}=await setup(t);const state=await activation.activate(ticket.id);
 await assert.rejects(activation.rollback({generation:0,actor:'1'}),/ACTIVATION_INVALID_TICKET/);
 options.revokedApprover=true;await assert.rejects(activation.rollback({generation:1,actor:'1'}),/ACTIVATION_APPROVER_REVOKED/);
 assert.equal(control.publicState(c).activeDatabase,state.activeDatabase);assert.equal(db.get('erp_local').allowed,false);
 options.revokedApprover=false;assert.equal((await activation.rollback({generation:1,actor:'1'})).activeDatabase,'erp_local');
});

test('Quarantine is released only with the expected generation, no uncertain deliveries, a safety drill and explicit reconciliation',async t=>{
 const {c,ticket,options,activation,calls}=await setup(t);
 const active=await activation.activate(ticket.id);
 await assert.rejects(activation.releaseQuarantine(0,'review-123'),/ACTIVATION_RECONCILIATION_STATE/);
 options.reconciliation={mail:{pending:1},outbox:{pending:2}};
 assert.equal((await activation.quarantineStatus()).blocked,true);
 await assert.rejects(activation.releaseQuarantine(1,'review-123'),/ACTIVATION_RECONCILIATION_PENDING/);
 options.reconciliation={mail:{accepted:1},outbox:{processing:1}};
 await assert.rejects(activation.releaseQuarantine(1,'review-123'),/ACTIVATION_RECONCILIATION_PENDING/);
 delete options.reconciliation;
 const lock=control.lock(c,'runtime');try{await assert.rejects(activation.releaseQuarantine(1,'review-123'),/ACTIVATION_BUSY/);}finally{lock();}
 options.failSafety=true;await assert.rejects(activation.releaseQuarantine(1,'review-123'),/SAFETY_FAILED/);assert.equal(control.read(c).quarantine,true);
 options.failSafety=false;const out=await activation.releaseQuarantine(1,'review-123');
 assert.equal(out.quarantine,false);assert.equal(out.generation,1);assert.equal(out.activeDatabase,active.activeDatabase);assert.equal(out.previousDatabase,'erp_local');assert.equal(control.read(c).lastReconciliation.reference,'review-123');assert.ok(calls.filter(x=>x.op==='safety-create').length>=3);
 await assert.rejects(activation.releaseQuarantine(1,'review-123'),/ACTIVATION_RECONCILIATION_STATE/);
});
