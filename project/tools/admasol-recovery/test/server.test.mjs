import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecoveryServer} from '../server.mjs';
import {createServer} from 'node:net';
async function port(){const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
test('localhost header, token, origin, verify binding, single job and no passwords in status',async t=>{
 const p=await port();let release;const wait=new Promise(r=>release=r);let restoreCalls=0;
 const v={spec:{archive:'secret path'},verified:{name:'archive.erp',documents:0,sha256:'a'.repeat(64)}};
 const run=createRecoveryServer({port:p,onVerify:async()=>{await wait;return v;},onRestore:async(input,progress)=>{restoreCalls++;progress({phase:'initialize',folder:'/fresh'});return {status:'restored',documentFiles:[],database:{compatible:true},postgres:{stopped:true}};}});
 await new Promise(r=>run.server.listen(p,'127.0.0.1',r));t.after(()=>new Promise(r=>run.server.close(r)));
 const headers={'X-Recovery-Token':run.token,'Content-Type':'application/json',Origin:run.origin};
 const get=()=>fetch(run.origin+'/api/status',{headers}).then(r=>r.json());
 const post=(path,body,h=headers)=>fetch(run.origin+path,{method:'POST',headers:h,body:JSON.stringify(body)});
 assert.equal((await fetch(run.origin+'/')).status,200);
 assert.equal((await fetch(run.origin+'/api/status')).status,403);
 assert.equal((await post('/api/verify',{}, {...headers,Origin:'http://evil.test'})).status,403);
 assert.equal((await post('/api/restore',{})).status,400);
 assert.equal((await post('/api/verify',{})).status,202);
 assert.equal((await post('/api/verify',{})).status,409);
 release();let s;for(let i=0;i<40;i++){s=await get();if(s.phase==='verified')break;await new Promise(r=>setTimeout(r,5));}assert.equal(s.phase,'verified');assert.ok(!JSON.stringify(s).includes('secret path'));
 assert.equal((await post('/api/restore',{verificationId:'fake',confirmed:true})).status,400);
 assert.equal((await post('/api/restore',{verificationId:s.verificationId,confirmed:true,adminPassword:'adminsecret',appPassword:'appsecret'})).status,202);
 assert.equal((await post('/api/restore',{verificationId:s.verificationId,confirmed:true})).status!==202,true);
 s=await get();assert.equal(restoreCalls,1);assert.ok(!JSON.stringify(s).includes('adminsecret'));assert.ok(!JSON.stringify(s).includes('appsecret'));
});
