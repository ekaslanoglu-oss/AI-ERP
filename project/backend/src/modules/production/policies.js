// production modülünün uygulanmış uç izinleri (contract.json ve migration 20261109000100 ile aynı).
export const PRODUCTION_PERMISSIONS=Object.freeze({
 // Parça kartı.
 partsRead:'production.parts.read',partsUpdate:'production.parts.update',
 // İş emri: okuma ve acil işareti. Açma ve iptal sipariş komutlarıyla (sales.orders.confirm / cancel) yapılır.
 workOrdersRead:'production.work-orders.read',workOrdersMarkUrgent:'production.work-orders.mark-urgent',
 // İş emri planı ve üretime açma (Adım 10; migration 20261112000100).
 workOrdersUpdate:'production.work-orders.update',workOrdersRelease:'production.work-orders.release',
 // Atölye (Adım 11; migration 20261114000100): PIN'li atölye işlemleri ve kayıt iptali.
 shopFloorUse:'production.shop-floor.use',operationsCorrect:'production.operations.correct',
 // Adım atlama isteğinin kararı (K-136; migration 20261225000600).
 skipApprove:'production.operations.approve-skip',
 // Planlama (Adım 25, K-108; migration 20261213000300): çizelge okuma ve tezgâh sırasını elle düzenleme.
 scheduleRead:'production.schedule.read',scheduleUpdate:'production.schedule.update',
 // Parça revizyonu, standart rota ve reçete (K-116; migration 20261218000500). Okuma production.parts.read ile.
 revisionsManage:'production.part-revisions.manage',routingsManage:'production.routings.manage',bomsManage:'production.boms.manage',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / yetki politikası (Adım 09). İş emri bu adımda yalnız sipariş onayıyla açılır ve sipariş
 * (veya kalem) iptaliyle iptal olur; bu yüzden production.work-orders.create/cancel uçları yoktur.
 */
