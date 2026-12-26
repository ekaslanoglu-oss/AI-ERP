// Olay teslimleri (teslim hataları) ekranı.
export { default as FailedDeliveriesPage } from './pages/failed-deliveries.page.jsx';
// Sekme görünürlüğü yardımcıları.
export { default as CompanyProfilePage } from './pages/company-profile.page.jsx';
export { default as SettingsPage } from './pages/settings.page.jsx';
export { default as ProcessTypesPage } from './pages/process-types.page.jsx';
export { default as DefinitionsPage,definitionSections } from './pages/definitions.page.jsx';
export { canReadFailedDeliveries,canRetryFailedDeliveries,canReadCompanyProfile,canUpdateCompanyProfile,canReadSettings,canUpdateSettings,canReadProcessTypes,canUpdateProcessTypes,canReadDefinitions } from './permissions.js';
// Özellik durumu: retention-policies ekranı taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / settings özelliği — dışa açık arayüz. App.jsx ekranı ve izin yardımcılarını buradan alır.
 * Router henüz yoktur; ekran çalışma alanında "Teslim hataları" sekmesi olarak açılır.
 */
