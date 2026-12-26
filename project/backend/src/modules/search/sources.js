// Kayıtları arayan modüller (yalnız public index.js).
import { SALES_PERMISSIONS as SA,buildSalesSearch } from '../sales/index.js';
import { PRODUCTION_PERMISSIONS as PR,buildProductionSearch } from '../production/index.js';
import { QUALITY_PERMISSIONS as Q,buildQualitySearch } from '../quality/index.js';
import { EXTERNAL_PERMISSIONS as E,buildExternalSearch } from '../external/index.js';
import { PURCHASING_PERMISSIONS as PU,buildPurchasingSearch } from '../purchasing/index.js';
import { STOCK_PERMISSIONS as S,buildStockSearch } from '../stock/index.js';
// Arama kaynakları (K-135): [tür, bu izinlerden biri yeter, okuyucu]. İzinler kaydın kendi ayrıntı ucuyla aynıdır. Sıra, ekrandaki sıradır.
export function buildSources(db) {
 const sales=buildSalesSearch(db), production=buildProductionSearch(db), quality=buildQualitySearch(db), external=buildExternalSearch(db), purchasing=buildPurchasingSearch(db), stock=buildStockSearch(db);
 return Object.freeze([
  ['work_order',[PR.workOrdersRead],production.workOrders],['part',[PR.partsRead],production.parts],['customer',[SA.customersRead],sales.customers],['order',[SA.ordersRead],sales.orders],
  ['quote',[SA.quotesRead],sales.quotes],['shipment',[SA.shipmentsRead,'quality.inspections.decide'],sales.shipments],['return',[SA.returnsRead],sales.returns],
  ['dispatch',[E.dispatchesRead,E.receiptsDecide],external.dispatches],['stock_item',[S.itemsRead],stock.items],['stock_lot',[S.itemsRead,S.lotsDecide],stock.lots],['instrument',[S.instrumentsRead],stock.instruments],
  ['supplier',[PU.suppliersRead],purchasing.suppliers],['purchase_order',[PU.ordersRead],purchasing.orders],['nonconformance',[Q.nonconformancesRead],quality.nonconformances],
  ['corrective_action',[Q.correctiveActionsRead],quality.correctiveActions],['fai_report',[Q.faiRead],quality.faiReports],['document',[Q.documentsRead],quality.documents],['audit',[Q.auditsRead],quality.audits],
  ['complaint',[Q.complaintsRead],quality.complaints],['risk',[Q.risksRead],quality.risks],['scrap',[Q.scrapRead],quality.scrap],
 ]);
}
