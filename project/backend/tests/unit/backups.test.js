import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import express from 'express';
import {vault,schedule,pgOptions} from '../../src/modules/backups/service.js';
import {buildBackupRouter} from '../../src/modules/backups/index.js';

const payload=Buffer.from('PGDMP'+'synthetic'.repeat(30000));
async function setup(t,run){
 const root=await mkdtemp(join(tmpdir(),'erp-test-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const config={BACKUP_DIR:join(root,'data'),BACKUP_KEY_FILE:join(root,'key'),DATABASE_URL:'postgres://sample@localhost/test',RESTORE_LOCAL_URL:'postgres://test@localhost/postgres'};
 await mkdir(config.BACKUP_DIR);await writeFile(config.BACKUP_KEY_FILE,'ab'.repeat(32));
 const calls=[];
 const v=await vault(config,run|| (async(cmd,args,env,streams)=>{
  calls.push([cmd,args]);
  if(cmd==='pg_dump')await pipeline(Readable.from([payload]),...streams.output);
  if(cmd==='pg_restore')assert.deepEqual(await readFile(args.at(-1)),payload);
 }));
 return {v,config,calls};
}
test('Şifreli arşiv, tekrar ve yalnız yeni veritabanına dönüş',async t=>{
 const {v,config,calls}=await setup(t);
 const name=await v.create('1');
 assert.equal((await readFile(join(config.BACKUP_DIR,name))).includes('synthetic'),false);
 await v.create('1','manual',name.slice(7,-4));
 assert.equal(calls.length,1);
 const target=await v.restore(name);
 assert.match(target,/^erp_check_[a-f0-9]{20}$/);
 assert.equal(calls[1][0],'createdb');
 assert.ok(calls[2][1].includes('--dbname='+target));
});
test('Bozuk arşiv geri yükleme başlatmaz',async t=>{
 const {v,config,calls}=await setup(t);
 const name=await v.create('cli'),path=join(config.BACKUP_DIR,name);
 const bytes=await readFile(path);bytes[70000]^=1;await writeFile(path,bytes);
 await assert.rejects(v.restore(name));assert.equal(calls.length,1);
 await assert.rejects(v.download('1','../key'));
});
test('Hatalı çıktı yayınlanmaz ve kilit bırakılır',async t=>{
 const {v}=await setup(t,async()=>{throw Error('tool');});
 await assert.rejects(v.create('cli'));
 const s=await v.status();assert.equal(s.busy,false);assert.equal(s.items.length,0);assert.equal(s.events[0].event,'create.failed');
});
test('Eş zamanlı iki işlem tek çıktı üretir',async t=>{
 const {v}=await setup(t);
 const results=await Promise.allSettled([v.create('a'),v.create('b')]);
 assert.equal(results.filter(r=>r.reason?.status===409).length,1);
});
test('İstanbul saati ve günlük tekrar koruması',async t=>{
 const {v}=await setup(t);
 const now=new Date('2026-12-05T23:01:00Z');
 assert.equal(schedule(now).kind,'weekly');
 assert.equal(schedule(new Date('2026-11-30T22:59:00Z')).due,false);
 await v.tick(now);await v.tick(now);assert.equal((await v.status()).items.length,1);
});
test('Uzak geri yükleme ve farklı hedef parametreleri reddedilir',()=>{
 assert.throws(()=>pgOptions('postgres://user@remote/test',true));
 assert.throws(()=>pgOptions('postgres://user@localhost/test?host=other',true));
});
test('Denetim izni tek başına yedek erişimi vermez',async t=>{
 const app=express(),pass=(req,res,next)=>next();
 app.use(buildBackupRouter({guard:pass,authenticate:(req,res,next)=>{req.auth={roles:['viewer']};next();},requirePermission:()=>pass},async()=>{throw Error();}));
 app.use((err,req,res,next)=>res.sendStatus(err.status||500));
 const server=app.listen(0,'127.0.0.1');await new Promise(ok=>server.once('listening',ok));t.after(()=>server.close());
 assert.equal((await fetch('http://127.0.0.1:'+server.address().port)).status,403);
});
test('Ay sonu ve yanlış anahtar',async t=>{
 assert.equal(schedule(new Date('2028-02-29T12:00:00Z')).kind,'monthly');
 const {v,config}=await setup(t);
 const name=await v.create('cli');
 await writeFile(config.BACKUP_KEY_FILE,'cd'.repeat(32));
 const changed=await vault(config);
 await assert.rejects(changed.verify('cli',name));
});

import {expired,notify,alertConfigured} from '../../src/modules/backups/protection.js';
import {symlink} from 'node:fs/promises';
test('Belge ve DB aynı şifreli arşivden ayrı hedefe açılır',async t=>{
 const {config}=await setup(t);
 const src=config.BACKUP_DOCUMENT_DIR=config.BACKUP_DIR+'-docs';
 const dest=config.RESTORE_DOCUMENT_DIR=config.BACKUP_DIR+'-restore';
 await mkdir(src);await mkdir(dest);await mkdir(join(src,'Çizimler'));
 const doc=join('Çizimler','A.pdf');
 await writeFile(join(src,doc),payload);
 const v=await vault(config,async(cmd,args,env,streams)=>{
  if(cmd==='pg_dump')await pipeline(Readable.from([payload]),...streams.output);
  if(cmd==='pg_restore')assert.deepEqual(await readFile(args.at(-1)),payload);
 });
 const name=await v.create('cli');
 assert.equal((await v.verify('cli',name)).documents,1);
 const target=await v.restore(name);
 assert.deepEqual(await readFile(join(dest,target,'documents',doc)),payload);
 assert.equal((await readFile(join(config.BACKUP_DIR,name))).includes('Çizimler'),false);
});
test('Boş belge dizini ve bağlantılar sessizce atlanmaz',async t=>{
 const {config}=await setup(t);
 const src=config.BACKUP_DOCUMENT_DIR=config.BACKUP_DIR+'-files';
 await mkdir(src);
 const v=await vault(config,async(cmd,args,env,streams)=>pipeline(Readable.from([payload]),...streams.output));
 await assert.rejects(v.create('cli'));
 await symlink(config.BACKUP_DIR,join(src,'outside'),'junction');
 await assert.rejects(v.create('cli'));
 assert.equal((await v.status()).items.length,0);
});
test('Kayıp ikinci kopya onarılır, bozuk kopya ezilmez',async t=>{
 const {config,v}=await setup(t);
 const dest=config.BACKUP_MIRROR_DIR=config.BACKUP_DIR+'-copy';
 await mkdir(dest);
 const now=new Date('2026-12-05T12:00:00Z');
 const name=await v.tick(now),path=join(dest,name);
 const original=await readFile(join(config.BACKUP_DIR,name));
 assert.deepEqual(await readFile(path),original);
 await rm(path);await v.tick(now);
 assert.deepEqual(await readFile(path),original);
 await writeFile(path,'bozuk');await assert.rejects(v.tick(now));
 assert.equal(await readFile(path,'utf8'),'bozuk');
});
test('Kopya hedefi erişilemezken yerel arşiv korunur',async t=>{
 const {config,v}=await setup(t);
 config.BACKUP_MIRROR_DIR=config.BACKUP_DIR;
 await assert.rejects(v.create('cli'));
 const data=await v.status();assert.equal(data.items.length,1);
 assert.equal(data.mirrorState,'unavailable');
});
test('Saklama önizlemesi manuel dosyayı korur ve ayrı kopyasız silmez',async t=>{
 const {config,v}=await setup(t);
 const day=new Date('2026-12-11T12:00:00Z');
 const old=await v.tick(new Date('2026-01-12T12:00:00Z'));
 const manual=await v.create('cli');await v.tick(day);
 assert.deepEqual(await v.prune(false,day),[old]);
 await assert.rejects(v.prune(true,day));
 config.BACKUP_MIRROR_DIR=config.BACKUP_DIR+'-mirror';await mkdir(config.BACKUP_MIRROR_DIR);
 await assert.rejects(v.prune(true,day),/BACKUP_PRUNE_THIRD_REQUIRED/);
 config.BACKUP_OFFSITE_DIR=config.BACKUP_DIR+'-third';await mkdir(config.BACKUP_OFFSITE_DIR);
 await v.prune(true,day);
 assert.ok((await v.status()).items.some(i=>i.name===manual));
 await assert.rejects(readFile(join(config.BACKUP_DIR,old)));
 assert.ok((await readFile(join(config.BACKUP_MIRROR_DIR,old))).length>0);
});
test('Haftalık ve aylık sınırlar',()=>{
 const name='-00000000-0000-4000-8000-0000';
 assert.equal(expired('weekly'+name+'20260104.erp','20260328'),false);
 assert.equal(expired('weekly'+name+'20260104.erp','20260329'),true);
 assert.equal(expired('monthly'+name+'20260131.erp','20270130'),false);
 assert.equal(expired('monthly'+name+'20260131.erp','20270131'),true);
});
const alertConfig={MAIL_ENABLED:'true',BREVO_API_KEY:'mock-api-key',MAIL_FROM:'erp@example.invalid',MAIL_FROM_NAME:'Admasol Havacılık',MAIL_REPLY_TO:'erp@example.invalid',BACKUP_ALERT_EMAIL:'erp@example.invalid',DATABASE_URL:'db-secret',BACKUP_KEY_FILE:'key-secret'};
test('Brevo alarmı yalnız yöneticiye ve güvenli içerikle gönderilir',async()=>{
 assert.equal(alertConfigured(alertConfig),true);
 assert.equal(await notify(alertConfig,'backup.failed',async(url,options)=>{
  assert.equal(url,'https://api.brevo.com/v3/smtp/email');
  assert.equal(options.headers['api-key'],'mock-api-key');
  const body=JSON.parse(options.body);
  assert.deepEqual(body.to,[{email:'erp@example.invalid'}]);
  assert.deepEqual(body.sender,{email:'erp@example.invalid',name:'Admasol Havacılık'});assert.deepEqual(body.replyTo,{email:'erp@example.invalid'});
  for(const secret of ['db-secret','key-secret','mock-api-key'])assert.equal(options.body.includes(secret),false);
  assert.equal(body.attachment,undefined);
  return {status:201,json:async()=>({messageId:'<test@example.invalid>'})};
 }),true);
});
test('Brevo alarmı eksik ayarda ağ isteği yapmaz',async()=>{
 const noSend=()=>{assert.fail('Ağ isteği yapılmamalı');};
 assert.equal(await notify({},'test',noSend),false);
 assert.equal(alertConfigured({...alertConfig,MAIL_ENABLED:'false'}),false);
 await assert.rejects(notify({...alertConfig,MAIL_ENABLED:'false'},'test',noSend),/ALERT_CONFIG/);
 await assert.rejects(notify({...alertConfig,BACKUP_ALERT_EMAIL:'bad'},'test',noSend),/ALERT_CONFIG/);
});
test('Brevo alarmı hata veya belirsiz sonuçta başarı sayılmaz',async()=>{
 await assert.rejects(notify(alertConfig,'test',async()=>({status:401})),/ALERT_FAILED/);
 await assert.rejects(notify(alertConfig,'test',async()=>({status:503})),/ALERT_OUTCOME_UNKNOWN/);
 await assert.rejects(notify(alertConfig,'test',async()=>{throw Error('timeout');}),/ALERT_OUTCOME_UNKNOWN/);
 await assert.rejects(notify(alertConfig,'test',async()=>({status:201,json:async()=>({})})),/ALERT_OUTCOME_UNKNOWN/);
});
test('Brevo alarmı bilinmeyen olayın ham içeriğini göndermez',async()=>{
 assert.equal(await notify(alertConfig,'sensitive-raw-event',async(url,options)=>{
  assert.equal(options.body.includes('sensitive-raw-event'),false);
  return {status:201,json:async()=>({messageId:'test'})};
 }),true);
});
test('Eski arşivlerin tümü ikinci hedefe sonradan da aktarılır',async t=>{
 const {v,config}=await setup(t);
 const a=await v.create('cli'),b=await v.create('cli','release');
 await mkdir(config.BACKUP_MIRROR_DIR=config.BACKUP_DIR+'-copy');
 assert.equal(await v.reconcile(),2);
 for(const n of [a,b])assert.deepEqual(await readFile(join(config.BACKUP_DIR,n)),await readFile(join(config.BACKUP_MIRROR_DIR,n)));
});
