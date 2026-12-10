// Ekran görünürlüğü (asıl denetim backend'de). GKK yetkilisi (kalite) de ekranı açar.
const can=(user,code)=>user.permissions.includes(code);
export const canReadDispatches=user=>can(user,'external.dispatches.read')||can(user,'external.receipts.decide-quality');

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / external özelliği — menü ve düğme görünürlüğü. Backend kontrolünün yerine geçmez.
 */
