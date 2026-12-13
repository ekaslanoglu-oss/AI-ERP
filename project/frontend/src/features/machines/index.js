// Bakım ekranı (tezgâh durumu, bakım / arıza emirleri, bakım planları).
export { default as MaintenancePage } from './pages/maintenance.page.jsx';
export { canReadMaintenance } from './permissions.js';
// Özellik durumu: tezgâh bakımı uygulandı (Adım 23); takvimler taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / machines özelliği — dışa açık arayüz. Router yoktur; ekran "Üretim → Bakım" olarak açılır.
 * Makine ve tezgâh grubu tanımları Tanımlar ekranındadır (settings).
 */
