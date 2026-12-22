// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { SALES_PERMISSIONS as P } from './policies.js';
// Kalite onayı ve denetim izni (quality public index).
import { QUALITY_PERMISSIONS } from '../quality/index.js';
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
 // Fiyat oluşturmada malzeme listesi (K-098); /quotes/:id'den önce.
 router.get('/quotes/material-prices',requirePermission(P.quotesCosting),controller.listMaterialPrices);
 router.get('/quotes/:id',requirePermission(P.quotesRead),controller.getQuote);
 router.get('/quotes/:id/revisions',requirePermission(P.quotesRead),controller.listQuoteRevisions);
 router.get('/quotes/:id/revisions/:revision',requirePermission(P.quotesRead),controller.getQuoteRevision);
 router.get('/quotes/:id/document',requirePermission(P.quotesRead),controller.getQuoteDocument);
 // E-posta gerçek dış gönderimdir; eski "send" durum eyleminden ayrı yetki ve geçmiş.
 const mailPermissions=[requirePermission(P.quotesRead),requirePermission(P.quotesSend),requirePermission(P.quotesEmail)];
 router.get('/quotes/:id/email/preview',...mailPermissions,controller.quoteEmailPreview);
 router.get('/quotes/:id/email/history',...mailPermissions,controller.quoteEmailHistory);
 router.get('/quotes/:id/email/history/:deliveryId/document',...mailPermissions,controller.quoteEmailAttachment);
 router.post('/quotes/:id/actions/email',...mailPermissions,controller.quoteEmailSend);
 router.post('/quotes/:id/email/history/:deliveryId/actions/resolve',...mailPermissions,requirePermission(P.quotesEmailResolve),controller.quoteEmailResolve);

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
 router.get('/orders/:id/document',requirePermission(P.ordersRead),controller.getOrderDocument);
 router.post('/orders/:id/actions/update',requirePermission(P.ordersUpdate),controller.updateOrder);
 router.post('/orders/:id/actions/confirm',requirePermission(P.ordersConfirm),controller.confirmOrder);
 router.post('/orders/:id/actions/cancel',requirePermission(P.ordersCancel),controller.cancelOrder);
 // Sonradan gelen PO (K-105).
 router.post('/orders/:id/actions/set-po',requirePermission(P.ordersUpdate),controller.setCustomerPo);
 router.post('/orders/:id/actions/change-due',requirePermission(P.ordersChangeDue),controller.changeOrderDue);
 router.post('/orders/:id/lines/:lineId/actions/update',requirePermission(P.ordersUpdate),controller.updateOrderLine);
 router.post('/orders/:id/lines/:lineId/actions/change-due',requirePermission(P.ordersChangeDue),controller.changeOrderLineDue);
 router.post('/orders/:id/lines/:lineId/actions/cancel',requirePermission(P.ordersCancel),controller.cancelOrderLine);
 // Sevkiyat (Adım 12): hazırla → kalite onayı (COC) → ana yüklenici denetimi → sevk et.
 // Kalite izni tek başına sevkiyatları görür, onaylar ve denetim sonucunu girer (K-068); hazırlama, sevk ve iptal sales.shipments.manage ister.
 const Q=QUALITY_PERMISSIONS.inspectionsDecide;
 const readShipments=(req,res,next)=>requirePermission(req.auth?.permissions?.includes(Q)?Q:P.shipmentsRead)(req,res,next);
 router.get('/shipments',readShipments,controller.listShipments);
 router.get('/shipments/ready',requirePermission(P.shipmentsManage),controller.readyShipments);
 router.get('/shipments/:id',readShipments,controller.getShipment);
 router.post('/shipments',requirePermission(P.shipmentsManage),controller.createShipment);
 router.post('/shipments/:id/actions/approve',requirePermission(Q),controller.approveShipment);
 router.post('/shipments/:id/actions/inspect',requirePermission(Q),controller.inspectShipment);
 router.post('/shipments/:id/actions/ship',requirePermission(P.shipmentsManage),controller.shipShipment);
 router.post('/shipments/:id/actions/cancel',requirePermission(P.shipmentsManage),controller.cancelShipment);
 // Müşteri iadesi (K-115): giriş kalite açar ve teslim alır; kalite kararı UYG uçlarıyla.
 router.get('/returns',requirePermission(P.returnsRead),controller.listReturns);
 router.get('/returns/shipments',requirePermission(P.returnsCreate),controller.returnableShipments);
 router.get('/returns/:id',requirePermission(P.returnsRead),controller.getReturn);
 router.post('/returns',requirePermission(P.returnsCreate),controller.createReturn);
 router.post('/returns/:id/actions/cancel',requirePermission(P.returnsCreate),controller.cancelReturn);
 router.post('/returns/:id/actions/receive',requirePermission(P.returnsReceive),controller.receiveReturn);
 router.post('/returns/:id/actions/close',requirePermission(P.returnsReceive),controller.closeReturn);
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
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici. shipments Adım 12, returns K-115 ile uygulandı.
 */
