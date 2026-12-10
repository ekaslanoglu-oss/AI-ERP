// Depo ekranı (stok kartları, lotlar / GKK, tahsis ve çıkış, hareket defteri).
export { default as StockPage } from './pages/stock.page.jsx';
export { canReadStock } from './permissions.js';
// Özellik durumu: depo çekirdeği uygulandı; ölçüm aleti, kalibrasyon, takım, transfer, sayım fişi taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / stock özelliği — dışa açık arayüz. Router yoktur; ekran "Depo" olarak açılır.
 */
