// Test-only subprocess. Models IPC, runtime lease and port lifetime, not PG/auth.
import {createServer} from 'node:http';
import control from '../../config/active-state.cjs';
import managed from '../../config/managed-state.cjs';
const c=process.env,release=control.lock(c,'runtime');process.once('exit',release);
let pending=null;
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 res.setHeader('Content-Type','application/json');
 if(url.pathname==='/api/v1/health/maintenance')return res.end(JSON.stringify(managed.publicStatus(c,url.searchParams.get('id'),{online:true,supervised:true})));
 if(url.pathname==='/fixture-state')return res.end(JSON.stringify(control.publicState(c)));
 if(url.pathname==='/fixture-submit'&&req.method==='POST'){
  let data='';req.on('data',d=>data+=d);req.on('end',()=>{const m=JSON.parse(data);pending=res;process.send(m);});return;
 }
 res.statusCode=404;res.end('{}');
});
process.on('message',m=>{
 if(m.type==='managed-ack'&&pending){pending.end(JSON.stringify(m));pending=null;}
 if(['managed-drain','managed-stop'].includes(m.type))server.close(()=>process.exit(0));
});
process.on('disconnect',()=>server.close(()=>process.exit(0)));
server.listen(Number(c.PORT),'127.0.0.1',()=>process.send({type:'managed-ready'}));
