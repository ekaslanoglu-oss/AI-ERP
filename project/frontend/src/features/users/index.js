// Kullanıcılar ekranı.
export { default as UsersPage } from './pages/users.page.jsx';
// Roller ve izinler ekranı (izin kataloğu bu ekranda gösterilir).
export { default as RolesPage } from './pages/roles.page.jsx';
// Personel yetkinlikleri (K-117).
export { default as SkillsPage } from './pages/skills.page.jsx';
// Eğitim kayıtları (K-140).
export { default as TrainingsPage } from './pages/trainings.page.jsx';
// Sekme görünürlüğü yardımcıları.
export { canReadUsers, canReadRoles } from './permissions.js';
// Özellik durumu: kullanıcı, rol ve izin ekranları ve personel yetkinlikleri (skills, K-117) uygulandı.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / users özelliği — dışa açık arayüz. App.jsx ekranları ve izin yardımcılarını buradan alır.
 * Router henüz yoktur; ekranlar çalışma alanında sekme olarak açılır. İzin kataloğu ayrı ekranda değil,
 * roller ekranındadır.
 */
