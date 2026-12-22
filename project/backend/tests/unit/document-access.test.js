import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {documentPage,verifiedDocument,documentLimit} from '../../src/modules/backups/document-access.js';
import {tailJson,combinedHistory} from '../../src/modules/backups/history.js';
import {workspaceAvailable} from '../../src/modules/backups/recovery-workspace.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function temp(t){const r=await fs.mkdtemp(join(tmpdir(),'admasol-doc-test-'));t.after(()=>fs.rm(r,{recursive:true,force:true}));return r;}
test('document reads bind file hash, path and size to verified manifest; do not follow links',async t=>{
 const root=await temp(t),dir=join(root,'documents');await fs.mkdir(dir);const bytes=Buffer.from('fixture');const sha256=hash(bytes);
 await fs.writeFile(join(dir,'A.pdf'),bytes);
 const rows=[{name:'A.pdf',bytes:bytes.length,sha256}];
 assert.deepEqual((await verifiedDocument(dir,rows,'A.pdf',sha256)).bytes,bytes);
 await assert.rejects(verifiedDocument(dir,rows,'A.pdf','0'.repeat(64)));
 await assert.rejects(verifiedDocument(dir,rows,'../A.pdf',sha256));
 await assert.rejects(verifiedDocument(dir,[{...rows[0],bytes:documentLimit+1}],'A.pdf',sha256));
 await fs.writeFile(join(dir,'A.pdf'),'changed');
 await assert.rejects(verifiedDocument(dir,rows,'A.pdf',sha256));
 await fs.unlink(join(dir,'A.pdf'));await fs.writeFile(join(root,'outside'),bytes);
 await fs.symlink(join(root,'outside'),join(dir,'A.pdf'));
 await assert.rejects(verifiedDocument(dir,rows,'A.pdf',sha256));
});
test('document search and pagination are bounded; invalid page rejected',()=>{
 const rows=Array.from({length:56},(_,i)=>({name:'Çizim-'+String(i).padStart(2,'0')+'.pdf',bytes:1,sha256:'a'.repeat(64)}));
 assert.equal(documentPage(rows,{q:'çizim',page:1,limit:25}).items.length,25);
 assert.equal(documentPage(rows,{q:'çizim',page:2,limit:25}).total,56);
 assert.equal(documentPage(rows,{q:'başka'}).total,0);
 assert.throws(()=>documentPage(rows,{limit:999}));
});
test('history tail is bounded and ignores in-progress last record; private history not exposed without permission',async t=>{
 const root=await temp(t),f=join(root,'history.jsonl');await fs.writeFile(f,'{"id":1}\n{"id":2}\n{"id":');
 assert.deepEqual(await tailJson(f,1),[{id:2}]);
 const now=new Date().toISOString();
 const result=await combinedHistory({vault:{history:async()=>[{at:now,event:'test',secret:'never-return'}]},db:{query:()=>assert.fail('restricted')},config:{},actor:'1',includeRecovery:false});
 assert.equal(result.sources.recovery,'restricted');assert.equal(result.items.length,1);assert.equal(result.items[0].secret,undefined);
});
test('production workspace requires explicit loopback-only opt-in',()=>{
 const c={NODE_ENV:'production',RECOVERY_WORKSPACE_ENABLED:'true',CLIENT_URL:'http://localhost:5173',DATABASE_URL:'postgres://user@localhost/db',RESTORE_LOCAL_URL:'postgres://user@127.0.0.1:5544/postgres'};
 assert.equal(workspaceAvailable(c),false);
 assert.equal(workspaceAvailable({...c,RECOVERY_WORKSPACE_LOCAL_PRODUCTION:'true'}),true);
 assert.equal(workspaceAvailable({...c,RECOVERY_WORKSPACE_LOCAL_PRODUCTION:'true',CLIENT_URL:'https://remote.invalid'}),false);
});
