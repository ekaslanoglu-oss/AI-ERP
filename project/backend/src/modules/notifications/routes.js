import { Router } from 'express';
import { asyncHandler,commandContext,sendCommand } from '../../core/http.js';
// /api/v1/notifications: ayrı izin yoktur, oturum yeter; içerik kişinin izinlerine göre süzülür (K-134).
export function createNotificationsRouter(notifications,{guard,authenticate,requireSession}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate,requireSession);
 router.get('/notifications',asyncHandler(async(req,res)=>res.json(await notifications.list(req.auth,req.query))));
 router.post('/notifications/actions/mark-read',asyncHandler(async(req,res)=>sendCommand(res,await notifications.markRead(commandContext(req),req.body))));
 // Planlanan kaynaklar henüz yok.
 router.use(['/preferences','/tasks','/internal-requests'],(_req,res)=>res.status(501).json({error:'NOT_IMPLEMENTED'}));
 router.use((_req,res)=>res.status(404).json({error:'NOT_FOUND'}));
 return router;
}
