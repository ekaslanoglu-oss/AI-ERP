// Depo çekirdeği (K-079…K-082).
import { createStock } from './stock.js';
// Ölçüm aletleri ve kalibrasyon (K-084).
import { createInstruments } from './instruments.js';
// Yarı mamul depo: dış proses / fason dönüşü → depo → sonraki adım (K-078, K-088).
import { createSemiFinished } from './semi-finished.js';
export { SEMI_FINISHED_STATUSES,storeInput,semiIssueInput } from './semi-finished.js';
export { DUE_SOON_DAYS,calibrationState,instrumentInput,calibrationInput } from './instruments.js';
// HTTP işleyicileri ve route'lar.
import { createStockController } from './controller.js';
import { createStockRouter } from './routes.js';
// Modüller arası: iş emri kilidi (production), hesaba bağlı personel (users).
import { buildWorkOrderLock,buildSemiFinishedOperations } from '../production/index.js';
import { buildStaffAccountReader } from '../users/index.js';
// Satın alma talebi (K-087).
import { buildPurchaseRequestOperations,buildPurchaseOrderOperations } from '../purchasing/index.js';
// Uç izinleri.
export { STOCK_PERMISSIONS } from './policies.js';
// Numara biçimleri ve doğrulayıcılar (ekran ve testler).
export { ITEM_KINDS,LOT_STATUSES,formatGkkNumber,formatIssueNumber,itemInput,receiveInput,adjustInput,locationInput } from './stock.js';
// Servis komut çalıştırıcısı (planlanan kaynaklar; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Katmanları bağlayıp hazır Express router döndürür.
export function buildStockRouter({db,guard,authenticate,requirePermission}) {
 const stock=createStock(db,{production:buildWorkOrderLock(db),staffAccounts:buildStaffAccountReader(db),purchasing:buildPurchaseRequestOperations(db),purchaseOrders:buildPurchaseOrderOperations(db)});
 return createStockRouter(createStockController(stock,createInstruments(db),createSemiFinished(db,{production:buildSemiFinishedOperations(db)})),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / public arayüz. Durum: stok kartı, mal kabul (lot), GKK, iş emrine tahsis, çıkış fişi, iade ve sayım düzeltmesi UYGULANDI
 * (firma mimari belgesi Bölüm 07–08; K-079…K-082); yarı mamul depo (dış proses dönüşü → depo girişi → üretime ver; K-078, K-088) UYGULANDI. Depo/raf tanımı, transfer, sayım fişi, ölçüm aleti / kalibrasyon, takım PLANLANDI (501).
 * Atölye, iş emrinin tahsislerini production tarafında SQL ile okur (ilk talaşlı adım çıkış fişi ister); bu modül production'a yalnız iş emri kilidi için erişir.
 */
