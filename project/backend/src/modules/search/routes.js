import { Router } from 'express';
import { asyncHandler } from '../../core/http.js';
// /api/v1/search: ayrı izin yoktur, oturum yeter; sonuçlar kişinin izinlerine göre süzülür (K-135).
export function createSearchRouter(service,{guard,authenticate,requireSession}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate,requireSession);
 router.get('/search',asyncHandler(async(req,res)=>res.json(await service.search(req.auth,req.query))));
 // Kayıtlı süzgeçler henüz yok.
 router.use('/saved-filters',(_req,res)=>res.status(501).json({error:'NOT_IMPLEMENTED'}));
 router.use((_req,res)=>res.status(404).json({error:'NOT_FOUND'}));
 return router;
}
