// Depo çekirdeği (K-079…K-082).
import { createStock } from './stock.js';
// Ölçüm aletleri ve kalibrasyon (K-084).
import { createInstruments } from './instruments.js';
// Yarı mamul depo: dış proses / fason dönüşü → depo → sonraki adım (K-078, K-088).
import { createSemiFinished } from './semi-finished.js';
export { SEMI_FINISHED_STATUSES,storeInput,semiIssueInput } from './semi-finished.js';
export { DUE_SOON_DAYS,calibrationState,instrumentInput,calibrationInput } from './instruments.js';
// Stok türleri tanım listesi (K-109).
import { buildItemKinds } from './item-kinds.js';
// HTTP işleyicileri ve route'lar.
import { createStockController } from './controller.js';
import { createStockRouter } from './routes.js';
// Modüller arası: iş emri kilidi (production), hesaba bağlı personel (users).
import { buildWorkOrderLock,buildSemiFinishedOperations,buildFinishedGoodsOperations } from '../production/index.js';
// Bitmiş ürün deposu (K-132): FAI ve şüpheli malzeme kapıları, UYG (quality).
import { createFinishedGoods } from './finished-goods.js';
import { buildFaiGate,buildSuspectMaterialGate,buildNonconformanceOperations } from '../quality/index.js';
export { FINISHED_REQUEST_STATUSES,formatFinishedNumber,finishedStoreInput,finishedRequestInput,finishedDecisionInput } from './finished-goods.js';
import { buildStaffAccountReader,buildStaffPins,buildStaffReader } from '../users/index.js';
// Satın alma talebi (K-087).
import { buildPurchaseRequestOperations,buildPurchaseOrderOperations } from '../purchasing/index.js';
// Uç izinleri.
export { STOCK_PERMISSIONS } from './policies.js';
// Numara biçimleri ve doğrulayıcılar (ekran ve testler).
export { ITEM_KINDS,ITEM_KIND_USAGES,ITEM_CODE_PREFIXES,formatItemCode,LEDGER_KINDS,LOT_STATUSES,formatGkkNumber,formatIssueNumber,itemInput,receiveInput,adjustInput,locationInput } from './stock.js';
// notifications modülü için: zildeki uyarılar (K-134; salt okuma).
export { createStockAlerts as buildStockAlerts } from './alerts.js';
// search modülü için: genel arama (K-135; salt okuma).
export { createStockSearch as buildStockSearch } from './search.js';
// reports modülü için: standart rapor (K-137; salt okuma).
export { stockReport } from './report.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Katmanları bağlayıp hazır Express router döndürür.
// secret: teslim alan PIN'inin deneme sınırı anahtarı (atölyeyle aynı; K-103).
export function buildStockRouter({db,guard,authenticate,requirePermission,secret=null}) {
 const pins=buildStaffPins(db,{secret});
 const stock=createStock(db,{production:buildWorkOrderLock(db),staffAccounts:buildStaffAccountReader(db),purchasing:buildPurchaseRequestOperations(db),purchaseOrders:buildPurchaseOrderOperations(db),
  pins,staff:buildStaffReader(db)});
 return createStockRouter(createStockController(stock,createInstruments(db),createSemiFinished(db,{production:buildSemiFinishedOperations(db),pins}),
  createFinishedGoods(db,{production:buildFinishedGoodsOperations(db),gates:[buildFaiGate(db),buildSuspectMaterialGate(db)],nonconformances:buildNonconformanceOperations(db),staffAccounts:buildStaffAccountReader(db)})),{guard,authenticate,requirePermission},{itemKinds:buildItemKinds(db)});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / public arayüz. Durum: stok kartı, mal kabul (lot), GKK, iş emrine tahsis, çıkış fişi, iade ve sayım düzeltmesi UYGULANDI
 * (firma mimari belgesi Bölüm 07–08; K-079…K-082); yarı mamul depo (dış proses dönüşü → depo girişi → üretime ver; K-078, K-088) UYGULANDI. Depo/raf tanımı, transfer, sayım fişi ve cihaz kartı üzerinden kalibrasyon uygulanmıştır.
 * Atölye, iş emrinin tahsislerini production tarafında SQL ile okur (ilk talaşlı adım çıkış fişi ister); bu modül production'a yalnız iş emri kilidi için erişir.
 */
