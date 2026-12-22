import {publicStatus as pitrStatus} from '../../../pitr/status.mjs';
import managed from '../../../config/managed-state.cjs';
import {supervised,submission} from './managed-bridge.js';
import control from '../../../config/active-state.cjs';
import {Router} from 'express';
import {HttpError} from '../../core/http-error.js';
import {vault,backupNamePattern} from './service.js';
import {createRecoveryJobs} from './recovery-jobs.js';
import {appendAudit,appendAccess} from '../../core/audit/append.js';
import {createSnapshotAccess} from './document-snapshots.js';
import {combinedHistory} from './history.js';
export {vault} from './service.js';

export function buildBackupRouter({guard,authenticate,requirePermission,confirmRecovery,db,managedBridge={supervised,submission}},open=vault,openJobs){
 const router=Router();
 router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();},guard,authenticate,requirePermission('audit.audit-logs.read'),
  (req,res,next)=>req.auth.roles.includes('system_admin')?next():next(new HttpError(403,'FORBIDDEN')));
 const handle=fn=>async(req,res,next)=>{
  try{await fn(await open(),req,res);}
  catch(e){next(e instanceof HttpError?e:new HttpError(503,'BACKUP_FAILED'));}
 };
 // A separate permission and password challenge protect recovery. No endpoint targets the current ERP database.
 const recovery=Router();
 const jobId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
 const jobs=openJobs||(()=>createRecoveryJobs(control.resolve(process.env),open,{audit:async(event,job)=>{
  if(!db)throw new HttpError(503,'RECOVERY_DISABLED');
  await db.transaction(t=>appendAudit(t,{action:'backup.recovery.'+event,entityType:'core.backup_recovery',entityId:job.id,actorId:job.actor,requestId:job.id,after:{name:job.name,source:job.source,status:job.status,result:job.result??null,preparation:job.preparation??null,error:job.error??null}}));
 }}));
 const recoveryHandle=fn=>async(req,res,next)=>{try{await fn(await jobs(),req,res);}catch(e){next(e instanceof HttpError?e:new HttpError(503,'RECOVERY_FAILED'));}};
 recovery.use(requirePermission('backups.recovery.execute'));
 recovery.get('/ready',recoveryHandle(async(j,req,res)=>res.json({...await j.ready(),activation:control.publicState(process.env)})));
 recovery.get('/jobs',recoveryHandle(async(j,req,res)=>res.json({jobs:await j.list(req.auth.id)})));
 recovery.get('/jobs/:id',recoveryHandle(async(j,req,res)=>res.json(await j.get(req.auth.id,req.params.id))));
 recovery.get('/jobs/:id/preview',recoveryHandle(async(j,req,res)=>res.json(await j.preview(req.auth.id,req.params.id))));
 const queryOptions=req=>({q:req.query.q??'',page:Number(req.query.page??0),limit:Number(req.query.limit??50)});
 const attachment=(res,result)=>{res.attachment(result.name);res.set('Content-Type','application/octet-stream');res.set('X-Content-Type-Options','nosniff');res.send(result.bytes);};
 recovery.get('/jobs/:id/documents',recoveryHandle(async(j,req,res)=>res.json(await j.documentEntries(req.auth.id,req.params.id,queryOptions(req)))));
 recovery.get('/jobs/:id/document',recoveryHandle(async(j,req,res)=>attachment(res,await j.documentFile(req.auth.id,req.params.id,req.query.name,req.query.sha256))));
 recovery.get('/jobs/:id/compare',recoveryHandle(async(j,req,res)=>res.json(await j.compare(req.auth.id,req.params.id))));
 const snapshots=()=>createSnapshotAccess(control.resolve(process.env));
 const snapshotHandle=fn=>async(req,res,next)=>{try{await fn(snapshots(),req,res);}catch(e){next(e instanceof HttpError?e:new HttpError(503,'RECOVERY_DOCUMENT_UNAVAILABLE'));}};
 const snapshotAccess=async(req,id,purpose)=>{
  if(!db)throw new HttpError(503,'RECOVERY_DOCUMENT_UNAVAILABLE');
  await db.transaction(t=>appendAccess(t,{resourceType:'core.historical_documents',resourceId:id,purpose,userId:req.auth.id}));
 };
 recovery.get('/documents/snapshots',snapshotHandle(async(s,req,res)=>res.json(await s.list(queryOptions(req).page))));
 recovery.get('/documents/snapshots/history',snapshotHandle(async(s,req,res)=>{const q=queryOptions(req);const result=await s.history(q.q,q.page);await snapshotAccess(req,'history','Dosya bazında geçmiş belge araması');res.json(result);}));
 recovery.get('/documents/snapshots/:id',snapshotHandle(async(s,req,res)=>{const result=await s.browse(req.params.id,queryOptions(req));await snapshotAccess(req,req.params.id,'Geçmiş belge listesi');res.json(result);}));
 recovery.get('/documents/snapshots/:id/file',snapshotHandle(async(s,req,res)=>{const result=await s.file(req.params.id,req.query.name,req.query.sha256);await snapshotAccess(req,req.params.id,'Geçmiş belge güvenli okuma');attachment(res,result);}));

 const confirmedJob=async(req)=>{
  const id=req.params.id;
  if(!jobId.test(id)||req.body?.confirmed!==true)throw new HttpError(400,'INVALID_INPUT');
  if(!confirmRecovery)throw new HttpError(503,'RECOVERY_DISABLED');
  await confirmRecovery(req,id);return id;
 };
 recovery.get('/activation',(req,res,next)=>{try{res.json({...control.publicState(process.env),managed:managedBridge.supervised()});}catch{next(new HttpError(503,'RECOVERY_FAILED'));}});
 recovery.post('/jobs/:id/activation-approval',recoveryHandle(async(j,req,res)=>{
  if(!control.enabled(process.env))throw new HttpError(503,'ACTIVATION_DISABLED');
  const id=await confirmedJob(req);if(req.body?.lossAccepted!==true)throw new HttpError(400,'INVALID_INPUT');
  const job=await j.get(req.auth.id,id);
  try{const ticket=control.issue(process.env,job,req.auth.id);res.status(201).json({id:ticket.id,expiresAt:ticket.expiresAt});}catch{throw new HttpError(409,'ACTIVATION_INVALID_JOB');}
 }));
 // Managed requests reuse the password challenge and job ownership. The supervisor
 // accepts only a validated ticket or a generation-bound rollback, never an arbitrary database.
 const managementInput=req=>{
  const b=req.body;
  if(!b||!managed.isId(b.operationId)||!Number.isSafeInteger(b.generation)||b.generation<0||b.confirmed!==true||b.lossAccepted!==true)throw new HttpError(400,'INVALID_INPUT');
  if(!managedBridge.supervised())throw new HttpError(503,'MANAGED_DISABLED');
  const state=control.publicState(process.env);
  if(state.phase!=='ready'||state.generation!==b.generation)throw new HttpError(409,'MANAGED_REJECTED');
  return {id:b.operationId,generation:b.generation,actor:String(req.auth.id)};
 };
 recovery.post('/jobs/:id/managed-activate',recoveryHandle(async(j,req,res)=>{
  const command=managementInput(req),id=await confirmedJob(req);
  const job=await j.get(req.auth.id,id);
  if(job.workspace?.running||job.preparation?.status==='preparing')throw new HttpError(409,'RECOVERY_WORKSPACE_BUSY');
  let approval;try{approval=control.issue(process.env,job,req.auth.id);}catch{throw new HttpError(409,'ACTIVATION_INVALID_JOB');}
  res.status(202).json(await managedBridge.submission({...command,action:'activate',ticket:approval.id}));
 }));
 recovery.post('/managed-rollback',recoveryHandle(async(_j,req,res)=>{
  const command=managementInput(req);
  if(!control.publicState(process.env).previousDatabase)throw new HttpError(409,'MANAGED_REJECTED');
  if(!confirmRecovery)throw new HttpError(503,'RECOVERY_DISABLED');
  await confirmRecovery(req,command.id);
  res.status(202).json(await managedBridge.submission({...command,action:'rollback'}));
 }));
 recovery.post('/jobs/:id/prepare',recoveryHandle(async(j,req,res)=>res.status(202).json(await j.prepare(req.auth.id,await confirmedJob(req)))));
 recovery.post('/jobs/:id/workspace/open',recoveryHandle(async(j,req,res)=>res.json(await j.openWorkspace(req.auth.id,await confirmedJob(req)))));
 recovery.post('/jobs/:id/workspace/close',recoveryHandle(async(j,req,res)=>res.json(await j.closeWorkspace(req.auth.id,await confirmedJob(req)))));
 recovery.post('/jobs/:id/upload-session',recoveryHandle(async(j,req,res)=>res.json(await j.beginUpload(req.auth.id,req.params.id,req.body||{}))));
 recovery.put('/jobs/:id/upload-chunk/:offset',recoveryHandle(async(j,req,res)=>{
  if(req.get('Content-Type')!=='application/octet-stream'||!/^\d+$/.test(req.params.offset))throw new HttpError(400,'INVALID_INPUT');
  res.json(await j.appendChunk(req.auth.id,req.params.id,Number(req.params.offset),req,Number(req.get('Content-Length'))));
 }));
 recovery.put('/jobs/:id/upload/:name',recoveryHandle(async(j,req,res)=>{
  if(req.get('Content-Type')!=='application/octet-stream')throw new HttpError(400,'INVALID_INPUT');
  res.status(201).json(await j.upload(req.auth.id,req.params.id,req.params.name,req,Number(req.get('Content-Length'))));
 }));
 recovery.delete('/jobs/:id/upload',recoveryHandle(async(j,req,res)=>{await j.removeUpload(req.auth.id,req.params.id);res.sendStatus(204);}));
 recovery.post('/verify',recoveryHandle(async(j,req,res)=>res.json(await j.verify(req.auth.id,req.body||{}))));
 recovery.post('/jobs',recoveryHandle(async(j,req,res)=>{
  const {id,name,source,confirmed}=req.body||{};
  if(typeof id!=='string'||typeof name!=='string'||!jobId.test(id)||!backupNamePattern.test(name)||!['server','upload'].includes(source)||confirmed!==true)throw new HttpError(400,'INVALID_INPUT');
  if(!confirmRecovery)throw new HttpError(503,'RECOVERY_DISABLED');
  await confirmRecovery(req,id);
  res.status(202).json(await j.start(req.auth.id,{id,name,source}));
 }));
 recovery.get('/history',async(req,res,next)=>{try{res.json(await combinedHistory({vault:await open(),db,config:control.resolve(process.env),actor:String(req.auth.id),includeRecovery:true}));}catch(e){next(new HttpError(503,'BACKUP_FAILED'));}});
 router.use('/recovery',recovery);
 router.get('/history',handle(async(v,req,res)=>res.json(await combinedHistory({vault:v,db,config:{},actor:String(req.auth.id),includeRecovery:false}))));
 router.get('/pitr/status',requirePermission('backups.recovery.execute'),async(req,res)=>res.json(await pitrStatus(process.env)));
 router.get('/',handle(async(v,req,res)=>res.json(await v.status())));
 router.post('/',handle(async(v,req,res)=>{
  const id=req.get('Idempotency-Key');
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id))throw new HttpError(400,'INVALID_INPUT');
  res.json({name:await v.create(String(req.auth.id),'manual',id)});
 }));
 router.post('/:name/verify',handle(async(v,req,res)=>res.json(await v.verify(String(req.auth.id),req.params.name))));
 router.get('/:name/download',handle(async(v,req,res)=>res.download(await v.download(String(req.auth.id),req.params.name),req.params.name)));
 return router;
}
export {notify} from './protection.js';
export {pgOptions,tool} from './service.js';
