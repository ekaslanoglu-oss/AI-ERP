export {default as PartsPage} from './pages/parts.page.jsx';
// İş emirleri ekranı (Adım 09).
export { default as WorkOrdersPage } from './pages/work-orders.page.jsx';
// Atölye ekranı (Adım 11).
export { default as ShopFloorPage } from './pages/shop-floor.page.jsx';
// Üretim / Parça Takip Tablosu.
export { default as TrackingPage } from './pages/tracking.page.jsx';
// Parça revizyonları, standart rota ve reçete (K-116).
export { default as PartEngineeringPage } from './pages/part-engineering.page.jsx';
// Sekme görünürlüğü.
export { canReadWorkOrders,canUseShopFloor } from './permissions.js';
// Özellik durumu: iş emri listesi, revizyon / rota / reçete (K-116) uygulandı; adım atla / aktar taslak (Q15).
// Planlama (Adım 25, K-108): çizelge, tezgâh sırası, çalışma takvimi.
export { default as PlanningPage } from './pages/planning.page.jsx';
export const canUsePlanning=user=>['production.schedule.read','machines.calendars.read'].some(code=>user.permissions.includes(code));
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — dışa açık arayüz. Router yoktur; ekranlar "İş emirleri", "Takip tablosu" ve "Atölye" sekmeleridir. Parça kartları ekranı kaldırıldı (kart siparişte otomatik açılır).
 */
