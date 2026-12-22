import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,createCipheriv,createHash} from 'node:crypto';
import {bundle} from '../bundle.mjs';
import {verify,restore} from '../recovery.mjs';
import {validatePort,passwords,client,cluster} from '../postgres.mjs';

const archiveName='manual-a485c318-f841-4b85-9f08-4edafe34ac3e.erp';
const migrations=JSON.parse(await fs.readFile(new URL('../migrations.json',import.meta.url),'utf8'));
const metadata={format:2,startedAt:'2026-12-18T10:00:00.000Z',release:'10.4',applicationVersion:'0.3.0',includesDocuments:true};
const adminPassword='AdminTest_1234567890',appPassword='AppTest_123456789012';
const enc=(key,name,data)=>{const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(name));return Buffer.concat([iv,cipher.update(data),cipher.final(),cipher.getAuthTag()]);};
function frame(kind,data){data=Buffer.from(data??'');const h=Buffer.alloc(5);h[0]=kind;h.writeUInt32BE(data.length,1);return Buffer.concat([h,data]);}
async function setup(t,{format=2,docs=true,malformed=null}={}){
 const root=await fs.mkdtemp(join(tmpdir(),'admasol-offline-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const key=randomBytes(32),keyPath=join(root,'key');await fs.writeFile(keyPath,key.toString('hex'));
 const source=join(root,archiveName),d=join(root,'source-docs');await fs.mkdir(d);await fs.mkdir(join(d,'Kalite'));await fs.writeFile(join(d,'Kalite','Ölçüm.txt'),'Ölçüm raporu 42');await fs.writeFile(join(d,'Teknik-Resim.txt'),'test');
 let data;
 if(malformed)data=malformed;
 else if(format===0)data=Buffer.from('PGDMPtest');
 else{const chunks=[];for await(const b of bundle(docs?d:null,format===2?{...metadata,includesDocuments:docs}:null)([Buffer.from('PGDMPtest')]))chunks.push(b);data=Buffer.concat(chunks);}
 const bytes=enc(key,archiveName,data);await fs.writeFile(source,bytes);
 return {root,key,keyPath,source,bytes,input:{archive:source,key:keyPath}};
}
function fake({mismatch=false,failRestore=false,failStop=false,old=false}={}){
 const calls=[];let live=false;const clusterId='7720276129160239660';
 const pg={
  async dumpVersion(){calls.push('dumpVersion');return {source:17,writer:17};},
  async init(dir,pw){calls.push('init');assert.equal((await fs.readFile(pw,'utf8')).trim(),adminPassword);await fs.mkdir(dir);},
  async identity(){calls.push('identity');return clusterId;},
  async configure(){calls.push('configure');},
  async start(){calls.push('start');live=true;},
  async stop(){calls.push('stop');if(failStop)throw Error('STOP_FAILED');live=false;return true;},
  async sql(env,q){
   assert.equal(env.PGHOST,'127.0.0.1');assert.equal(env.PGPORT,'55433');
   if(q.includes('system_identifier')){calls.push('cluster-check');return mismatch?'7709914629972107404':clusterId;}
   if(q.startsWith('CREATE ROLE')){calls.push('create-role');assert.equal(env.PGUSER,'admasol_recovery_admin');return '';}
   if(q.startsWith('CREATE DATABASE')){calls.push('create-db');return '';}
   if(q.startsWith('REVOKE CONNECT'))return '';
   if(q.includes('rolsuper')){assert.equal(env.PGUSER,'admasol_restored');return 'ok';}
   if(q.includes('information_schema.tables'))return '92';
   if(q.includes('SequelizeMeta'))return (old?migrations.slice(0,-8):migrations).join('\n');
   if(q.includes('to_regclass'))return 'yes';
   if(q.includes('count(*)'))return '5';
   throw Error('UNEXPECTED_SQL');
  },
  async restore(env,dump){calls.push('restore');assert.equal(env.PGUSER,'admasol_restored');assert.equal((await fs.readFile(dump)).toString(),'PGDMPtest');if(failRestore)throw Error('PG_TOOL_FAILED');}
 };
 return {calls,deps:{tools:async()=>({major:17,bin:'/fake/pg'}),cluster:()=>pg,freePort:async()=>{}},live:()=>live};
}
const opts=(f,verification)=>({verification,outputParent:f.root,pgBin:f.root,port:55433,adminPassword,appPassword,confirmed:true});
test('ADMF2 autentic archive: metadata, documents, encrypted SHA-256',async t=>{const f=await setup(t);const v=await verify(f.input);assert.deepEqual(v.verified.metadata,metadata);assert.equal(v.verified.documents,2);assert.equal(v.verified.sha256,createHash('sha256').update(f.bytes).digest('hex'));});
test('legacy ADMF1 and raw PGDMP',async t=>{for(const format of [0,1]){const f=await setup(t,{format});const v=await verify(f.input);assert.equal(v.verified.documents,format===0?0:2);assert.equal(v.verified.metadata,null);}});
test('ADMF2 without documents',async t=>{const f=await setup(t,{docs:false});assert.equal((await verify(f.input)).verified.documents,0);});
test('wrong key / ciphertext tamper / original filename AAD',async t=>{const f=await setup(t);const wrong=join(f.root,'wrong');await fs.writeFile(wrong,randomBytes(32).toString('hex'));await assert.rejects(verify({...f.input,key:wrong}));await assert.rejects(verify({...f.input,originalName:'daily-a485c318-f841-4b85-9f08-4edafe34ac3e.erp'}));const changed=Buffer.from(f.bytes);changed[20]^=1;await fs.writeFile(f.source,changed);await assert.rejects(verify(f.input));});
test('renamed file accepted with original name only',async t=>{const f=await setup(t);const renamed=join(f.root,'download (1).erp');await fs.rename(f.source,renamed);await assert.rejects(verify({...f.input,archive:renamed}),/ORIGINAL_NAME_REQUIRED/);assert.equal((await verify({...f.input,archive:renamed,originalName:archiveName})).verified.name,archiveName);});
test('authenticated malicious document paths refused',async t=>{for(const name of ['../escape.txt','C:/bad','con.txt','conin$','one\\bad','nested/../bad','trailing.','a/']){const malformed=Buffer.concat([Buffer.from('ADMF1'),frame(1,'PGDMPtest'),frame(2,name),frame(3,'x'),frame(4)]);const f=await setup(t,{malformed});await assert.rejects(verify(f.input),/INVALID_BUNDLE/);}});
test('duplicate / prefix collisions rejected before DB',async t=>{for(const pair of [['a','A'],['a','a/b'],['a/b','A']]){const f=await setup(t,{malformed:Buffer.concat([Buffer.from('ADMF1'),frame(1,'PGDMPtest'),frame(2,pair[0]),frame(3,'x'),frame(2,pair[1]),frame(3,'y'),frame(4)])});await assert.rejects(verify(f.input),/INVALID_BUNDLE/);}});
test('fresh folder, full recovery transaction orchestration, report no credentials',async t=>{
 const f=await setup(t),v=await verify(f.input),m=fake();const marker=join(f.root,'existing-erp');await fs.writeFile(marker,'do not modify');const events=[];
 const r=await restore(opts(f,v),p=>events.push(p.phase),m.deps);
 assert.equal(r.status,'restored');assert.equal(r.database.compatible,true);assert.equal(r.postgres.stopped,true);assert.equal(m.live(),false);
 assert.deepEqual(events,['extract','initialize','start','create_database','restore_database','validate','stop','complete']);
 assert.equal(r.documentFiles.length,2);assert.equal(await fs.readFile(join(r.documentsDirectory,'Kalite','Ölçüm.txt'),'utf8'),'Ölçüm raporu 42');
 assert.equal(await fs.readFile(marker,'utf8'),'do not modify');
 const raw=await fs.readFile(join(r.folder,'recovery-report.json'),'utf8');assert.ok(!raw.includes(adminPassword)&&!raw.includes(appPassword)&&!raw.includes(f.key.toString('hex')));
 await assert.rejects(fs.stat(join(r.folder,'.initpw')));await assert.rejects(fs.stat(join(r.folder,'.staging')));assert.equal(r.activeERPChanged,false);
 const r2=await restore(opts(f,v),()=>{},fake().deps);assert.notEqual(r.folder,r2.folder);
});
test('older migration set restores but incompatible with live application',async t=>{const f=await setup(t),v=await verify(f.input),r=await restore(opts(f,v),()=>{},fake({old:true}).deps);assert.equal(r.database.compatible,false);assert.equal(r.database.missing.length,8);});
test('archive changed after verify: no PG action',async t=>{const f=await setup(t),v=await verify(f.input),m=fake();await fs.writeFile(f.source,enc(f.key,archiveName,Buffer.from('PGDMPnew')));await assert.rejects(restore(opts(f,v),()=>{},m.deps),/ARCHIVE_CHANGED/);assert.deepEqual(m.calls,[]);});
test('wrong physical cluster identifier blocks all DB writes',async t=>{const f=await setup(t),v=await verify(f.input),m=fake({mismatch:true});await assert.rejects(restore(opts(f,v),()=>{},m.deps),/CLUSTER_ID_MISMATCH/);assert.ok(!m.calls.includes('create-role'));assert.ok(!m.calls.includes('restore'));assert.equal(m.live(),false);});
test('pg_restore failure leaves failed report and stops new cluster',async t=>{const f=await setup(t),v=await verify(f.input),m=fake({failRestore:true});await assert.rejects(restore(opts(f,v),()=>{},m.deps),e=>e.report.status==='failed'&&e.report.postgres.stopped===true&&e.report.failedPhase==='restore_database');assert.equal(m.live(),false);});
test('failure to stop cannot claim success',async t=>{const f=await setup(t),v=await verify(f.input),m=fake({failStop:true});await assert.rejects(restore(opts(f,v),()=>{},m.deps),e=>e.report.status==='failed'&&e.report.postgres.stopped===false);});
test('explicit confirmation and distinct new credentials necessary',async t=>{const f=await setup(t),v=await verify(f.input),m=fake();await assert.rejects(restore({...opts(f,v),confirmed:false},()=>{},m.deps),/CONFIRMATION_REQUIRED/);await assert.rejects(restore({...opts(f,v),appPassword:adminPassword},()=>{},m.deps),/PASSWORD_POLICY/);assert.deepEqual(m.calls,[]);});
test('port restrictions and argument safe password',()=>{for(const p of [5432,55432,17643,3000,5173,0,65536,1.1])assert.throws(()=>validatePort(p));assert.equal(validatePort(55433),55433);assert.throws(()=>passwords("password'unsafe123",appPassword));});
test('postgres subprocess options: local only and never restore with --clean or --create',async()=>{const calls=[];const p=cluster({pg_restore:'restore',psql:'psql'},async(binary,args,opts)=>{calls.push({binary,args,opts});return {stdout:'',code:0};});const env=client(55433,'admasol_restored',appPassword,'admasol_restored');await p.restore(env,'/private/database.dump');assert.ok(calls[0].args.includes('--single-transaction'));assert.ok(calls[0].args.includes('--no-owner'));assert.ok(calls[0].args.includes('--no-privileges'));assert.ok(calls[0].args.includes('--no-tablespaces'));assert.ok(!calls[0].args.includes('--clean'));assert.ok(!calls[0].args.includes('--create'));assert.ok(!calls[0].args.join(' ').includes(appPassword));});
