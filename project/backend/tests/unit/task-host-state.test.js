import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir,hostname} from 'node:os';
import {randomUUID} from 'node:crypto';
import control from '../../config/active-state.cjs';
import task from '../../config/task-host-state.cjs';
import {backupSchedulerMode} from '../../src/modules/backups/windows-host.js';

async function setup(t){
 const root=await fs.mkdtemp(join(tmpdir(),'erp-task-mode-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const c={ERP_ACTIVE_RESTORE:'true',NODE_ENV:'development',DATABASE_URL:'postgresql://postgres:fake@127.0.0.1:5432/erp_local',ACTIVATION_TARGET_URL:'postgresql://activation:fake@127.0.0.1:5432/postgres',RECOVERY_SOURCE_CLUSTER_ID:'1234567890123456789',RECOVERY_CLUSTER_ID:'2234567890123456789',BACKUP_DIR:join(root,'backup'),ACTIVATION_DOCUMENT_ROOT:join(root,'active-docs')};
 await fs.mkdir(c.BACKUP_DIR);await fs.mkdir(c.ACTIVATION_DOCUMENT_ROOT);control.init(c);
 return c;
}
test('Task control identifies one host, prevents duplicates and supports a matching graceful stop',async t=>{
 const c=await setup(t);
 assert.deepEqual(task.status(c),{lockPresent:false,pid:null,dead:false});
 assert.equal(task.requestStop(c),false);
 const a=task.acquire(c);
 assert.deepEqual(task.status(c),{lockPresent:true,pid:process.pid,dead:false});
 assert.throws(()=>task.acquire(c),/ACTIVATION_BUSY/);
 assert.equal(task.stopRequested(c,a.token),false);
 assert.equal(task.requestStop(c),true);
 assert.equal(task.stopRequested(c,a.token),true);
 assert.throws(()=>task.stopRequested(c,randomUUID()),/SERVICE_TASK_LOCK_INVALID/);
 a.release();
 assert.equal(task.status(c).lockPresent,false);
 const b=task.acquire(c);
 assert.notEqual(a.token,b.token);
 assert.equal(task.stopRequested(c,b.token),false);
 b.release();
});
test('Older or unrelated stop requests cannot stop a new task owner',async t=>{
 const c=await setup(t);const b=task.acquire(c);
 control.atomic(join(control.root(c),'task-host.lock','stop.json'),{token:randomUUID()});
 assert.equal(task.stopRequested(c,b.token),false);
 b.release();
});
test('Empty or invalid task lock is not treated as stopped',async t=>{
 const c=await setup(t);
 await fs.mkdir(join(control.root(c),'task-host.lock'));
 assert.throws(()=>task.status(c),/SERVICE_TASK_LOCK_INVALID/);
 assert.throws(()=>task.requestStop(c),/SERVICE_TASK_LOCK_INVALID/);
 assert.throws(()=>task.acquire(c),/ACTIVATION_BUSY/);
});
test('An active task lease cannot be reaped',async t=>{
 const c=await setup(t);const a=task.acquire(c);
 assert.throws(()=>control.reap(c,'task-host'),/ACTIVATION_BUSY/);
 assert.equal(task.status(c).lockPresent,true);a.release();
});
test('Retirement of a known dead task lease is explicit and preserves its audit artifact',async t=>{
 const c=await setup(t),dir=join(control.root(c),'task-host.lock');
 // A real exited child PID; no fabricated live PID or process termination.
 const {spawn}=await import('node:child_process');
 const p=spawn(process.execPath,['-e',''],{stdio:'ignore'});
 await new Promise((resolve,reject)=>{p.once('error',reject);p.once('exit',resolve);});
 await fs.mkdir(dir);control.atomic(join(dir,'owner.json'),{pid:p.pid,host:hostname(),token:randomUUID()});
 if(!task.status(c).dead){t.skip('Exited PID reused immediately');return;}
 assert.throws(()=>task.requestStop(c),/SERVICE_TASK_OWNER_DEAD/);
 assert.equal(control.reap(c,'task-host'),true);
 assert.equal(task.status(c).lockPresent,false);
 assert((await fs.readdir(control.root(c))).some(x=>x.startsWith('task-host.lock.retired.')));
});

test('Task keeps the external backup schedule; SCM alone owns the internal timer',()=>{
 assert.equal(backupSchedulerMode('task'),'external');
 assert.equal(backupSchedulerMode('service'),'internal');
 assert.throws(()=>backupSchedulerMode('unknown'),/SERVICE_LAUNCH_MODE/);
});
