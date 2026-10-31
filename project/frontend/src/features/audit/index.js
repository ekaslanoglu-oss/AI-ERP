// Denetim kayıtları ekranı.
export { default as AuditLogsPage } from './pages/audit-logs.page.jsx';
// Hassas okuma kayıtları ekranı.
export { default as AccessLogsPage } from './pages/access-logs.page.jsx';
// Menü görünürlüğü yardımcıları.
export { canReadAuditLogs,canReadAccessLogs } from './permissions.js';
// Özellik durumu: iki ekran uygulandı; forms/offline/queries taslak kalır.
export const featureStatus = "UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / audit özelliği — dışa açık arayüz.
 * App.jsx bu dosyadan ekranları ve izin yardımcılarını alır; özelliğin iç dosyalarını doğrudan import etmez.
 * Router henüz yoktur; ekranlar çalışma alanında sekme olarak açılır.
 */
