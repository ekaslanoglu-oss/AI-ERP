// production modülünün uygulanmış uç izinleri (contract.json ve migration 20261109000100 ile aynı).
export const PRODUCTION_PERMISSIONS=Object.freeze({
 // Parça kartı.
 partsRead:'production.parts.read',partsUpdate:'production.parts.update',
 // İş emri: okuma ve acil işareti. Açma ve iptal sipariş komutlarıyla (sales.orders.confirm / cancel) yapılır.
 workOrdersRead:'production.work-orders.read',workOrdersMarkUrgent:'production.work-orders.mark-urgent',
 // İş emri planı ve üretime açma (Adım 10; migration 20261112000100).
 workOrdersUpdate:'production.work-orders.update',workOrdersRelease:'production.work-orders.release',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / yetki politikası (Adım 09). İş emri bu adımda yalnız sipariş onayıyla açılır ve sipariş
 * (veya kalem) iptaliyle iptal olur; bu yüzden production.work-orders.create/cancel uçları yoktur.
 */
