// Uygunsuzluk raporu veri erişimi ve işlemleri.
import { createNonconformances } from './nonconformances.js';
// Route tanımları.
import { createQualityRouter } from './routes.js';
// Uç izinleri.
export { QUALITY_PERMISSIONS } from './policies.js';
// Numara biçimi ve sabitler (ekran ve testler).
export { formatNonconformanceNumber,DISPOSITIONS,presentNonconformance } from './nonconformances.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// production modülü için: atölye işlemlerinde rapor açma, karar ve kapanış (çağıranın transaction'ında).
export const buildNonconformanceOperations=db=>createNonconformances(db);
// production modülü için: ölçüm değerleri (ilk parça ve örnek).
import { createMeasurements } from './measurements.js';
export const buildMeasurementOperations=db=>createMeasurements(db);
// Balon listesi (K-090).
import { createControlPlans } from './control-plans.js';
// production modülü için: iş emri planında parça revizyonunun balon listesi (çağıranın transaction'ında; liste yoksa null).
export const buildBalloonListReader=db=>({forPartRevision:createControlPlans(db).forPartRevision});
// DÖF (CAPA, K-094).
import { createCorrectiveActions } from './corrective-actions.js';
export { CAPA_METHODS,formatCapaNumber } from './corrective-actions.js';
// Katmanları bağlayıp hazır Express router döndürür.
export function buildQualityRouter({db,guard,authenticate,requirePermission}) {
 const correctiveActions=createCorrectiveActions(db);
 return createQualityRouter(createNonconformances(db,correctiveActions),createControlPlans(db),correctiveActions,{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / public arayüz (modülün tek giriş kapısı). Durum: uygunsuzluk (UYG) raporu UYGULANDI (Adım 11);
 * balon listesi (quality.control_plans/characteristics, K-090) UYGULANDI; DÖF (CAPA, K-094) UYGULANDI; FAI raporu, hold, doküman, denetim ve diğer kaynaklar PLANLANDI (501).
 * Ölçüm değerleri (quality.measurements) atölye akışının parçası olarak production modülünün transaction'ında yazılır.
 */
