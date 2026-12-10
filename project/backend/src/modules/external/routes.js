// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { EXTERNAL_PERMISSIONS as P } from './policies.js';
// /api/v1/external altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createExternalRouter(controller,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Okuma: gönderim okuma izni; GKK yetkilisi (kalite) de yalnız kendi izniyle dönüşleri ve gönderimleri görür.
 const read=(req,res,next)=>requirePermission(req.auth?.permissions?.includes(P.receiptsDecide)?P.receiptsDecide:P.dispatchesRead)(req,res,next);
 // Gönderimler. ready, :id'den önce tanımlanır.
 router.get('/dispatches',read,controller.listDispatches);
 router.get('/dispatches/ready',requirePermission(P.dispatchesCreate),controller.readyDispatches);
 router.get('/dispatches/:id',read,controller.getDispatch);
 router.post('/dispatches',requirePermission(P.dispatchesCreate),controller.createDispatch);
 router.post('/dispatches/:id/actions/close-loss',read,requirePermission(P.closeLoss),controller.closeLoss);
 router.post('/dispatches/:id/actions/cancel',requirePermission(P.dispatchesCreate),controller.cancelDispatch);
 router.post('/dispatches/:id/actions/receive',requirePermission(P.receiptsReceive),controller.receiveDispatch);
 // Dönüşler (GKK kayıtları).
 router.get('/receipts',read,controller.listReceipts);
 router.get('/receipts/:id',read,controller.getReceipt);
 router.post('/receipts/:id/actions/decide-quality',requirePermission(P.receiptsDecide),controller.decideReceipt);
 // Planlanan kaynaklar 501 (sahte başarı yok). Dış proses türleri settings altındadır.
 for(const path of ['/orders','/emails','/unmatched-emails','/process-types'])
  router.use(path,(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: external modülü / route tanımları. app.js bunu /api/v1/external altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici.
 * Dönüş kaydı contract.json'daki receipts/:id/actions/receive yerine gönderim üzerinden alınır (dönüş kaydı gönderimden doğar).
 */
