// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { MACHINES_PERMISSIONS as P } from './policies.js';
// /api/v1/machines altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createMachinesRouter(controller,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Tezgâh bakım durumu (pano): emir okuma izniyle.
 router.get('/status',requirePermission(P.ordersRead),controller.machineStatus);
 // Bakım planları.
 router.get('/maintenance-plans',requirePermission(P.plansRead),controller.listPlans);
 router.get('/maintenance-plans/:id',requirePermission(P.plansRead),controller.getPlan);
 router.post('/maintenance-plans',requirePermission(P.plansCreate),controller.createPlan);
 router.post('/maintenance-plans/:id/actions/update',requirePermission(P.plansUpdate),controller.updatePlan);
 // Bakım ve arıza emirleri.
 router.get('/maintenance-orders',requirePermission(P.ordersRead),controller.listOrders);
 router.get('/maintenance-orders/:id',requirePermission(P.ordersRead),controller.getOrder);
 router.post('/maintenance-orders',requirePermission(P.ordersCreate),controller.createOrder);
 router.post('/maintenance-orders/:id/actions/start',requirePermission(P.ordersStart),controller.startOrder);
 router.post('/maintenance-orders/:id/actions/complete',requirePermission(P.ordersComplete),controller.completeOrder);
 router.post('/maintenance-orders/:id/actions/approve',requirePermission(P.ordersApprove),controller.approveOrder);
 router.post('/maintenance-orders/:id/actions/cancel',requirePermission(P.ordersCreate),controller.cancelOrder);
 // Çalışma takvimi (K-108): tek varsayılan firma takvimi.
 router.get('/calendars/default',requirePermission(P.calendarsRead),controller.getCalendar);
 router.post('/calendars/default/actions/update-week',requirePermission(P.calendarsUpdate),controller.updateWeek);
 router.post('/calendars/default/actions/add-exception',requirePermission(P.calendarsUpdate),controller.addException);
 router.post('/calendars/default/actions/remove-exception',requirePermission(P.calendarsUpdate),controller.removeException);
 // Makine ve tezgâh grubu tanımları /settings altında.
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: machines modülü / route tanımları. app.js bunu /api/v1/machines altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici. Emir iptali açma izniyle (machines.maintenance-orders.create).
 */
