// Dış proses gönderimi, dönüş ve GKK (K-076, K-077; B05).
import { createDispatches } from './dispatches.js';
// HTTP işleyicileri ve route'lar.
import { createExternalController } from './controller.js';
import { createExternalRouter } from './routes.js';
// Modüller arası: adım akışı (production), tedarikçi (purchasing), UYG (quality), hesaba bağlı personel (users).
import { buildExternalStepOperations } from '../production/index.js';
import { buildSupplierReader,buildPurchaseOrderOperations,buildExternalOrderReader,buildSupplierDocumentReader } from '../purchasing/index.js';
// Tedarikçiye giden e-posta (K-114).
import { createProcessEmails } from './process-emails.js';
import { createBrevoProvider } from '../../core/mail/index.js';
// Dış proses türleri settings modülündedir; /external/process-types aynı servise yönlenir.
import { buildProcessTypesService,buildCompanyProfileReader } from '../settings/index.js';
import { buildNonconformanceOperations } from '../quality/index.js';
import { buildStaffAccountReader } from '../users/index.js';
// Uç izinleri.
export { EXTERNAL_PERMISSIONS } from './policies.js';
// Numara biçimleri ve doğrulayıcılar (ekran ve testler).
export { EMAIL_DOCUMENTS,supplierEmailTemplate,emailSendInput } from './process-emails.js';
export { formatDispatchNumber,formatReceiptNumber,DISPATCH_STATUSES,dispatchCreateInput,receiveInput,decideInput } from './dispatches.js';
// notifications modülü için: zildeki uyarılar (K-134; salt okuma).
export { createExternalAlerts as buildExternalAlerts } from './alerts.js';
// search modülü için: genel arama (K-135; salt okuma).
export { createExternalSearch as buildExternalSearch } from './search.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Katmanları bağlayıp hazır Express router döndürür.
export function buildExternalRouter({db,guard,authenticate,requirePermission,mailConfig,mailProvider}) {
 const dispatches=createDispatches(db,{production:buildExternalStepOperations(db),suppliers:buildSupplierReader(db),purchaseOrders:buildPurchaseOrderOperations(db),
  nonconformances:buildNonconformanceOperations(db),staffAccounts:buildStaffAccountReader(db)});
 const emails=createProcessEmails(db,{documents:buildSupplierDocumentReader(db),dispatches,companyProfile:buildCompanyProfileReader(db),provider:mailProvider??createBrevoProvider(mailConfig)});
 return createExternalRouter(createExternalController(dispatches,{orders:buildExternalOrderReader(db),processTypes:buildProcessTypesService(db),emails}),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: external modülü / public arayüz (modülün tek giriş kapısı). Durum: dış proses gönderimi, dönüş ve GKK kararı UYGULANDI (K-076, K-077);
 * dış proses siparişleri satın alma siparişinin görünümüdür (fason / dış proses / hazır parça kalemleri, fiyatsız; ayrı tablo yok);
 * /process-types settings servisine yönlenir. Tedarikçiye giden e-posta UYGULANDI (K-114); gelen e-posta eşleştirme (unmatched-emails) PLANLANDI (501; Q11).
 * Tablolar external şemasındadır. Diğer modüllere yalnız public index'leri üzerinden erişir; adımın ilerlemesi production'da, UYG quality'de yazılır
 * (aynı transaction).
 */
