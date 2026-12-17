// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Async hata iletimi (ortak HTTP yardımcısı).
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Uç izinleri.
import { QUALITY_PERMISSIONS as P } from './policies.js';
// contract.json'da tanımlı ama henüz uygulanmamış kalite kaynakları (501); bunların dışındaki bilinmeyen adresler 404.
const PLANNED=['/audits','/cmm-programs','/column-mappings','/documents','/holds','/inspections',
 '/management-reviews','/risks','/scrap','/suspect-material'];
// /api/v1/quality altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createQualityRouter(nonconformances,controlPlans,correctiveActions,faiReports,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Uygunsuzluk raporları (Adım 11): liste ve ayrıntı (rapor çıktısı).
 router.get('/nonconformances',requirePermission(P.nonconformancesRead),asyncHandler(async(req,res)=>res.json(await nonconformances.list(req.query))));
 router.get('/nonconformances/:id',requirePermission(P.nonconformancesRead),asyncHandler(async(req,res)=>res.json(await nonconformances.detail(req.params.id))));
 // Balon listeleri (K-090): parça revizyonları, revizyonun listesi ve bütün listenin kaydı.
 router.get('/control-plans',requirePermission(P.controlPlansRead),asyncHandler(async(req,res)=>res.json(await controlPlans.list(req.query))));
 router.get('/control-plans/part-revisions/:id',requirePermission(P.controlPlansRead),asyncHandler(async(req,res)=>res.json(await controlPlans.detail(req.params.id))));
 router.post('/control-plans/part-revisions/:id/actions/save',requirePermission(P.controlPlansUpdate),
  asyncHandler(async(req,res)=>send(res,await controlPlans.save(context(req),req.params.id,req.body))));
 // DÖF (CAPA, K-094): liste, sorumlu seçenekleri, ayrıntı, UYG'den açma ve komutlar.
 router.get('/corrective-actions',requirePermission(P.correctiveActionsRead),asyncHandler(async(req,res)=>res.json(await correctiveActions.list(req.query,req.auth))));
 router.get('/corrective-actions/owners',requirePermission(P.correctiveActionsRead),asyncHandler(async(req,res)=>res.json(await correctiveActions.owners(req.query))));
 router.get('/corrective-actions/:id',requirePermission(P.correctiveActionsRead),asyncHandler(async(req,res)=>res.json(await correctiveActions.detail(req.params.id))));
 router.post('/corrective-actions',requirePermission(P.correctiveActionsCreate),asyncHandler(async(req,res)=>send(res,await correctiveActions.create(context(req),req.body))));
 const action=(name,permission,work)=>router.post('/corrective-actions/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 action('assign',P.correctiveActionsAssign,correctiveActions.assign);
 action('save-step',P.correctiveActionsUpdate,correctiveActions.saveStep);
 action('add-evidence',P.correctiveActionsUpdate,correctiveActions.addEvidence);
 action('verify-effectiveness',P.correctiveActionsVerify,correctiveActions.verifyEffectiveness);
 action('close',P.correctiveActionsClose,correctiveActions.close);
 action('cancel',P.correctiveActionsClose,correctiveActions.cancel);
 // FAI raporu (K-107): liste, FAI bekleyen iş emirleri, ayrıntı, açma ve komutlar. candidates, :id'den önce tanımlanır.
 router.get('/fai-reports',requirePermission(P.faiRead),asyncHandler(async(req,res)=>res.json(await faiReports.list(req.query))));
 router.get('/fai-reports/candidates',requirePermission(P.faiCreate),asyncHandler(async(_req,res)=>res.json(await faiReports.candidates())));
 router.get('/fai-reports/:id',requirePermission(P.faiRead),asyncHandler(async(req,res)=>res.json(await faiReports.detail(req.params.id))));
 router.post('/fai-reports',requirePermission(P.faiCreate),asyncHandler(async(req,res)=>send(res,await faiReports.create(context(req),req.body))));
 const fai=(name,permission,work)=>router.post('/fai-reports/:id/actions/'+name,requirePermission(permission),
  asyncHandler(async(req,res)=>send(res,await work(context(req),req.params.id,req.body))));
 fai('update',P.faiCreate,faiReports.update);
 fai('refill',P.faiCreate,faiReports.refill);
 fai('cancel',P.faiCreate,faiReports.cancel);
 fai('submit',P.faiSubmit,faiReports.submit);
 fai('approve',P.faiApprove,faiReports.approve);
 fai('reject',P.faiApprove,faiReports.reject);
 // Planlanan kalite kaynakları henüz uygulanmadı (sahte başarı yok); diğer modüllerle aynı biçimde tanımsız adres 404.
 for(const path of PLANNED) router.use(path,(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / route tanımları. app.js bunu /api/v1/quality altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin (403) → işleyici. Yalnız uygunsuzluk okuma uçları uygulandı; contract.json'daki
 * diğer kalite kaynakları 501, tanımsız adresler (uygunsuzlukta POST/DELETE dahil) 404 döner.
 */
