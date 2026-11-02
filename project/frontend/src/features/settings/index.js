// Olay teslimleri (teslim hataları) ekranı.
export { default as FailedDeliveriesPage } from './pages/failed-deliveries.page.jsx';
// Sekme görünürlüğü yardımcıları.
export { canReadFailedDeliveries,canRetryFailedDeliveries } from './permissions.js';
// Özellik durumu: failed-deliveries uygulandı; settings, definitions, retention-policies ekranları taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — dışa açık arayüz. App.jsx ekranı ve izin yardımcılarını buradan alır.
 * Router henüz yoktur; ekran çalışma alanında "Teslim hataları" sekmesi olarak açılır.
 */
