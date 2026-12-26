// Uygunsuzluk raporu veri erişimi ve işlemleri.
import { createNonconformances } from './nonconformances.js';
// Route tanımları.
import { createQualityRouter } from './routes.js';
// Uç izinleri.
export { QUALITY_PERMISSIONS } from './policies.js';
// Numara biçimi ve sabitler (ekran ve testler).
export { formatNonconformanceNumber,DISPOSITIONS,presentNonconformance } from './nonconformances.js';
// notifications modülü için: zildeki uyarılar (K-134; salt okuma).
export { createQualityAlerts as buildQualityAlerts } from './alerts.js';
// search modülü için: genel arama (K-135; salt okuma).
export { createQualitySearch as buildQualitySearch } from './search.js';
// reports modülü için: standart rapor (K-137; salt okuma).
export { qualityReport } from './report.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// production modülü için: atölye işlemlerinde rapor açma, karar ve kapanış (çağıranın transaction'ında).
export const buildNonconformanceOperations=db=>createNonconformances(db);
// production modülü için: ölçüm değerleri (ilk parça ve örnek).
import { createMeasurements } from './measurements.js';
export const buildMeasurementOperations=db=>createMeasurements(db);
// Balon listesi (K-090).
import { createControlPlans } from './control-plans.js';
// production modülü için: iş emri planında parça revizyonunun balon listesi (çağıranın transaction'ında; liste yoksa null).
export const buildBalloonListReader=db=>({forPartRevision:createControlPlans(db).forPartRevision});
// DÖF (CAPA, K-094).
import { createCorrectiveActions } from './corrective-actions.js';
export { CAPA_METHODS,formatCapaNumber } from './corrective-actions.js';
// FAI raporu (K-107, AS9102).
import { createFaiReports,createFaiGate } from './fai-reports.js';
export { FAI_TYPES,FAI_REASONS,FAI_STATUSES,FORM1_FIELDS,formatFaiNumber,form1Input,form2Input,form3Input,faiCreateInput,faiUpdateInput,submitProblems,mergeForm3 } from './fai-reports.js';
// sales modülü için: sevkiyat FAI kapısı (çağıranın transaction'ında; ilk ürün işaretli iş emrinde onaylı FAI yoksa 409).
export const buildFaiGate=db=>createFaiGate(db);
// Denetimler (K-118).
import { createAudits } from './audits.js';
export { AUDIT_TYPES,AUDIT_STATUSES,FINDING_KINDS,DEPARTMENTS,formatAuditNumber } from './audits.js';
// Yönetim gözden geçirmesi (K-123).
import { createManagementReviews } from './management-reviews.js';
export { REVIEW_STATUSES,ACTION_KINDS,COMMENT_KEYS,formatReviewNumber } from './management-reviews.js';
// Hurda (K-125).
import { createScrap } from './scrap.js';
export { SCRAP_STATUSES,DESTRUCTION_METHODS,SALE_MATERIALS,SALE_FORMS,formatScrapNumber,formatScrapSaleNumber } from './scrap.js';
// Şüpheli malzeme (K-128).
import { createSuspectMaterial,createSuspectMaterialGate } from './suspect-material.js';
export { SUSPECT_TARGETS,SUSPECT_STATUSES,NOTIFIED_PARTIES,formatSuspectNumber } from './suspect-material.js';
// sales modülü için: şüpheli / sahte malzeme giden iş emrinin sevkiyatını durduran kapı (çağıranın transaction'ında).
export const buildSuspectMaterialGate=db=>createSuspectMaterialGate(db);
// Doküman yönetimi (K-130); dosya içeriği files modülünün deposunda.
import { createDocuments } from './documents.js';
import { buildFileStore } from '../files/index.js';
export { DOCUMENT_CATEGORIES } from './documents.js';
// Kalite hedefleri (K-133).
import { createObjectives,createObjectiveChecks } from './objectives.js';
// sales modülü için: sevkiyat çıkınca etkin hedeflerin yeniden hesabı (çağıranın transaction'ında).
export const buildObjectiveChecks=_db=>createObjectiveChecks();
// Müşteri şikâyetleri (K-142).
import { createComplaints } from './complaints.js';
export { COMPLAINT_CHANNELS,COMPLAINT_TOPICS,formatComplaintNumber } from './complaints.js';
// Risk ve fırsat kaydı (K-124).
import { createRisks } from './risks.js';
export { RISK_KINDS,RISK_CATEGORIES,RISK_LEVELS,REVIEW_MONTHS,riskLevel,formatRiskNumber } from './risks.js';
// CMM programları (K-119).
import { createCmmPrograms,createCmmProgramGuard } from './cmm-programs.js';
export { CMM_PROGRAM_STATUSES,isCmmStepName } from './cmm-programs.js';
// production modülü için: atölyede CMM adımı başlatılırken geçerli program kontrolü ve takip tablosu (çağıranın transaction'ında).
export const buildCmmProgramGuard=_db=>createCmmProgramGuard();
// CMM rapor sütun eşleme şablonları (K-120).
import { createColumnMappings,createColumnMappingReader } from './column-mappings.js';
export { DELIMITERS,DECIMAL_SEPARATORS } from './column-mappings.js';
// production modülü için: tabletteki etkin şablonlar (çağıranın transaction'ında).
export const buildColumnMappingReader=_db=>createColumnMappingReader();
// Kalite blokajı (K-121): production (iş emri kilidi, sevk edilebilir adet) ve users (kalite personeli) public index'lerinden.
import { createHolds } from './holds.js';
import { buildShippingOperations,buildExternalStepOperations } from '../production/index.js';
import { buildStaffAccountReader } from '../users/index.js';
export { HOLD_TARGETS,HOLD_STATUSES } from './holds.js';
const buildHolds=db=>{const shipping=buildShippingOperations(db), external=buildExternalStepOperations(db);
 return createHolds(db,{production:{...shipping,externalChanged:external.externalChanged},nonconformances:createNonconformances(db),staffAccounts:buildStaffAccountReader(db)});};
