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
// Özellik durumu: uygunsuzluk raporu ve balon listesi uygulandı; diğer kalite ekranları taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — dışa açık arayüz. Router yoktur; "Uygunsuzluklar" sekmesi App.jsx'te.
 */
