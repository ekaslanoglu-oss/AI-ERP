import { Router } from 'express';
import { createAuthController } from './controller.js';
import { requirePermission } from './policies.js';
import { AuthError } from './errors.js';
export function createAuthRouter(service,config) {
 const router=Router();
 const controller=createAuthController(service,config);
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 // Özel header tüm çağrılarda zorunlu; mutasyon ayrıca güvenilir Origin ister.
 router.use((req,_res,next)=>{
  const origin=req.get('Origin');
  if(req.method!=='OPTIONS' && (req.get('X-ERP-Request')!=='1' ||
    (origin && !config.origins.includes(origin)) ||
    (!['GET','HEAD'].includes(req.method) && !config.origins.includes(origin))))
    return next(new AuthError(403,'CSRF_REJECTED'));
  next();
 });
 router.post('/login',controller.login);
 router.post('/logout',controller.logout); // Tekrar çağırmak güvenli.
 router.get('/me',controller.authenticate,controller.me);
 router.get('/permissions',controller.authenticate,requirePermission('system.permissions.read'),controller.permissions);
 return router;
}