const buildSuspectMaterial=db=>createSuspectMaterial(db,{production:{...buildShippingOperations(db),externalChanged:buildExternalStepOperations(db).externalChanged},
 nonconformances:createNonconformances(db),staffAccounts:buildStaffAccountReader(db)});
// Katmanları bağlayıp hazır Express router döndürür.
export function buildQualityRouter({db,guard,authenticate,requirePermission,fileStorageDir}) {
 const files=buildFileStore(db,{dir:fileStorageDir});
 const correctiveActions=createCorrectiveActions(db);
 return createQualityRouter(createNonconformances(db,correctiveActions),createControlPlans(db),correctiveActions,createFaiReports(db),createAudits(db,{files}),createCmmPrograms(db),createColumnMappings(db),buildHolds(db),createManagementReviews(db),createRisks(db),createScrap(db),buildSuspectMaterial(db),createDocuments(db,{files}),createObjectives(db),createComplaints(db),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / public arayüz (modülün tek giriş kapısı). Durum: uygunsuzluk (UYG) raporu UYGULANDI (Adım 11);
 * balon listesi (quality.control_plans/characteristics, K-090) UYGULANDI; DÖF (CAPA, K-094) UYGULANDI; FAI raporu (K-107) denetimler (K-118) CMM programları (K-119), CMM sütun eşleme (K-120) kalite blokajı (K-121) , yönetim gözden geçirmesi (K-123) , risk kaydı (K-124), hurda (K-125) ve şüpheli malzeme (K-128) UYGULANDI; doküman (K-130) ve kalite hedefleri (K-133) UYGULANDI; diğer kaynaklar PLANLANDI (501).
 * Ölçüm değerleri (quality.measurements) atölye akışının parçası olarak production modülünün transaction'ında yazılır.
 */
