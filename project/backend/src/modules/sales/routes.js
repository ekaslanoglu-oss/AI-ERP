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
 // Henüz uygulanmamış kaynaklar (teklif: K-031 ile V1, sıradaki dilim).
 for(const path of ['/quotes','/orders','/shipments','/returns']) router.use(path,(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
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
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici. quotes/orders/shipments/returns 501.
 */
