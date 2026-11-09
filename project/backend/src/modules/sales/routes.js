// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { SALES_PERMISSIONS as P } from './policies.js';
// /api/v1/sales altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createSalesRouter(controller,{guard,authenticate,requirePermission}) {
 // Yeni route grubu.
 const router=Router();
 // Müşteri verisi önbelleğe alınmaz.
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 // CSRF, sonra oturum.
 router.use(guard,authenticate);
 // Müşteriler. code-preview, :id'den önce tanımlanır.
 router.get('/customers',requirePermission(P.customersRead),controller.listCustomers);
 router.get('/customers/code-preview',requirePermission(P.customersCreate),controller.codePreview);
 router.get('/customers/:id',requirePermission(P.customersRead),controller.getCustomer);
 router.post('/customers',requirePermission(P.customersCreate),controller.createCustomer);
 router.post('/customers/:id/actions/update',requirePermission(P.customersUpdate),controller.updateCustomer);
 // Müşteri şartları.
 router.get('/customer-requirements',requirePermission(P.requirementsRead),controller.listRequirements);
 router.get('/customer-requirements/:id',requirePermission(P.requirementsRead),controller.getRequirement);
 router.post('/customer-requirements',requirePermission(P.requirementsCreate),controller.createRequirement);
 router.post('/customer-requirements/:id/actions/update',requirePermission(P.requirementsUpdate),controller.updateRequirement);
 // Henüz uygulanmamış kaynaklar.
 // Teklif (Adım 08). Durum eylemleri her biri kendi izniyle.
 router.get('/quotes',requirePermission(P.quotesRead),controller.listQuotes);
 router.get('/quotes/:id',requirePermission(P.quotesRead),controller.getQuote);
 router.get('/quotes/:id/revisions',requirePermission(P.quotesRead),controller.listQuoteRevisions);
 router.get('/quotes/:id/revisions/:revision',requirePermission(P.quotesRead),controller.getQuoteRevision);
 router.get('/quotes/:id/document',requirePermission(P.quotesRead),controller.getQuoteDocument);
 router.post('/quotes',requirePermission(P.quotesCreate),controller.createQuote);
 router.post('/quotes/:id/actions/update',requirePermission(P.quotesUpdate),controller.updateQuote);
 router.post('/quotes/:id/actions/send',requirePermission(P.quotesSend),controller.sendQuote);
 router.post('/quotes/:id/actions/revise',requirePermission(P.quotesRevise),controller.reviseQuote);
 router.post('/quotes/:id/actions/accept',requirePermission(P.quotesAccept),controller.acceptQuote);
 router.post('/quotes/:id/actions/reject',requirePermission(P.quotesReject),controller.rejectQuote);
 router.post('/quotes/:id/actions/cancel',requirePermission(P.quotesCancel),controller.cancelQuote);
 router.post('/quotes/:id/actions/copy',requirePermission(P.quotesCreate),controller.copyQuote);
 router.post('/quotes/:id/actions/convert-to-order',requirePermission(P.ordersCreate),controller.convertQuote);
 // Sipariş (Adım 09). process-types, :id'den önce tanımlanır.
 router.get('/orders',requirePermission(P.ordersRead),controller.listOrders);
 router.get('/orders/process-types',requirePermission(P.ordersRead),controller.listOrderProcessTypes);
 router.get('/orders/:id',requirePermission(P.ordersRead),controller.getOrder);
 router.post('/orders/:id/actions/update',requirePermission(P.ordersUpdate),controller.updateOrder);
 router.post('/orders/:id/actions/confirm',requirePermission(P.ordersConfirm),controller.confirmOrder);
 router.post('/orders/:id/actions/cancel',requirePermission(P.ordersCancel),controller.cancelOrder);
 router.post('/orders/:id/actions/change-due',requirePermission(P.ordersChangeDue),controller.changeOrderDue);
 router.post('/orders/:id/lines/:lineId/actions/update',requirePermission(P.ordersUpdate),controller.updateOrderLine);
 router.post('/orders/:id/lines/:lineId/actions/change-due',requirePermission(P.ordersChangeDue),controller.changeOrderLineDue);
 router.post('/orders/:id/lines/:lineId/actions/cancel',requirePermission(P.ordersCancel),controller.cancelOrderLine);
 for(const path of ['/shipments','/returns']) router.use(path,(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 // Diğer her şey 404 (müşteri silinmez, pasife alınır).
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 // Hazır route grubu.
 return router;
// createSalesRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / route tanımları. app.js bunu /api/v1/sales altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici. shipments/returns 501.
 */
