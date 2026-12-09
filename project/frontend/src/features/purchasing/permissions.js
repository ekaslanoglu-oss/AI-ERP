// Ekran görünürlüğü (asıl denetim backend'de).
const can=(user,code)=>user.permissions.includes(code);
export const canReadSuppliers=user=>can(user,'purchasing.suppliers.read');
export const canReadPurchaseRequests=user=>can(user,'purchasing.requests.read');
export const canReadPurchaseOrders=user=>can(user,'purchasing.orders.read');
export const canReadEvaluations=user=>can(user,'purchasing.evaluations.read');

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — menü ve düğme görünürlüğü. Backend kontrolünün yerine geçmez.
 */
