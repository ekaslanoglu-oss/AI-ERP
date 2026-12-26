// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { PURCHASING_PERMISSIONS as P } from './policies.js';
// Tanım listesi bağlayıcı.
import { mountDefinition } from '../../core/definitions.js';
// /api/v1/purchasing altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createPurchasingRouter(controller,{guard,authenticate,requirePermission},qualityRequirements) {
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
 // Onay kanıtı belgeleri (K-100): tedarikçi kartı güncelleme izniyle.
 router.post('/suppliers/:id/certificates',requirePermission(P.suppliersUpdate),controller.addCertificate);
 router.post('/suppliers/:id/certificates/:certificateId/actions/update',requirePermission(P.suppliersUpdate),controller.updateCertificate);
 router.post('/suppliers/:id/certificates/:certificateId/actions/remove',requirePermission(P.suppliersUpdate),controller.removeCertificate);
 // Tedarikçi değerlendirme (K-100). metrics, :id'den önce tanımlanır.
 router.get('/evaluations',requirePermission(P.evaluationsRead),controller.listEvaluations);
 router.get('/evaluations/metrics',requirePermission(P.evaluationsRead),controller.evaluationMetrics);
 router.get('/evaluations/:id',requirePermission(P.evaluationsRead),controller.getEvaluation);
 router.post('/evaluations',requirePermission(P.evaluationsRecord),controller.createEvaluation);
 router.post('/evaluations/:id/actions/update',requirePermission(P.evaluationsRecord),controller.updateEvaluation);
 router.post('/evaluations/:id/actions/complete',requirePermission(P.evaluationsRecord),controller.completeEvaluation);
 // Satın alma talepleri (K-087).
 router.get('/requests',requirePermission(P.requestsRead),controller.listRequests);
 router.get('/requests/:id',requirePermission(P.requestsRead),controller.getRequest);
 router.post('/requests/:id/actions/order',requirePermission(P.requestsApprove),controller.orderRequest);
 router.post('/requests/:id/actions/cancel',requirePermission(P.requestsApprove),controller.cancelRequest);
 // Satın alma siparişleri (K-099). receivable-lines ve :id/document, :id'den önce tanımlanır.
 router.get('/orders',requirePermission(P.ordersRead),controller.listOrders);
 router.get('/orders/receivable-lines',(req,res,next)=>requirePermission(req.auth?.permissions?.includes(P.ordersRead)?P.ordersRead:P.lotsReceive)(req,res,next),controller.receivableOrderLines);
 router.get('/orders/step-options',requirePermission(P.ordersCreate),controller.orderStepOptions);
 router.get('/orders/:id/document',requirePermission(P.ordersRead),controller.orderDocument);
 router.get('/orders/:id',requirePermission(P.ordersRead),controller.getOrder);
 router.post('/orders',requirePermission(P.ordersCreate),controller.createOrder);
 router.post('/orders/:id/actions/update',requirePermission(P.ordersCreate),controller.updateOrder);
 router.post('/orders/:id/actions/approve',requirePermission(P.ordersApprove),controller.approveOrder);
 router.post('/orders/:id/actions/return-to-draft',requirePermission(P.ordersApprove),controller.returnOrderToDraft);
 router.post('/orders/:id/actions/send',requirePermission(P.ordersApprove),controller.sendOrder);
 // Gerçekleşen fiyat (K-110): yalnız teslim alınmış sipariş; sipariş açan yetki.
 router.post('/orders/:id/actions/set-prices',requirePermission(P.ordersCreate),controller.setOrderPrices);
 // Hizmet kalemi tamamlandı (K-111): sipariş açan yetki.
 router.post('/orders/:id/actions/complete-service',requirePermission(P.ordersCreate),controller.completeOrderService);
 router.post('/orders/:id/actions/cancel',requirePermission(P.ordersApprove),controller.cancelOrder);
 // Tedarikçi teklifleri (K-112). compare ve :id/document, :id'den önce tanımlanır. Seçim sipariş açtığı için sipariş oluşturma iznini de ister.
 router.get('/supplier-quotes',requirePermission(P.quotesRead),controller.listSupplierQuotes);
 router.get('/supplier-quotes/compare',requirePermission(P.quotesRead),controller.compareSupplierQuotes);
 router.get('/supplier-quotes/:id/document',requirePermission(P.quotesRead),controller.supplierQuoteDocument);
 router.get('/supplier-quotes/:id',requirePermission(P.quotesRead),controller.getSupplierQuote);
 router.post('/supplier-quotes',requirePermission(P.quotesCreate),controller.createSupplierQuote);
 router.post('/supplier-quotes/:id/actions/add-supplier',requirePermission(P.quotesCreate),controller.addSupplierToQuote);
 router.post('/supplier-quotes/:id/actions/request',requirePermission(P.quotesCreate),controller.requestSupplierQuote);
 router.post('/supplier-quotes/:id/actions/answer',requirePermission(P.quotesCreate),controller.answerSupplierQuote);
 router.post('/supplier-quotes/:id/actions/select',requirePermission(P.quotesSelect),requirePermission(P.ordersCreate),controller.selectSupplierQuote);
 router.post('/supplier-quotes/:id/actions/cancel',requirePermission(P.quotesCreate),controller.cancelSupplierQuote);
 // Tedarikçi proses onay kayıtları (K-113): talep / onay-ret / geri alma ayrı izinler.
 router.get('/supplier-approvals',requirePermission(P.processApprovalsRead),controller.listSupplierApprovals);
 router.get('/supplier-approvals/:id',requirePermission(P.processApprovalsRead),controller.getSupplierApproval);
 router.post('/supplier-approvals',requirePermission(P.processApprovalsCreate),controller.createSupplierApproval);
 router.post('/supplier-approvals/:id/actions/approve',requirePermission(P.approvalsApprove),controller.approveSupplierApproval);
 router.post('/supplier-approvals/:id/actions/reject',requirePermission(P.approvalsApprove),controller.rejectSupplierApproval);
 router.post('/supplier-approvals/:id/actions/revoke',requirePermission(P.processApprovalsRevoke),controller.revokeSupplierApproval);
 // Kalite şartları listesi (K-144; Tanımlar ekranı ve sipariş formu).
 mountDefinition(router,'/quality-requirements',qualityRequirements,{read:P.ordersRead,update:P.qualityRequirementsManage},{requirePermission});
 // Planlanan kaynaklar 501 (sahte başarı yok). Mal kabul stock modülündedir (/stock/lots/receive, sipariş kalemiyle).
 for(const path of ['/goods-receipts'])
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
 * Tedarikçi değerlendirme: okuma / kayıt ayrı izin (purchasing.evaluations.*); sertifikalar tedarikçi kartı güncelleme izniyle.
 * Onay durumu ayrı izinle değişir (purchasing.supplier-approvals.approve; contract.json'daki onay eylemi). Satın alma siparişi: okuma / taslak / onay-gönderim-iptal
 * ayrı izinler; bekleyen kalemler (fiyatsız) depo mal kabul izniyle de okunur. Tedarikçi teklifi (K-112): okuma / isteme-cevap-iptal / seçim ayrı izinler.
 * Diğer purchasing kaynakları 501.
 */
