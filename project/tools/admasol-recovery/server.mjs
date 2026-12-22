import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {verify,restore} from './recovery.mjs';
const files={
 '/':['index.html','text/html; charset=utf-8'],
 '/app.js':['app.js','text/javascript; charset=utf-8'],
 '/style.css':['style.css','text/css; charset=utf-8']
};
const body=async req=>{
 if(req.headers['content-type']!=='application/json')throw Error('REQUEST_INVALID');
 let n=0;const chunks=[];
 for await(const chunk of req){n+=chunk.length;if(n>16384)throw Error('REQUEST_TOO_LARGE');chunks.push(chunk);}
 const v=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('REQUEST_INVALID');return v;
};
const code=e=>/^[A-Z][A-Z0-9_]{2,80}$/.test(e?.message||'')?e.message:'RECOVERY_FAILED';
const trimmed=r=>r?{...r,documentFiles:r.documentFiles?.slice(0,100),documentFileCount:r.documentFiles?.length??0}:null;
export function createRecoveryServer({port=17643,onVerify=verify,onRestore=restore}={}){
 const token=randomBytes(32).toString('hex'),host='127.0.0.1:'+port,origin='http://'+host;
 let verification=null,verificationId=null,state={phase:'idle',busy:false};
 const api=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj));};
 const authenticate=req=>{const h=req.headers['x-recovery-token'];return typeof h==='string'&&Buffer.byteLength(h)===64&&timingSafeEqual(Buffer.from(h),Buffer.from(token));};
 const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  try{
   if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin)return api(res,403,{error:'ACCESS_DENIED'});
   if(req.method==='GET'&&Object.hasOwn(files,req.url)){
    const [name,mime]=files[req.url];const bytes=await readFile(new URL('./public/'+name,import.meta.url));res.writeHead(200,{'Content-Type':mime});return res.end(bytes);
   }
   if(!authenticate(req)||req.method!=='GET'&&req.headers.origin!==origin)return api(res,403,{error:'ACCESS_DENIED'});
   if(req.method==='GET'&&req.url==='/api/status')return api(res,200,{...state,verificationId,verified:verification?.verified??null,defaults:{outputParent:homedir(),pgBin:process.platform==='win32'?'C:\\Program Files\\PostgreSQL\\17\\bin':'/usr/lib/postgresql/17/bin',port:55433}});
   if(req.method==='POST'&&['/api/verify','/api/restore'].includes(req.url)){
    if(state.busy)return api(res,409,{error:'BUSY'});
    const input=await body(req);
    if(state.busy)return api(res,409,{error:'BUSY'});
    if(req.url==='/api/verify'){
     verification=null;verificationId=null;state={phase:'verifying',busy:true};
     void Promise.resolve().then(()=>onVerify(input)).then(v=>{verification=v;verificationId=randomUUID();state={phase:'verified',busy:false};},err=>{state={phase:'failed',error:code(err),busy:false};});
     return api(res,202,{accepted:true});
    }
    if(!verification||!verificationId||input.verificationId!==verificationId||input.confirmed!==true)return api(res,400,{error:'VERIFY_FIRST'});
    const selected=verification;verification=null;verificationId=null;
    state={phase:'preflight',busy:true,archive:selected.verified};
    // No raw passwords, key contents or DB URLs in HTTP status or logs.
    void Promise.resolve().then(()=>onRestore({verification:selected,...{outputParent:input.outputParent,pgBin:input.pgBin,port:input.port,adminPassword:input.adminPassword,appPassword:input.appPassword,confirmed:input.confirmed}},p=>{state={...state,phase:p.phase,folder:p.folder};})).then(r=>{state={phase:'complete',busy:false,report:trimmed(r)};},err=>{state={phase:'failed',busy:false,error:code(err),report:trimmed(err.report)};}).finally(()=>{input.adminPassword='';input.appPassword='';});
    return api(res,202,{accepted:true});
   }
   return api(res,404,{error:'NOT_FOUND'});
  }catch(e){if(!res.headersSent)api(res,400,{error:code(e)});else res.end();}
 });
 server.requestTimeout=30000;server.headersTimeout=10000;server.maxHeadersCount=32;
 return {server,token,host,origin,busy:()=>state.busy};
}
