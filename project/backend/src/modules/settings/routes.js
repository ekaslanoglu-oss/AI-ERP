// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Endpoint izin kodları.
import { SETTINGS_PERMISSIONS as P } from './policies.js';
// Tanım listesi bağlayıcı.
import { mountDefinition } from '../../core/definitions.js';
// /api/v1/settings altındaki route'ları kurar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createSettingsRouter(controller,{guard,authenticate,requirePermission},definitions=null) {
 // Yeni route grubu.
 const router=Router();
 // Teslim ve payload verisi önbelleğe alınmaz.
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 // Önce CSRF başlık/köken kontrolü, sonra oturum doğrulaması.
 router.use(guard,authenticate);
 // Olay teslimleri: liste, ayrıntı, yeniden deneme.
 router.get('/failed-deliveries',requirePermission(P.failedDeliveriesRead),controller.listFailedDeliveries);
 router.get('/failed-deliveries/:id',requirePermission(P.failedDeliveriesRead),controller.getFailedDelivery);
 router.post('/failed-deliveries/:id/actions/retry',requirePermission(P.failedDeliveriesRetry),controller.retryFailedDelivery);
 // Firma profili ve banka hesapları (tek kayıt).
 router.get('/company-profile',requirePermission(P.companyProfileRead),controller.getCompanyProfile);
 router.post('/company-profile/actions/update',requirePermission(P.companyProfileUpdate),controller.updateCompanyProfile);
 // Sistem ayarları (K-139): uyarı günleri ve PIN deneme sayısı.
 router.get('/settings',requirePermission(P.settingsRead),controller.listSettings);
 router.post('/settings/actions/update',requirePermission(P.settingsUpdate),controller.updateSettings);
 // Dış proses türleri (Adım 09). Pasife alma güncellemeyle; yalnız kullanılmamış tür silinir (K-056).
 router.get('/process-types',requirePermission(P.processTypesRead),controller.listProcessTypes);
 router.post('/process-types',requirePermission(P.processTypesUpdate),controller.createProcessType);
 router.post('/process-types/:id/actions/update',requirePermission(P.processTypesUpdate),controller.updateProcessType);
 router.post('/process-types/:id/actions/delete',requirePermission(P.processTypesUpdate),controller.deleteProcessType);
 // Tezgâh grupları, makine ve ekipman, işlem türleri (Adım 10).
 if(definitions) {
  const options={requirePermission};
  mountDefinition(router,'/machine-groups',definitions.machineGroups,{read:P.machinesRead,update:P.machinesUpdate},options);
  mountDefinition(router,'/machines',definitions.machines,{read:P.machinesRead,update:P.machinesUpdate},options);
  mountDefinition(router,'/operation-types',definitions.operationTypes,{read:P.operationTypesRead,update:P.operationTypesUpdate},options);
  mountDefinition(router,'/material-prices',definitions.materialPrices,{read:P.materialPricesRead,update:P.materialPricesUpdate},options);
  // Duruş ve hurda nedenleri (K-117).
  if(definitions.downtimeReasons) mountDefinition(router,'/definitions/downtime-reasons',definitions.downtimeReasons,{read:P.definitionsRead,update:P.definitionsUpdate},options);
  if(definitions.scrapReasons) mountDefinition(router,'/definitions/scrap-reasons',definitions.scrapReasons,{read:P.definitionsRead,update:P.definitionsUpdate},options);
 }
 // Henüz uygulanmamış kaynaklar: sahte başarı yok.
 // Saklama politikaları bilinçli olarak yok (K-117).
 router.use('/retention-policies',(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 // Diğer her yöntem ve adres 404 (teslim silinmez/düzenlenmez).
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 // Hazır route grubu.
 return router;
// createSettingsRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / route tanımları. app.js bunu /api/v1/settings altına bağlar.
 * Sıra: no-store → CSRF (X-ERP-Request + Origin) → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici.
 * failed-deliveries: GET liste/ayrıntı (settings.failed-deliveries.read), POST .../actions/retry
 * (settings.failed-deliveries.retry, Idempotency-Key). definitions/downtime-reasons ve definitions/scrap-reasons (K-117); settings: sistem ayarları (K-139); retention-policies 501 döner.
 */
