// Ekran görünürlüğü (asıl denetim backend'de).
const can=(user,code)=>user.permissions.includes(code);
export const canReadMaintenance=user=>can(user,'machines.maintenance-orders.read')||can(user,'machines.maintenance-plans.read');
export const maintenanceAbilities=user=>({
 readOrders:can(user,'machines.maintenance-orders.read'),readPlans:can(user,'machines.maintenance-plans.read'),
 createPlan:can(user,'machines.maintenance-plans.create'),updatePlan:can(user,'machines.maintenance-plans.update'),
 createOrder:can(user,'machines.maintenance-orders.create'),start:can(user,'machines.maintenance-orders.start'),
 complete:can(user,'machines.maintenance-orders.complete'),approve:can(user,'machines.maintenance-orders.approve'),
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / machines özelliği — menü ve düğme görünürlüğü. Backend kontrolünün yerine geçmez.
 */
