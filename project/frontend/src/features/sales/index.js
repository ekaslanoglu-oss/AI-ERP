// Müşteriler ekranı.
export { default as CustomersPage } from './pages/customers.page.jsx';
// Sekme görünürlüğü.
export { canReadCustomers } from './permissions.js';
// Özellik durumu: müşteriler ve şartlar uygulandı; teklif, sipariş, sevkiyat, iade taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — dışa açık arayüz. Router yoktur; ekran "Müşteriler" sekmesi olarak açılır.
 */
