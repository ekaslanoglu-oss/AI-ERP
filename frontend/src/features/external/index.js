// Dış proses ekranı (gönderim, dışarıdaki parçalar, dönüş, GKK, FM-036 formu).
export { default as ExternalPage } from './pages/dispatches.page.jsx';
export { canReadDispatches } from './permissions.js';
// Özellik durumu: gönderim / dönüş / GKK uygulandı; dış proses siparişi ve e-posta takibi taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / external özelliği — dışa açık arayüz. Router yoktur; ekran "Üretim → Dış proses" olarak açılır.
 */
