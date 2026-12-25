// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { PRODUCTION_PERMISSIONS as P } from './policies.js';
// Kalite kararı izni (K-055).
import { QUALITY_PERMISSIONS } from '../quality/index.js';
// /api/v1/production altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createProductionRouter(controller,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Parça kartı (Adım 09). Oluşturma sipariş onayında otomatik; silme yok.
 router.get('/parts',requirePermission(P.partsRead),controller.listParts);
 router.get('/parts/:id/orders',requirePermission(P.partsRead),controller.orderHistory);
 router.get(['/part-revisions','/part-revisions/:id'],requirePermission(P.partsRead),controller.listRevisions);
 // Revizyon durumu, standart rota ve reçete (K-116).
 router.post('/part-revisions',requirePermission(P.revisionsManage),controller.createRevision);
 router.post('/part-revisions/:id/actions/update',requirePermission(P.revisionsManage),controller.updateRevision);
 router.post('/part-revisions/:id/actions/release',requirePermission(P.revisionsManage),controller.releaseRevision);
 router.post('/part-revisions/:id/actions/obsolete',requirePermission(P.revisionsManage),controller.obsoleteRevision);
 router.get('/routings',requirePermission(P.partsRead),controller.listRoutings);
 router.get('/routings/:id',requirePermission(P.partsRead),controller.getRouting);
 router.post('/routings',requirePermission(P.routingsManage),controller.createRouting);
 router.post('/routings/:id/actions/update',requirePermission(P.routingsManage),controller.updateRouting);
 router.get('/boms',requirePermission(P.partsRead),controller.listBoms);
 router.get('/boms/:id',requirePermission(P.partsRead),controller.getBom);
 router.post('/boms',requirePermission(P.bomsManage),controller.createBom);
 router.post('/boms/:id/actions/update',requirePermission(P.bomsManage),controller.updateBom);
 router.get('/work-orders/:id/material-requirements',requirePermission(P.workOrdersRead),controller.materialRequirements);
 router.get(['/operations','/operations/:id'],requirePermission(P.workOrdersRead),controller.listOperations);
 router.get('/parts/:id',requirePermission(P.partsRead),controller.getPart);
 router.post('/parts/:id/actions/update',requirePermission(P.partsUpdate),controller.updatePart);
 // İş emri (Adım 09): gruplu liste, ayrıntı, acil işareti.
 router.get('/work-orders',requirePermission(P.workOrdersRead),controller.listWorkOrders);
 // Makine panosu: durum + tahmini çizelge (Ana Sayfa).
 router.get('/machine-board',requirePermission(P.workOrdersRead),controller.machineBoard);
 // Planlama (K-108): çizelge ve tezgâh sırasını elle kaydetme.
 router.get('/schedule',requirePermission(P.scheduleRead),controller.schedule);
 router.post('/schedule/machines/:id/actions/save',requirePermission(P.scheduleUpdate),controller.saveSequence);
 // Üretim / Parça Takip Tablosu.
 router.get('/tracking',requirePermission(P.workOrdersRead),controller.tracking);
 // İş emri planı (Adım 10). plan-options, :id'den önce.
 router.get('/work-orders/plan-options',requirePermission(P.workOrdersRead),controller.planOptions);
 router.get('/work-orders/:id/plan',requirePermission(P.workOrdersRead),controller.getPlan);
 router.get('/work-orders/:id/route-history',requirePermission(P.workOrdersUpdate),controller.routeHistory);
 router.get('/work-orders/:id/plan-template',requirePermission(P.workOrdersUpdate),controller.planTemplate);
 router.get('/work-orders/:id/document',requirePermission(P.workOrdersRead),controller.planDocument);
 router.post('/work-orders/:id/actions/update-plan',requirePermission(P.workOrdersUpdate),controller.updatePlan);
 router.post('/work-orders/:id/actions/release',requirePermission(P.workOrdersRelease),controller.release);
 router.get('/work-orders/:id',requirePermission(P.workOrdersRead),controller.getWorkOrder);
 router.post('/work-orders/:id/actions/mark-urgent',requirePermission(P.workOrdersMarkUrgent),controller.markUrgent);
 // İş emri ilerlemesi (Adım 11, ofis) ve adet kaydı iptali.
 router.get('/work-orders/:id/progress',requirePermission(P.workOrdersRead),controller.progress);
 router.post('/operation-entries/:id/actions/cancel',requirePermission(P.operationsCorrect),controller.cancelEntry);
 // Atölye (Adım 11): pano, adım, kalite kutusu ve PIN'li komutlar.
 // Atölye ekranını atölye terminali de kalite hesabı da açar (K-060): atölye uçları iki izinden biriyle, kalite uçları yalnız kalite izniyle.
 const S=P.shopFloorUse, Q=QUALITY_PERMISSIONS.inspectionsDecide;
 const shop=(req,res,next)=>requirePermission(req.auth?.permissions?.includes(S)?S:Q)(req,res,next);
 router.get('/shop-floor/staff',shop,controller.shopStaff);
 router.get('/shop-floor/work-orders',shop,controller.shopBoard);
 router.get('/shop-floor/inbox',shop,controller.shopInbox);
 router.get('/shop-floor/operations/:id',shop,controller.shopOperation);
 router.post('/shop-floor/pin',shop,controller.changePin);
 router.post('/shop-floor/operations/:id/actions/start',shop,controller.start);
 router.post('/shop-floor/operations/:id/actions/new-setup',shop,controller.newSetup);
 router.post('/shop-floor/operations/:id/actions/record',shop,controller.record);
 router.post('/shop-floor/operations/:id/actions/complete',shop,controller.complete);
 // Adım atlama (K-136): istek atölyeden PIN'le, karar proje yöneticisinin kendi hesabından.
 router.post('/shop-floor/operations/:id/actions/request-skip',requirePermission(S),controller.requestSkip);
 router.post('/shop-floor/skip-requests/:id/actions/withdraw',requirePermission(S),controller.withdrawSkip);
 // İzin ekranı görmek içindir; kararı kimin verebileceği serviste denetlenir (iş emrinin proje yöneticisi veya onay izni).
 const skips=(req,res,next)=>requirePermission(req.auth?.permissions?.includes(P.skipApprove)?P.skipApprove:P.workOrdersRead)(req,res,next);
 router.get('/skip-requests',skips,controller.skipRequests);
 router.post('/skip-requests/:id/actions/decide',skips,controller.decideSkip);
 router.post('/shop-floor/setups/:id/actions/measure-first-piece',requirePermission(Q),controller.measureFirstPiece);
 router.post('/shop-floor/setups/:id/actions/decide-first-piece',requirePermission(Q),controller.decideFirstPiece);
 router.post('/shop-floor/entries/:id/actions/check',requirePermission(Q),controller.checkEntry);
 router.post('/shop-floor/nonconformances/:id/actions/disposition',requirePermission(Q),controller.disposition);
 router.post('/shop-floor/nonconformances/:id/actions/close-rework',requirePermission(Q),controller.closeRework);
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / route tanımları. app.js bunu /api/v1/production altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici. Revizyon, rota, reçete K-116; adım atlama K-136.
 * Atölye uçları (/shop-floor) production.shop-floor.use ile açılır; kalite kararı uçları ayrıca quality.inspections.decide ister (K-055).
 * İşlemi yapan kişi ve bölümü (kalite) PIN'le serviste belirlenir.
 */
