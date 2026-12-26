import { Router } from 'express';
import { asyncHandler } from '../../core/http.js';
import { REPORT_PERMISSIONS } from './policies.js';
// /api/v1/reports: standart raporlar (K-137).
export function createReportsRouter(service,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Zamanlanmış / saklanan rapor işleri yok; Excel ve yazdırma tarayıcıda hazırlanır.
 router.use('/report-jobs',requirePermission(REPORT_PERMISSIONS.read),(_req,res)=>res.status(501).json({error:'NOT_IMPLEMENTED'}));
 router.get('/standard/:report',requirePermission(REPORT_PERMISSIONS.read),asyncHandler(async(req,res)=>res.json(await service.read(req.auth,req.params.report,req.query))));
 router.use((_req,res)=>res.status(404).json({error:'NOT_FOUND'}));
 return router;
}
