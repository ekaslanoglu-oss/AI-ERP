// Kullanıcılar ekranı.
export { default as UsersPage } from './pages/users.page.jsx';
// Roller ve izinler ekranı (izin kataloğu bu ekranda gösterilir).
export { default as RolesPage } from './pages/roles.page.jsx';
// Personel yetkinlikleri (K-117).
export { default as SkillsPage } from './pages/skills.page.jsx';
// Sekme görünürlüğü yardımcıları.
export { canReadUsers, canReadRoles } from './permissions.js';
// Özellik durumu: kullanıcı, rol ve izin ekranları uygulandı; operatör yetkinlikleri (skills) PLANLANDI.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / users özelliği — dışa açık arayüz. App.jsx ekranları ve izin yardımcılarını buradan alır.
 * Router henüz yoktur; ekranlar çalışma alanında sekme olarak açılır. permissions.page.jsx (ayrı katalog ekranı) ve
 * skills.page.jsx taslak kalır: izin kataloğu roller ekranında, yetkinlikler MES ile gelecek.
 */
