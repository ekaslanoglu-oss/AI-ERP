// Dış proses ekranı (gönderim, dışarıdaki parçalar, dönüş, GKK, FM-036 formu).
export { default as ExternalPage } from './pages/dispatches.page.jsx';
export { canReadDispatches } from './permissions.js';
// Tedarikçiye giden e-posta bileşeni (sipariş, teklif talebi, gönderim ayrıntısında; K-114).
export { default as SupplierEmail } from './pages/emails.page.jsx';
// Özellik durumu: gönderim / dönüş / GKK, dış proses siparişleri (SAS görünümü) ve giden e-posta uygulandı; gelen e-posta eşleştirme taslak (Q11).
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / external özelliği — dışa açık arayüz. Router yoktur; ekran "Üretim → Dış proses" olarak açılır.
 */
