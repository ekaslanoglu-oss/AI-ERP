// Tezgâh duruşları ekranı (Üretim → Duruşlar, K-126).
export { default as DowntimePage } from './pages/downtime.page.jsx';
export { canReadDowntime,canReadOee } from './permissions.js';
// OEE raporu (Üretim → OEE, K-127).
export { default as OeePage } from './pages/oee.page.jsx';
// Özellik durumu: duruş kaydı (Adım 40) ve OEE raporu (Adım 41) uygulandı; vardiya, OEE, üretim raporu ve diğer sayfalar taslak.
export const featureStatus = "KISMEN_UYGULANDI";
