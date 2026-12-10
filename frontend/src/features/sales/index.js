// Müşteriler ekranı.
export { default as CustomersPage } from './pages/customers.page.jsx';
// Sekme görünürlüğü.
export { default as QuotesPage } from './pages/quotes.page.jsx';
export { default as OrdersPage } from './pages/orders.page.jsx';
export { default as ShipmentsPage } from './pages/shipments.page.jsx';
export { canReadCustomers,canReadQuotes,canReadOrders,canReadShipments } from './permissions.js';
// Özellik durumu: müşteriler ve şartlar uygulandı; teklif, sipariş, sevkiyat, iade taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — dışa açık arayüz. Router yoktur; ekran "Müşteriler" sekmesi olarak açılır.
 */
