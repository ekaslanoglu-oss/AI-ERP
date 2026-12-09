// Tedarikçiler ekranı.
export { default as SuppliersPage } from './pages/suppliers.page.jsx';
export { default as PurchaseRequestsPage } from './pages/requests.page.jsx';
export { default as PurchaseOrdersPage } from './pages/orders.page.jsx';
export { default as SupplierEvaluationsPage } from './pages/evaluations.page.jsx';
export { canReadSuppliers,canReadPurchaseRequests,canReadPurchaseOrders,canReadEvaluations } from './permissions.js';
// Özellik durumu: tedarikçi kartı ve sertifikaları, satın alma talebi, satın alma siparişi ve tedarikçi değerlendirme uygulandı; tedarikçi teklifi taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — dışa açık arayüz. Router yoktur; ekran "Satın alma → Tedarikçiler" olarak açılır.
 */
