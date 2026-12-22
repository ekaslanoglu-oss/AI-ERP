// Runs on an independently prepared recovery host, even when ERP auth/DB is down.
// No production .env is loaded; operator must supply an explicit recovery-only config file.
import express from 'express';
import {readFile,appendFile} from 'node:fs/promises';
import {join,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {spawn} from 'node:child_process';
import {parse} from 'dotenv';
import {vault,backupNamePattern} from '../src/modules/backups/service.js';
import {createRecoveryJobs} from '../src/modules/backups/recovery-jobs.js';
import {HttpError} from '../src/core/http-error.js';
const actor='offline';
try{
 const configPath=process.argv[2];
 if(!configPath||!isAbsolute(configPath))throw Error('RECOVERY_CONFIG_REQUIRED');
 const config=parse(await readFile(configPath));
 const allowed=new Set(['RECOVERY_ENABLED','RECOVERY_CLUSTER_ID','RECOVERY_SOURCE_CLUSTER_ID','RESTORE_LOCAL_URL','RESTORE_DOCUMENT_DIR','RECOVERY_UPLOAD_MAX_BYTES','BACKUP_DIR','BACKUP_KEY_FILE','RECOVERY_WORKSPACE_ENABLED','RECOVERY_WORKSPACE_PORT']);
 if(Object.keys(config).some(k=>!allowed.has(k))||config.RECOVERY_ENABLED!=='true'||!config.RECOVERY_SOURCE_CLUSTER_ID)throw Error('OFFLINE_CONFIG_INVALID');
 const open=()=>vault(config);
 const v=await open();await v.recoveryReady();
 const jobs=await createRecoveryJobs(config,open,{audit:(event,job)=>appendFile(join(config.BACKUP_DIR,'offline-recovery-audit.jsonl'),JSON.stringify({at:new Date().toISOString(),event,id:job.id,name:job.name,status:job.status,result:job.result??null,preparation:job.preparation??null,error:job.error??null})+'\n',{mode:0o600})});
 const token=randomBytes(32).toString('hex');
 const app=express();app.disable('x-powered-by');
 const port=17642,host='127.0.0.1:'+port,origin='http://'+host;
 app.use((req,res,next)=>{
  res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});
  if(req.get('Host')!==host||(req.get('Origin')&&req.get('Origin')!==origin))return res.sendStatus(403);
  next();
 });
 for(const [url,name] of [['/','index.html'],['/console.js','console.js'],['/console.css','console.css']])app.get(url,(req,res)=>res.sendFile(name,{root:fileURLToPath(new URL('./recovery-console/',import.meta.url))}));
 app.use('/api',(req,res,next)=>{
  const supplied=req.get('X-Recovery-Token')||'';
  if(Buffer.byteLength(supplied)!==Buffer.byteLength(token)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(token))||(!['GET','HEAD'].includes(req.method)&&req.get('Origin')!==origin))return res.status(403).json({error:'ACCESS_DENIED'});
  next();
 },express.json({limit:'8kb'}));
 const handle=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(e){next(e);}};
 app.get('/api/ready',handle(async(req,res)=>res.json(await jobs.ready())));
 app.get('/api/backups',handle(async(req,res)=>res.json({items:(await (await open()).status()).items})));
 app.get('/api/jobs',handle(async(req,res)=>res.json({jobs:await jobs.list(actor)})));
 app.get('/api/jobs/:id/preview',handle(async(req,res)=>res.json(await jobs.preview(actor,req.params.id))));
 const confirmed=req=>{if(req.body?.confirmed!==true)throw new HttpError(400,'INVALID_INPUT');return req.params.id;};
 app.post('/api/jobs/:id/prepare',handle(async(req,res)=>res.status(202).json(await jobs.prepare(actor,confirmed(req)))));
 app.post('/api/jobs/:id/workspace/open',handle(async(req,res)=>res.json(await jobs.openWorkspace(actor,confirmed(req)))));
 app.post('/api/jobs/:id/workspace/close',handle(async(req,res)=>res.json(await jobs.closeWorkspace(actor,confirmed(req)))));
 app.put('/api/jobs/:id/upload/:name',handle(async(req,res)=>{
  if(req.get('Content-Type')!=='application/octet-stream')throw new HttpError(400,'INVALID_INPUT');
  res.status(201).json(await jobs.upload(actor,req.params.id,req.params.name,req,Number(req.get('Content-Length'))));
 }));
 app.delete('/api/jobs/:id/upload',handle(async(req,res)=>{await jobs.removeUpload(actor,req.params.id);res.sendStatus(204);}));
 app.post('/api/verify',handle(async(req,res)=>res.json(await jobs.verify(actor,req.body||{}))));
 app.post('/api/jobs',handle(async(req,res)=>{
  if(req.body?.confirmed!==true||typeof req.body?.name!=='string'||!backupNamePattern.test(req.body.name))throw new HttpError(400,'INVALID_INPUT');
  res.status(202).json(await jobs.start(actor,req.body));
 }));
 app.use((err,req,res,next)=>{if(res.headersSent)return next(err);res.status(err instanceof HttpError?err.status:503).json({error:err instanceof HttpError?err.code:'RECOVERY_FAILED'});});
 const server=app.listen(port,'127.0.0.1',()=>{console.log('ADMASOL Kurtarma Merkezi: '+origin);console.log('Bu oturuma özel erişim kodu (yalnız yerel tarayıcıya girin): '+token);console.log('İşlem sürerken pencereyi kapatmayın.');if(process.platform==='win32'){const browser=spawn('cmd.exe',['/d','/c','start','','http://127.0.0.1:17642'],{stdio:'ignore',windowsHide:true});browser.on('error',()=>{});}});
 server.on('error',()=>{console.error('Kurtarma merkezi başlatılamadı. Yerel portu kontrol edin.');process.exitCode=1;});
}catch{console.error('Kurtarma merkezi başlatılamadı. Ayrı yapılandırmayı, arşiv anahtarını, dizinleri ve küme kimliklerini kontrol edin.');process.exitCode=1;}
