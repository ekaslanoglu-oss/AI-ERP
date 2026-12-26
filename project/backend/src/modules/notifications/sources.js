// Uyarıları okuyan modüller (yalnız public index.js).
import { PRODUCTION_PERMISSIONS as PR,buildProductionAlerts } from '../production/index.js';
import { QUALITY_PERMISSIONS as Q,buildQualityAlerts } from '../quality/index.js';
import { STOCK_PERMISSIONS as S,buildStockAlerts } from '../stock/index.js';
import { EXTERNAL_PERMISSIONS as E,buildExternalAlerts } from '../external/index.js';
import { PURCHASING_PERMISSIONS as PU,buildPurchasingAlerts } from '../purchasing/index.js';
import { MACHINES_PERMISSIONS as M,buildMachineAlerts } from '../machines/index.js';
import { SALES_PERMISSIONS as SA,buildSalesAlerts } from '../sales/index.js';
import { STAFF_PERMISSIONS as ST,buildTrainingAlerts } from '../users/index.js';
const QUALITY_DECIDE='quality.inspections.decide';
// Bildirim kaynakları (K-134): [ad, bu izinlerden biri yeter, okuyucu]. İzinler ilgili listenin kendi okuma ucuyla aynıdır.
export function buildSources(db) {
 const production=buildProductionAlerts(db), quality=buildQualityAlerts(db), stock=buildStockAlerts(db), external=buildExternalAlerts(db),
  purchasing=buildPurchasingAlerts(db), machines=buildMachineAlerts(db), sales=buildSalesAlerts(db), trainings=buildTrainingAlerts(db);
 return Object.freeze([
  ['İş emri terminleri',[PR.workOrdersRead],production.dueWorkOrders],
  ['Atölye kontrolleri',[PR.shopFloorUse,QUALITY_DECIDE],production.pendingEntries],
  ['İlk parça onayları',[PR.shopFloorUse,QUALITY_DECIDE],production.pendingFirstPieces],
  ['Adım atlama istekleri',[PR.skipApprove,PR.workOrdersRead],production.pendingSkips],
  ['Dış proses dönüşleri',[E.dispatchesRead,E.receiptsDecide],external.pendingReceipts],
  ['Gelen malzeme onayları',[S.itemsRead,S.lotsDecide],stock.quarantineLots],
  ['Bitmiş ürün çekme',[S.itemsRead,S.lotsDecide],stock.finishedRequests],
  ['Sevkiyat onayları',[SA.shipmentsRead,QUALITY_DECIDE],sales.shipmentsAwaitingQuality],
  ['Uygunsuzluklar',[Q.nonconformancesRead],quality.openNonconformances],
  ['Müşteri şikâyetleri',[Q.complaintsRead],quality.complaints],
  ['Kalibrasyon',[S.instrumentsRead],stock.calibrations],
  ['Tedarikçi sertifikaları',[PU.suppliersRead],purchasing.certificates],
  ['Tedarikçi proses onayları',[PU.processApprovalsRead],purchasing.processApprovals],
  ['Kritik stok',[S.itemsRead],stock.criticalItems],
  ['Eğitimler',[ST.trainingsRead],trainings.trainings],
  ['Eğitim tekrarları',[ST.trainingsManage],trainings.repeats],
  ['Tezgâh arızaları',[M.ordersRead],machines.breakdowns],
 ]);
}
