// Tanım listesi bağlayıcı (stok türleri, K-109).
import { mountDefinition } from '../../core/definitions.js';
// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { STOCK_PERMISSIONS as P } from './policies.js';
// /api/v1/stock altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createStockRouter(controller,{guard,authenticate,requirePermission},{itemKinds}={}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Okuma: stok okuma izni; GKK yetkilisi (kalite) de kendi izniyle lotları görür.
 const readLots=(req,res,next)=>requirePermission(req.auth?.permissions?.includes(P.lotsDecide)?P.lotsDecide:P.itemsRead)(req,res,next);
 // Stok türleri (K-109): depo kendi türlerini ekler.
 if(itemKinds) mountDefinition(router,'/item-kinds',itemKinds,{read:P.itemsRead,update:P.itemsManage},{requirePermission});
 router.get('/items',requirePermission(P.itemsRead),controller.listItems);
 router.get('/items/code-preview',requirePermission(P.itemsManage),controller.itemCodePreview);
 router.get('/items/:id',requirePermission(P.itemsRead),controller.getItem);
 router.post('/items',requirePermission(P.itemsManage),controller.createItem);
 router.post('/items/:id/actions/update',requirePermission(P.itemsManage),controller.updateItem);
 // Raflar ve doluluk (K-083).
 router.get('/locations',readLots,controller.listLocations);
 router.get('/locations/:id',readLots,controller.getLocation);
 router.post('/locations',requirePermission(P.itemsManage),controller.createLocation);
 router.post('/locations/:id/actions/update',requirePermission(P.itemsManage),controller.updateLocation);
 router.get('/lots',readLots,controller.listLots);
 router.get('/lots/:id',readLots,controller.getLot);
 router.post('/lots',requirePermission(P.lotsReceive),controller.receiveLot);
 router.post('/lots/:id/actions/decide-quality',requirePermission(P.lotsDecide),controller.decideLot);
 router.post('/lots/:id/actions/adjust',requirePermission(P.adjust),controller.adjustLot);
 router.get('/movements',requirePermission(P.itemsRead),controller.listMovements);
 // Depo hareket defteri (bütün olaylar) ve teslim alabilecek personel (K-103).
 router.get('/ledger',requirePermission(P.itemsRead),controller.ledger);
 router.get('/receivers',requirePermission(P.issue),controller.receivers);
 // Yarı mamul depo (K-078, K-088): dış proses / fason dönüşünün GKK kabulü → depo girişi (mal kabul yetkisi) → üretime ver (çıkış yetkisi).
 router.get('/semi-finished',readLots,controller.listSemiFinished);
 router.post('/semi-finished/receipts/:receiptId/actions/store',requirePermission(P.lotsReceive),controller.storeSemiFinished);
 router.post('/semi-finished/:id/actions/issue',requirePermission(P.issue),controller.issueSemiFinished);
 // Bitmiş ürün deposu (K-132): artan parça → depoya al (mal kabul yetkisi) → iş emrine çekme isteği (planlama veya depo) → kalite onayı (GKK yetkisi).
 const F=controller.finished, readFinished=(req,res,next)=>requirePermission([P.lotsDecide,P.itemsRead,P.requestsCreate].find(code=>req.auth?.permissions?.includes(code))??P.itemsRead)(req,res,next);
 const requestFinished=(req,res,next)=>requirePermission(req.auth?.permissions?.includes(P.reserve)?P.reserve:P.requestsCreate)(req,res,next);
 router.get('/finished-goods',readFinished,F.list);
 router.get('/finished-goods/surplus',readFinished,F.surplus);
 router.get('/finished-goods/requests',readFinished,F.requests);
 router.post('/finished-goods',requirePermission(P.lotsReceive),F.store);
 router.post('/finished-goods/requests',requestFinished,F.request);
 router.post('/finished-goods/requests/:id/actions/cancel',requestFinished,F.withdraw);
 router.post('/finished-goods/requests/:id/actions/decide',requirePermission(P.lotsDecide),F.decide);
 router.post('/finished-goods/:id/actions/cancel',requirePermission(P.lotsReceive),F.cancel);
 // Çıkış istekleri (K-085): planlama açar, depo karşılar.
 const readRequests=(req,res,next)=>requirePermission(req.auth?.permissions?.includes(P.requestsCreate)?P.requestsCreate:P.reservationsRead)(req,res,next);
 router.get('/requests',readRequests,controller.listRequests);
 router.post('/requests',requirePermission(P.requestsCreate),controller.createRequest);
 router.post('/requests/:id/actions/cancel',requirePermission(P.requestsCreate),controller.cancelRequest);
 // Satın almaya aktar: depo (tahsis yetkisi) veya planlama (istek yetkisi).
 router.post('/requests/:id/actions/to-purchasing',(req,res,next)=>requirePermission(req.auth?.permissions?.includes(P.reserve)?P.reserve:P.requestsCreate)(req,res,next),controller.toPurchasing);
 router.get('/reservations',requirePermission(P.reservationsRead),controller.listReservations);
 router.get('/work-orders/:id/materials',requirePermission(P.reservationsRead),controller.workOrderMaterials);
 router.post('/reservations',requirePermission(P.reserve),controller.reserve);
 router.post('/reservations/:id/actions/release',requirePermission(P.reserve),controller.releaseReservation);
 router.post('/reservations/:id/actions/issue',requirePermission(P.issue),controller.issue);
 router.post('/issues/:id/actions/return',requirePermission(P.issue),controller.returnIssue);
 // Ölçüm aletleri ve kalibrasyon (K-084).
 router.get('/instruments',requirePermission(P.instrumentsRead),controller.listInstruments);
 router.get('/instruments/:id',requirePermission(P.instrumentsRead),controller.getInstrument);
 router.post('/instruments',requirePermission(P.instrumentsManage),controller.createInstrument);
 router.post('/instruments/:id/actions/update',requirePermission(P.instrumentsManage),controller.updateInstrument);
 router.post('/instruments/:id/actions/calibrate',requirePermission(P.calibrationsRecord),controller.calibrateInstrument);
 // Depo belgeleri, ayrı okuma ve işlem izinleriyle.
 for(const [type,permissions] of Object.entries(P.documents)){
  const base='/'+type,read=requirePermission(permissions.read);
  router.get(base,read,controller.documentList(type));
  router.get(base+'/:id',read,controller.documentDetail(type));
  for(const [action,code] of Object.entries(permissions)){
   if(action==='read')continue;
   router.post(base+(action==='create'?'':'/:id/actions/'+action),read,requirePermission(code),controller.documentCommand(type,action));
  }
 }
 for(const [type,rights] of Object.entries(P.tools)){
  const base='/'+type,read=requirePermission(rights.read);
  router.get(base,read,controller.toolList(type));
  if(type==='tool-loans')router.get(base+'/recipients',read,requirePermission(rights.issue),controller.toolList('recipients'));
  if(type==='tool-life')router.get(base+'/machines',read,requirePermission(rights.record),controller.toolList('machines'));
  router.get(base+'/:id',read,controller.toolDetail(type));
  for(const [action,code] of Object.entries(rights)){
   if(action==='read')continue;
   const path=base+(['create','record'].includes(action)?'':'/:id/actions/'+action);
   router.post(path,read,requirePermission(code),...(type==='calibrations'?[requirePermission(P.instrumentsRead)]:[]),controller.toolCommand(type,action));
  }
 }
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / route tanımları. app.js bunu /api/v1/stock altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici.
 */
