// Tedarikçiler ekranı.
export { default as SuppliersPage } from './pages/suppliers.page.jsx';
export { canReadSuppliers } from './permissions.js';
// Özellik durumu: tedarikçi kartı uygulandı; satın alma, mal kabul, değerlendirme taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — dışa açık arayüz. Router yoktur; ekran "Satın alma → Tedarikçiler" olarak açılır.
 */
