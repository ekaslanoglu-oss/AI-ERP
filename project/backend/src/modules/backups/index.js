import {Router} from 'express';
import {HttpError} from '../../core/http-error.js';
import {vault} from './service.js';
export {vault} from './service.js';

export function buildBackupRouter({guard,authenticate,requirePermission},open=vault){
 const router=Router();
 router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();},guard,authenticate,requirePermission('audit.audit-logs.read'),
  (req,res,next)=>req.auth.roles.includes('system_admin')?next():next(new HttpError(403,'FORBIDDEN')));
 const handle=fn=>async(req,res,next)=>{
  try{await fn(await open(),req,res);}
  catch(e){next(e instanceof HttpError?e:new HttpError(503,'BACKUP_FAILED'));}
 };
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
