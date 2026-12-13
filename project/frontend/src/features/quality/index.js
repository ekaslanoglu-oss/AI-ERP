// Uygunsuzluk raporları ekranı (Adım 11).
export { default as NonconformancesPage } from './pages/nonconformances.page.jsx';
// Kalite ana ekranı: bekleyen onaylar, GKK, UYG, sevkiyat kalite onayı, kalibrasyon (salt okuma).
export { default as QualityDashboardPage } from './pages/dashboard.page.jsx';
export const canReadQualityDashboard=user=>['quality.nonconformances.read','quality.inspections.decide','external.receipts.decide-quality','stock.lots.decide-quality'].some(code=>user.permissions.includes(code));
// Sekme görünürlüğü (yalnız arayüz; asıl denetim backend'de).
export const canReadNonconformances=user=>user.permissions.includes('quality.nonconformances.read');
// Balon listeleri (K-090): parça revizyonu başına balonlu ölçü listesi, Excel'den yapıştırma.
export { default as ControlPlansPage } from './pages/control-plans.page.jsx';
export const canReadControlPlans=user=>user.permissions.includes('quality.control-plans.read');
// DÖF (CAPA, K-094): UYG raporundan açılan 8D faaliyetleri.
export { default as CorrectiveActionsPage } from './pages/corrective-actions.page.jsx';
export const canReadCorrectiveActions=user=>user.permissions.includes('quality.corrective-actions.read');
// FAI raporları (K-107, AS9102): ilk ürün işaretli iş emrinin sevkiyatı onaylı FAI ister.
export { default as FaiReportsPage } from './pages/fai-reports.page.jsx';
export const canReadFaiReports=user=>user.permissions.includes('quality.fai-reports.read');
// Özellik durumu: uygunsuzluk raporu, balon listesi, DÖF ve FAI uygulandı; diğer kalite ekranları taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — dışa açık arayüz. Router yoktur; "Uygunsuzluklar" sekmesi App.jsx'te.
 */
