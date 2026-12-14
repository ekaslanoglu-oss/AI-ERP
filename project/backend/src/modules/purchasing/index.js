// Tedarikçi kartı (K-038, K-075).
import { createSuppliers,createSupplierReader } from './suppliers.js';
// Satın alma talebi (K-087).
import { createPurchaseRequests,createPurchaseRequestOperations } from './purchase-requests.js';
export { formatPurchaseRequestNumber,PURCHASE_REQUEST_STATUSES } from './purchase-requests.js';
// Satın alma siparişi (K-099).
import { createPurchaseOrders,createPurchaseOrderOperations } from './purchase-orders.js';
export { formatPurchaseOrderNumber,PURCHASE_ORDER_STATUSES,PURCHASE_ORDER_CURRENCIES,PURCHASE_ORDER_LINE_KINDS,MATERIAL_SOURCES,orderInput as purchaseOrderInput,sendInput as purchaseOrderSendInput } from './purchase-orders.js';
// Tedarikçi değerlendirme ve sertifikaları (K-100).
import { createSupplierEvaluations } from './supplier-evaluations.js';
import { createSupplierCertificates } from './supplier-certificates.js';
export { EVALUATION_WEIGHTS,scoreEvaluation,evaluationCreateInput } from './supplier-evaluations.js';
export { CERTIFICATE_KINDS,certificateState,certificateInput } from './supplier-certificates.js';
// HTTP işleyicileri ve route'lar.
import { createPurchasingController } from './controller.js';
import { createPurchasingRouter } from './routes.js';
// Cari taraf işlemleri (accounting) ve dış proses türü okuyucusu (settings).
import { buildPartyOperations } from '../accounting/index.js';
import { buildProcessTypeReader,buildCompanyProfileReader } from '../settings/index.js';
// Uç izinleri.
export { PURCHASING_PERMISSIONS } from './policies.js';
// Onay kuralları (ekran ve testler).
export { APPROVAL_STATUSES,effectiveApproval,canReceiveWork,supplierCreateInput,approvalInput } from './suppliers.js';
// Servis komut çalıştırıcısı (planlanan kaynaklar; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// external modülü için: gönderimde tedarikçi okuyucusu (çağıranın transaction'ında; etkinlik, onay, yapabildiği türler).
export const buildSupplierReader=db=>createSupplierReader(db);
// stock modülü için: eksik malzeme talebi ve mal kabul bağlantısı (çağıranın transaction'ında).
export const buildPurchaseRequestOperations=db=>createPurchaseRequestOperations(db);
// stock modülü için: mal kabulün satın alma siparişi kalemine bağlanması (çağıranın transaction'ında).
export const buildPurchaseOrderOperations=db=>createPurchaseOrderOperations(db);
// Katmanları bağlayıp hazır Express router döndürür.
export function buildPurchasingRouter({db,guard,authenticate,requirePermission}) {
 const suppliers=createSuppliers(db,{parties:buildPartyOperations(db),processTypes:buildProcessTypeReader(db)});
 const orders=createPurchaseOrders(db,{suppliers:createSupplierReader(db),companyProfile:buildCompanyProfileReader(db)});
 return createPurchasingRouter(createPurchasingController(suppliers,createPurchaseRequests(db,{suppliers:createSupplierReader(db)}),orders,
  createSupplierEvaluations(db),createSupplierCertificates(db)),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / public arayüz (modülün tek giriş kapısı). Durum: tedarikçi kartı ve onay durumu UYGULANDI (K-038, K-075);
 * satın alma talebi (K-087), satın alma siparişi (K-099), tedarikçi değerlendirme ve sertifikaları (K-100) UYGULANDI; tedarikçi teklifi PLANLANDI (501).
 * Diğer modüller tedarikçiye yalnız buradan erişir: external modülü gönderimde buildSupplierReader ile onay ve yapabildiği türleri denetler.
 */
