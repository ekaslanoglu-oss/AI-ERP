// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { PURCHASING_PERMISSIONS as P } from './policies.js';
// /api/v1/purchasing altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createPurchasingRouter(controller,{guard,authenticate,requirePermission}) {
 const router=Router();
 // Tedarikçi verisi önbelleğe alınmaz.
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Tedarikçiler. code-preview, :id'den önce tanımlanır.
 router.get('/suppliers',requirePermission(P.suppliersRead),controller.listSuppliers);
 router.get('/suppliers/code-preview',requirePermission(P.suppliersCreate),controller.supplierCodePreview);
 router.get('/suppliers/:id',requirePermission(P.suppliersRead),controller.getSupplier);
 router.post('/suppliers',requirePermission(P.suppliersCreate),controller.createSupplier);
 router.post('/suppliers/:id/actions/update',requirePermission(P.suppliersUpdate),controller.updateSupplier);
 router.post('/suppliers/:id/actions/set-approval',requirePermission(P.approvalsApprove),controller.setSupplierApproval);
 // Satın alma talepleri (K-087).
 router.get('/requests',requirePermission(P.requestsRead),controller.listRequests);
 router.get('/requests/:id',requirePermission(P.requestsRead),controller.getRequest);
 router.post('/requests/:id/actions/order',requirePermission(P.requestsApprove),controller.orderRequest);
 router.post('/requests/:id/actions/cancel',requirePermission(P.requestsApprove),controller.cancelRequest);
 // Planlanan kaynaklar 501 (sahte başarı yok).
 for(const path of ['/supplier-approvals','/evaluations','/supplier-quotes','/orders','/goods-receipts'])
  router.use(path,(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 // Diğer her şey 404 (tedarikçi silinmez, pasife alınır).
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / route tanımları. app.js bunu /api/v1/purchasing altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici.
 * Onay durumu ayrı izinle değişir (purchasing.supplier-approvals.approve; contract.json'daki onay eylemi). Diğer purchasing kaynakları 501.
 */
