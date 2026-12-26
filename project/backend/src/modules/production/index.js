// DB erişim katmanı.
import { createProductionRepository } from './repository.js';
// İş kuralları ve diğer modüllere açılan işlemler.
import { createProductionService,createProductionOperations } from './service.js';
// HTTP işleyicileri.
import { createProductionController } from './controller.js';
// Route tanımları.
import { createProductionRouter } from './routes.js';
// Uç izinleri.
export { PRODUCTION_PERMISSIONS } from './policies.js';
// İş emri numara biçimleri (ekran ve testler).
export { formatOrderWorkOrderNumber,formatWorkOrderNumber } from './schemas.js';
// notifications modülü için: zildeki uyarılar (K-134; salt okuma).
export { createProductionAlerts as buildProductionAlerts } from './alerts.js';
// search modülü için: genel arama (K-135; salt okuma).
export { createProductionSearch as buildProductionSearch } from './search.js';
// reports modülü için: standart rapor (K-137; salt okuma).
export { productionReport } from './report.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// sales modülü için: parça kartı ve iş emri işlemleri (çağıranın transaction'ında).
export const buildProductionOperations=db=>createProductionOperations(createProductionRepository(db));
// İş emri planı (Adım 10): tanımlar, dış proses türleri, firma profili (settings) ve personel (users) okuyucuları.
import { createPlanRepository } from './plan.repository.js';
import { createPlanService } from './plan.service.js';
// Parça revizyonu, standart rota, reçete (K-116).
import { createEngineering } from './engineering.js';
import { buildDefinitionReaders,buildProcessTypeReader,buildCompanyProfileReader } from '../settings/index.js';
import { buildStaffReader,buildStaffPins,buildTrainingReader,buildSkillReader } from '../users/index.js';
// Atölye (Adım 11): PIN (users), uygunsuzluk ve ölçüm (quality).
import { createShopFloorRepository } from './shop-floor.repository.js';
import { createShopFloorService } from './shop-floor.service.js';
// Makine panosu (Ana Sayfa makine durumu ve çizelgesi).
import { createMachineBoard } from './machine-board.js';
// Üretim / Parça Takip Tablosu.
import { createTracking } from './tracking.js';
import { buildNonconformanceOperations,buildMeasurementOperations,buildBalloonListReader,buildCmmProgramGuard,buildColumnMappingReader } from '../quality/index.js';
// Tezgâh kilidi (machines, K-106) ve çizelge girdisi: takvim + bakım (K-108).
import { buildMaintenanceGuard,buildScheduleInputs } from '../machines/index.js';
// Planlama (Adım 25, K-108).
import { createPlanning } from './planning.js';
export { buildSchedule,minutesOf,place,workingIntervals,maintenanceBlocks,dayIntervals,offsetOf,localDay } from './schedule-engine.js';
export { sequenceInput,compatible } from './planning.js';
// secret: PIN doğrulamasının terminal oturumu/IP deneme sınırı anahtarları için (auth gizli anahtarı).
export const buildShopFloorService=(db,{secret=null}={})=>createShopFloorService(createShopFloorRepository(db),{pins:buildStaffPins(db,{secret}),staff:buildStaffReader(db),
 nonconformances:buildNonconformanceOperations(db),measurements:buildMeasurementOperations(db),maintenance:buildMaintenanceGuard(db),
 schedule:createPlanning(db,{inputs:buildScheduleInputs(db)}),skills:buildSkillReader(db),trainings:buildTrainingReader(db),scrapReasons:buildDefinitionReaders(db).scrapReasons,
 cmmPrograms:buildCmmProgramGuard(db),columnMappings:buildColumnMappingReader(db)});
// sales modülü için: sevk edilebilir adet, iş emri kilidi ve sevkiyat adımının ilerletilmesi (Adım 12; çağıranın transaction'ında). PIN kullanılmaz.
export const buildShippingOperations=db=>{const shop=buildShopFloorService(db);return Object.freeze({lockForShipment:shop.lockForShipment,shippableTotals:shop.shippableTotals,shipmentChanged:shop.shipmentChanged,returnStep:shop.returnStep});};
// external modülü için: dış proses / fason adımları, iş emri kilidi ve adımın ilerletilmesi (K-077; çağıranın transaction'ında). PIN kullanılmaz.
export const buildExternalStepOperations=db=>{const shop=buildShopFloorService(db);return Object.freeze({lockForExternal:shop.lockForExternal,externalSteps:shop.externalSteps,externalStepsForOrders:shop.externalStepsForOrders,externalChanged:shop.externalChanged});};
// stock modülü için: iş emri satır kilidi (tahsis / çıkış iş emri kilidi altında; başlığı döner, yoksa null).
export const buildWorkOrderLock=db=>{const shop=buildShopFloorService(db);return Object.freeze({lockWorkOrder:shop.lockForExternal});};
// stock modülü için yarı mamul köprüsü (K-088): iş emri kilidi, dış proses adımının sonraki adımı ve depodan verilince adımların yeniden değerlendirilmesi.
export const buildSemiFinishedOperations=db=>{const shop=buildShopFloorService(db);return Object.freeze({lockWorkOrder:shop.lockForExternal,semiFinishedTarget:shop.semiFinishedTarget,externalChanged:shop.externalChanged});};
// stock modülü için bitmiş ürün deposu (K-132): sevk edilebilir adet, çekilebilecek adet ve çekilince adımların yeniden değerlendirilmesi.
export const buildFinishedGoodsOperations=db=>{const shop=buildShopFloorService(db);return Object.freeze({lockWorkOrder:shop.lockForExternal,shippableTotals:shop.shippableTotals,pullLimit:shop.pullLimit,
 finishedReceived:shop.finishedReceived,externalChanged:shop.externalChanged,returnStep:shop.returnStep});};
// Ofisten yürüyen dış proses adımı kuralı (ekran ve testler).
export { REVISION_STATUSES,perPartValue,bomInput,routingInput,revisionCreateInput } from './engineering.js';
export { EXTERNAL_EXECUTIONS,isOfficeExternal } from './shop-floor.service.js';
// Katmanları bağlayıp hazır Express router döndürür.
export function buildProductionRouter({db,guard,authenticate,requirePermission,secret}) {
 const shop=buildShopFloorService(db,{secret});
 const plan=createPlanService(createPlanRepository(db),{definitions:buildDefinitionReaders(db),processTypes:buildProcessTypeReader(db),staff:buildStaffReader(db),
  companyProfile:buildCompanyProfileReader(db),progress:shop,balloonList:buildBalloonListReader(db)});
 const planRepository=createPlanRepository(db);
 const engineering=createEngineering(db).useOperations((workOrderId,t)=>planRepository.operations(workOrderId,t));
 return createProductionRouter(createProductionController(createProductionService(createProductionRepository(db)),plan,shop,createMachineBoard(db,{inputs:buildScheduleInputs(db)}),createTracking(db,{cmmPrograms:buildCmmProgramGuard(db)}),
  createPlanning(db,{inputs:buildScheduleInputs(db)}),engineering),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / public arayüz. Durum: parts (okuma/güncelleme) ve work-orders (açılış, okuma, acil işareti)
 * UYGULANDI (Adım 09); iş emri planı (Adım 10); atölye takibi, ilk parça, adet kaydı, kalite onayı (Adım 11, /shop-floor); parça revizyonu durumu, standart rota, reçete (K-116); adım atlama (K-136).
 * Modüller arası erişim yalnız bu dosya üzerinden: sales sipariş onayı buildProductionOperations ile parça kartı ve iş emri açar.
 */
