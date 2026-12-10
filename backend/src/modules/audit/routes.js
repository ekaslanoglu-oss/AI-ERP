// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Endpoint izin kodları.
import { AUDIT_PERMISSIONS } from './policies.js';
// /api/v1/audit altındaki route'ları kurar; CSRF, oturum ve izin ara katmanları dışarıdan (auth modülünden) gelir.
export function createAuditRouter(controller,{guard,authenticate,requirePermission}) {
 // Yeni route grubu.
 const router=Router();
 // Denetim kayıtları tarayıcı veya proxy tarafından önbelleğe alınmaz.
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 // Önce CSRF başlık/köken kontrolü, sonra oturum doğrulaması.
 router.use(guard,authenticate);
 // Denetim kayıtları listesi; ilgili izin gerekir.
 router.get('/audit-logs',requirePermission(AUDIT_PERMISSIONS.auditLogsRead),controller.listAuditLogs);
 // Tek denetim kaydı.
 router.get('/audit-logs/:id',requirePermission(AUDIT_PERMISSIONS.auditLogsRead),controller.getAuditLog);
 // Okuma kayıtları listesi; ayrı izin gerekir.
 router.get('/access-logs',requirePermission(AUDIT_PERMISSIONS.accessLogsRead),controller.listAccessLogs);
 // Tek okuma kaydı.
 router.get('/access-logs/:id',requirePermission(AUDIT_PERMISSIONS.accessLogsRead),controller.getAccessLog);
 // Diğer her yöntem ve adres 404: denetim kaydını değiştiren veya silen uç yoktur.
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 // Hazır route grubu döner.
 return router;
// createAuditRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: audit modülü / route tanımları (HTTP yüzeyi): yalnız GET uçları.
 * GET /audit-logs, /audit-logs/:id → audit.audit-logs.read; GET /access-logs, /access-logs/:id → audit.access-logs.read.
 * app.js bunu /api/v1/audit altına bağlar. Sıra: no-store → CSRF (X-ERP-Request) → oturum (401) → izin (403) → işleyici.
 * POST/PUT/PATCH/DELETE hiçbir adreste tanımlı değildir ve 404 döner; denetim izi API'den değiştirilemez.
 * Ara katmanlar auth modülünün public index.js'inden enjekte edilir; audit modülü auth'un iç dosyalarını import etmez.
 */
