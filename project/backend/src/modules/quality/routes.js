// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Async hata iletimi (ortak HTTP yardımcısı).
import { asyncHandler } from '../../core/http.js';
// Uç izinleri.
import { QUALITY_PERMISSIONS as P } from './policies.js';
// contract.json'da tanımlı ama henüz uygulanmamış kalite kaynakları (501); bunların dışındaki bilinmeyen adresler 404.
const PLANNED=['/audits','/cmm-programs','/column-mappings','/control-plans','/corrective-actions','/documents','/fai-reports','/holds','/inspections',
 '/management-reviews','/risks','/scrap','/suspect-material'];
// /api/v1/quality altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createQualityRouter(nonconformances,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Uygunsuzluk raporları (Adım 11): liste ve ayrıntı (rapor çıktısı).
 router.get('/nonconformances',requirePermission(P.nonconformancesRead),asyncHandler(async(req,res)=>res.json(await nonconformances.list(req.query))));
 router.get('/nonconformances/:id',requirePermission(P.nonconformancesRead),asyncHandler(async(req,res)=>res.json(await nonconformances.detail(req.params.id))));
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
