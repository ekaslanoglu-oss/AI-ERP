// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { QUALITY_PERMISSIONS as P } from './policies.js';
// /api/v1/quality altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createQualityRouter(nonconformances,{guard,authenticate,requirePermission}) {
 const router=Router();
 const handle=work=>(req,res,next)=>Promise.resolve(work(req)).then(body=>res.json(body)).catch(next);
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Uygunsuzluk raporları (Adım 11): liste ve ayrıntı (rapor çıktısı).
 router.get('/nonconformances',requirePermission(P.nonconformancesRead),handle(req=>nonconformances.list(req.query)));
 router.get('/nonconformances/:id',requirePermission(P.nonconformancesRead),handle(req=>nonconformances.detail(req.params.id)));
 // Diğer kalite kaynakları henüz uygulanmadı.
 router.use((_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / route tanımları. app.js bunu /api/v1/quality altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin (403) → işleyici. Yalnız uygunsuzluk okuma uçları; diğer kaynaklar 501.
 */
