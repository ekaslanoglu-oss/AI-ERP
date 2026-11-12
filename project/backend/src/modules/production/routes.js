// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { PRODUCTION_PERMISSIONS as P } from './policies.js';
// /api/v1/production altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createProductionRouter(controller,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Parça kartı (Adım 09). Oluşturma sipariş onayında otomatik; silme yok.
 router.get('/parts',requirePermission(P.partsRead),controller.listParts);
 router.get('/parts/:id',requirePermission(P.partsRead),controller.getPart);
 router.post('/parts/:id/actions/update',requirePermission(P.partsUpdate),controller.updatePart);
 // İş emri (Adım 09): gruplu liste, ayrıntı, acil işareti.
 router.get('/work-orders',requirePermission(P.workOrdersRead),controller.listWorkOrders);
 // İş emri planı (Adım 10). plan-options, :id'den önce.
 router.get('/work-orders/plan-options',requirePermission(P.workOrdersRead),controller.planOptions);
 router.get('/work-orders/:id/plan',requirePermission(P.workOrdersRead),controller.getPlan);
 router.get('/work-orders/:id/plan-template',requirePermission(P.workOrdersUpdate),controller.planTemplate);
 router.get('/work-orders/:id/document',requirePermission(P.workOrdersRead),controller.planDocument);
 router.post('/work-orders/:id/actions/update-plan',requirePermission(P.workOrdersUpdate),controller.updatePlan);
 router.post('/work-orders/:id/actions/release',requirePermission(P.workOrdersRelease),controller.release);
 router.get('/work-orders/:id',requirePermission(P.workOrdersRead),controller.getWorkOrder);
 router.post('/work-orders/:id/actions/mark-urgent',requirePermission(P.workOrdersMarkUrgent),controller.markUrgent);
 // Henüz uygulanmamış kaynaklar.
 for(const path of ['/part-revisions','/routings','/boms','/operations']) router.use(path,(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / route tanımları. app.js bunu /api/v1/production altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici. Rota, reçete, operasyon 501.
 */
