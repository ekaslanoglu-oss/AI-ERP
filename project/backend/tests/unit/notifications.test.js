import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createNotifications,markReadInput,sortAlerts } from '../../src/modules/notifications/index.js';
import { createNotificationsRouter } from '../../src/modules/notifications/routes.js';
import { requireSession } from '../../src/modules/auth/index.js';
const alert=(key,severity,date=null)=>({key,type:'x',severity,title:key,text:key,date});
test('Alerts: danger first, then the oldest date',()=>{
 assert.deepEqual(sortAlerts([alert('i','info','2026-01-01'),alert('w2','warning','2026-02-02'),alert('w0','warning'),alert('w1','warning','2026-01-01'),alert('d','danger')]).map(x=>x.key),['d','w1','w2','w0','i']);
});
test('Mark read input: keys required, limited and unique',()=>{
 assert.deepEqual(markReadInput({keys:['a','a','b']}),['a','b']);
 for(const body of [{},{keys:[]},{keys:'a'},{keys:[1]},{keys:['']},{keys:['x'.repeat(201)]},{keys:Array(3001).fill('a')}]) assert.throws(()=>markReadInput(body),/INVALID_KEYS/);
});
test('Sources are limited to permissions; a failing source is reported and does not hide the others',async()=>{
 const logs=[], read=[];
 const sources=[['Bir',['p.one'],async()=>[alert('a','info'),alert('b','danger')]],['İki',['p.two','p.other'],async()=>{throw new Error('gizli ayrıntı');}],
  ['Yasak',['p.none'],async()=>{read.push('yasak');return [alert('z','danger')];}],['Çok',['p.one'],async()=>Array.from({length:201},(_,i)=>alert('m'+i,'info'))]];
 const service=createNotifications({query:async()=>[{key:'a'}]},sources,{logger:{error:line=>logs.push(line)}});
 const result=await service.list({id:'1',permissions:['p.one','p.other']});
 assert.equal(result.items.length,202);assert.equal(result.unread,201);assert.equal(result.truncated,true);
 assert.deepEqual([result.items[0].key,result.items.find(x=>x.key==='a').read,result.failed,read],['b',true,['İki'],[]]);
 assert.equal(logs.length,1);assert.ok(!logs[0].includes('gizli'));
 await assert.rejects(service.list({id:'1',permissions:[]},{q:'x'}));
});
test('Routes need a session and a changed password, not a permission',async t=>{
 let auth=null;const app=express();
 app.use(createNotificationsRouter({list:async()=>({items:[]})},{guard:(_q,_s,n)=>n(),authenticate:(q,_s,n)=>{q.auth=auth;n();},requireSession}));
 app.use((e,_q,res,_n)=>res.status(e.status).json({error:e.code}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>server.close());
 const status=async path=>(await fetch(`http://127.0.0.1:${server.address().port}${path}`)).status;
 assert.equal(await status('/notifications'),401);
 auth={permissions:[],must_change_password:true};assert.equal(await status('/notifications'),403);
 auth={permissions:[],must_change_password:false};assert.equal(await status('/notifications'),200);
 assert.equal(await status('/tasks'),501);assert.equal(await status('/x'),404);
});
