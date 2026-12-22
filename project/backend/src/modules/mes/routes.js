// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { MES_PERMISSIONS as P } from './policies.js';
// /api/v1/mes altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createMesRouter(controller,{guard,authenticate,requirePermission}) {
 const router=Router();
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.use(guard,authenticate);
 // Tezgâh duruşu (K-126): ofis listesi, ayrıntı, seçim listeleri; geçmişe kayıt ve düzeltme ayrı izinle.
 router.get('/downtime',requirePermission(P.downtimeRead),controller.listDowntime);
 router.get('/downtime/options',requirePermission(P.downtimeRead),controller.downtimeOptions);
 router.get('/downtime/:id',requirePermission(P.downtimeRead),controller.getDowntime);
 router.post('/downtime/actions/record',requirePermission(P.downtimeCorrect),controller.recordDowntime);
 router.post('/downtime/:id/actions/correct',requirePermission(P.downtimeCorrect),controller.correctDowntime);
 // OEE raporu (Adım 41, K-127): salt okuma, anlık hesap.
 router.get('/oee',requirePermission(P.oeeRead),controller.oeeReport);
 // Vardiya, atama, operasyon oturumu vb. henüz yok.
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 return router;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: mes modülü / route tanımları. app.js bunu /api/v1/mes altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici.
 * Tablet duruş komutları (PIN'li) /production/shop-floor altında: atölye izni, personel yetkisi ve kilit sırası orada.
 */
