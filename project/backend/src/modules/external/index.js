// Dış proses gönderimi, dönüş ve GKK (K-076, K-077; B05).
import { createDispatches } from './dispatches.js';
// HTTP işleyicileri ve route'lar.
import { createExternalController } from './controller.js';
import { createExternalRouter } from './routes.js';
// Modüller arası: adım akışı (production), tedarikçi (purchasing), UYG (quality), hesaba bağlı personel (users).
import { buildExternalStepOperations } from '../production/index.js';
import { buildSupplierReader,buildPurchaseOrderOperations } from '../purchasing/index.js';
import { buildNonconformanceOperations } from '../quality/index.js';
import { buildStaffAccountReader } from '../users/index.js';
// Uç izinleri.
export { EXTERNAL_PERMISSIONS } from './policies.js';
// Numara biçimleri ve doğrulayıcılar (ekran ve testler).
export { formatDispatchNumber,formatReceiptNumber,DISPATCH_STATUSES,dispatchCreateInput,receiveInput,decideInput } from './dispatches.js';
// Servis komut çalıştırıcısı (planlanan kaynaklar; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Katmanları bağlayıp hazır Express router döndürür.
export function buildExternalRouter({db,guard,authenticate,requirePermission}) {
 const dispatches=createDispatches(db,{production:buildExternalStepOperations(db),suppliers:buildSupplierReader(db),purchaseOrders:buildPurchaseOrderOperations(db),
  nonconformances:buildNonconformanceOperations(db),staffAccounts:buildStaffAccountReader(db)});
 return createExternalRouter(createExternalController(dispatches),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: external modülü / public arayüz (modülün tek giriş kapısı). Durum: dış proses gönderimi, dönüş ve GKK kararı UYGULANDI (K-076, K-077);
 * dış proses siparişi (external.orders), e-posta takibi ve eşleşmeyen e-postalar PLANLANDI (501). Dış proses türleri settings modülündedir.
 * Tablolar external şemasındadır. Diğer modüllere yalnız public index'leri üzerinden erişir; adımın ilerlemesi production'da, UYG quality'de yazılır
 * (aynı transaction).
 */
