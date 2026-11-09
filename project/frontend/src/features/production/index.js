// İş emirleri ve parça kartı ekranları (Adım 09).
export { default as WorkOrdersPage } from './pages/work-orders.page.jsx';
export { default as PartsPage } from './pages/parts.page.jsx';
// Sekme görünürlüğü.
export { canReadWorkOrders,canReadParts } from './permissions.js';
// Özellik durumu: iş emri listesi ve parça kartı uygulandı; rota, reçete, operasyon taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — dışa açık arayüz. Router yoktur; ekranlar "İş emirleri" ve "Parçalar" sekmeleridir.
 */
