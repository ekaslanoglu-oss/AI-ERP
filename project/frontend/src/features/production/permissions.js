// Ekran görünürlüğü için izin kodları (backend production/policies.js ile aynı).
export const PRODUCTION_PERMISSIONS=Object.freeze({
 partsRead:'production.parts.read',partsUpdate:'production.parts.update',
 workOrdersRead:'production.work-orders.read',workOrdersMarkUrgent:'production.work-orders.mark-urgent',
 workOrdersUpdate:'production.work-orders.update',workOrdersRelease:'production.work-orders.release',
});
// İzin var mı? (yalnız arayüz; asıl denetim backend'de)
export const can=(user,code)=>user.permissions.includes(code);
export const canReadWorkOrders=user=>can(user,PRODUCTION_PERMISSIONS.workOrdersRead);
export const canReadParts=user=>can(user,PRODUCTION_PERMISSIONS.partsRead);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / production özelliği — ekran eylemi görünürlüğü. Backend kontrolünün yerine geçmez.
 */
