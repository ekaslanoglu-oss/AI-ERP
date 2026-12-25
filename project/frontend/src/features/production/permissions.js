// Ekran görünürlüğü için izin kodları (backend production/policies.js ile aynı).
export const PRODUCTION_PERMISSIONS=Object.freeze({
 partsRead:'production.parts.read',partsUpdate:'production.parts.update',
 workOrdersRead:'production.work-orders.read',workOrdersMarkUrgent:'production.work-orders.mark-urgent',
 workOrdersUpdate:'production.work-orders.update',workOrdersRelease:'production.work-orders.release',
 // Atölye (Adım 11).
 shopFloorUse:'production.shop-floor.use',operationsCorrect:'production.operations.correct',skipApprove:'production.operations.approve-skip',
 // Revizyon, standart rota, reçete (K-116).
 revisionsManage:'production.part-revisions.manage',routingsManage:'production.routings.manage',bomsManage:'production.boms.manage',
});
// İzin var mı? (yalnız arayüz; asıl denetim backend'de)
export const can=(user,code)=>user.permissions.includes(code);
export const canReadWorkOrders=user=>can(user,PRODUCTION_PERMISSIONS.workOrdersRead);
// Atölye ekranı: atölye terminali izni veya kalite işlemleri izni (K-060; kalite onaylarını bu ekrandan verir).
export const canUseShopFloor=user=>can(user,PRODUCTION_PERMISSIONS.shopFloorUse)||can(user,'quality.inspections.decide');

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — ekran eylemi görünürlüğü. Backend kontrolünün yerine geçmez.
 */
