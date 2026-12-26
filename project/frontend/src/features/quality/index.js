// Uygunsuzluk raporları ekranı (Adım 11).
export { default as NonconformancesPage } from './pages/nonconformances.page.jsx';
// Kalite ana ekranı: bekleyen onaylar, GKK, UYG, sevkiyat kalite onayı, kalibrasyon (salt okuma).
export { default as QualityDashboardPage } from './pages/dashboard.page.jsx';
export const canReadQualityDashboard=user=>['quality.nonconformances.read','quality.inspections.decide','external.receipts.decide-quality','stock.lots.decide-quality'].some(code=>user.permissions.includes(code));
// Sekme görünürlüğü (yalnız arayüz; asıl denetim backend'de).
export const canReadNonconformances=user=>user.permissions.includes('quality.nonconformances.read');
// Balon listeleri (K-090): parça revizyonu başına balonlu ölçü listesi, Excel'den yapıştırma.
export { default as ControlPlansPage } from './pages/control-plans.page.jsx';
export const canReadControlPlans=user=>user.permissions.includes('quality.control-plans.read');
// DÖF (CAPA, K-094): UYG raporundan açılan 8D faaliyetleri.
export { default as CorrectiveActionsPage } from './pages/corrective-actions.page.jsx';
export const canReadCorrectiveActions=user=>user.permissions.includes('quality.corrective-actions.read');
// FAI raporları (K-107, AS9102): ilk ürün işaretli iş emrinin sevkiyatı onaylı FAI ister.
export { default as FaiReportsPage } from './pages/fai-reports.page.jsx';
export const canReadFaiReports=user=>user.permissions.includes('quality.fai-reports.read');
// Denetimler (K-118): iç ve dış denetimler, bulgular, bulgudan DÖF.
export { default as AuditsPage } from './pages/audits.page.jsx';
export const canReadAudits=user=>user.permissions.includes('quality.audits.read');
// CMM programları (K-119): parça revizyonu başına program kaydı; programsız parçada atölyede CMM adımı başlamaz.
export { default as CmmProgramsPage } from './pages/cmm-programs.page.jsx';
export const canReadCmmPrograms=user=>user.permissions.includes('quality.cmm-programs.read');
// CMM rapor ayarı (sütun eşleme, K-120); menüde Tanımlar altında.
export { default as ColumnMappingsPage } from './pages/column-mappings.page.jsx';
export const canReadColumnMappings=user=>user.permissions.includes('quality.column-mappings.read');
// Yönetim gözden geçirmesi (K-123).
export { default as ManagementReviewsPage } from './pages/management-reviews.page.jsx';
export const canReadManagementReviews=user=>user.permissions.includes('quality.management-reviews.read');
// Hurda (K-125).
export { default as ScrapPage } from './pages/scrap.page.jsx';
export const canReadScrap=user=>user.permissions.includes('quality.scrap.read');
// Doküman yönetimi (K-130); LinkedDocuments parça, iş emri, atölye ve müşteri ekranlarında kullanılır.
export { default as DocumentsPage } from './pages/documents.page.jsx';
export { default as LinkedDocuments } from './linked-documents.jsx';
export const canReadDocuments=user=>user.permissions.includes('quality.documents.read');
// Şüpheli malzeme (K-128).
export { default as SuspectMaterialPage } from './pages/suspect-material.page.jsx';
export const canReadSuspectMaterial=user=>user.permissions.includes('quality.suspect-material.read');
// Müşteri şikâyetleri (K-142).
export { default as ComplaintsPage } from './pages/complaints.page.jsx';
export const canReadComplaints=user=>user.permissions.includes('quality.complaints.read');
// Risk ve fırsat kaydı (K-124).
export { default as ObjectivesPage } from './pages/objectives.page.jsx';
export const canReadObjectives=user=>user.permissions.includes('quality.objectives.read');
export { default as RisksPage } from './pages/risks.page.jsx';
export const canReadRisks=user=>user.permissions.includes('quality.risks.read');
// Kalite blokajı (K-121).
export { default as HoldsPage } from './pages/holds.page.jsx';
export const canReadHolds=user=>user.permissions.includes('quality.holds.read');
// Özellik durumu: uygunsuzluk raporu, balon listesi, DÖF, FAI, denetimler ve CMM programları uygulandı; diğer kalite ekranları taslak.
export const featureStatus = "KISMEN_UYGULANDI";

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / quality özelliği — dışa açık arayüz. Router yoktur; "Uygunsuzluklar" sekmesi App.jsx'te.
 */
