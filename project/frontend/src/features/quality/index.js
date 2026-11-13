// Uygunsuzluk raporları ekranı (Adım 11).
export { default as NonconformancesPage } from './pages/nonconformances.page.jsx';
// Sekme görünürlüğü (yalnız arayüz; asıl denetim backend'de).
export const canReadNonconformances=user=>user.permissions.includes('quality.nonconformances.read');
// Özellik durumu: uygunsuzluk raporu uygulandı; diğer kalite ekranları taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — dışa açık arayüz. Router yoktur; "Uygunsuzluklar" sekmesi App.jsx'te.
 */
