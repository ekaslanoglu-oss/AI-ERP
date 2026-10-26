import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const run=(...args)=>spawnSync(process.execPath,args,{encoding:'utf8'});
function fixture(t){const p=fs.mkdtempSync(path.join(os.tmpdir(),'erp-architecture-'));t.after(()=>fs.rmSync(p,{recursive:true,force:true}));return p;}
test('Catalog and integrity validation',()=>{const r=run(path.join(root,'kontrol.mjs'));assert.equal(r.status,0,r.stderr);});
test('Preview writes nothing; apply preserves existing files; second apply is repeat-safe',t=>{
 const p=fixture(t), sentinel=path.join(p,'README.md');fs.writeFileSync(sentinel,'KEEP');
 const preview=run(path.join(root,'ekle.mjs'),'--target',p);assert.equal(preview.status,0,preview.stderr);
 assert.deepEqual(fs.readdirSync(p),['README.md']);assert.ok(JSON.parse(preview.stdout).conflicts.includes('README.md'));
 const apply=run(path.join(root,'ekle.mjs'),'--target',p,'--apply');assert.equal(apply.status,0,apply.stderr);assert.equal(fs.readFileSync(sentinel,'utf8'),'KEEP');
 const again=run(path.join(root,'ekle.mjs'),'--target',p,'--apply');assert.equal(again.status,0,again.stderr);assert.equal(JSON.parse(again.stdout).add.length,0);
});
test('Symlink target refused before copying',t=>{
 const p=fixture(t), target=path.join(p,'target'), outside=path.join(p,'outside');fs.mkdirSync(target);fs.mkdirSync(outside);fs.symlinkSync(outside,path.join(target,'backend'),'dir');
 const r=run(path.join(root,'ekle.mjs'),'--target',target,'--apply');assert.notEqual(r.status,0);assert.deepEqual(fs.readdirSync(outside),[]);
});
test('Tampered source refused before writing',t=>{
 const p=fixture(t), copy=path.join(p,'package'),target=path.join(p,'target');fs.cpSync(root,copy,{recursive:true});fs.mkdirSync(target);
 fs.appendFileSync(path.join(copy,'proje/README.md'),'tampered');
 const r=run(path.join(copy,'ekle.mjs'),'--target',target,'--apply');assert.notEqual(r.status,0);assert.deepEqual(fs.readdirSync(target),[]);
});
test('Model and service placeholders reject execution',async()=>{
 const {defineModel}=await import('../proje/backend/src/models/system-users.model.js');
 assert.throws(()=>defineModel(),{code:'FEATURE_NOT_IMPLEMENTED'});
 const {executeCommand}=await import('../proje/backend/src/modules/production/service.js');
 await assert.rejects(executeCommand('release'),{code:'FEATURE_NOT_IMPLEMENTED'});
});
test('Nested service joins caller transaction; failure propagates to transaction owner',async()=>{
 const {withTransaction}=await import('../proje/backend/src/core/transaction.js');
 const tx={id:'test'}, orm={transaction:()=>{throw new Error('must not open second transaction');}};
 assert.equal(await withTransaction(orm,t=>t,tx),tx);
 let propagated=false;
 const owner={transaction:async work=>{try{return await work(tx);}catch(e){propagated=true;throw e;}}};
 await assert.rejects(withTransaction(owner,()=>{throw new Error('business failure');}),/business failure/);assert.ok(propagated);
});
