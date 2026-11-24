// Ekran görünürlüğü (asıl denetim backend'de). GKK yetkilisi (kalite) de depo ekranını açar.
const can=(user,code)=>user.permissions.includes(code);
export const canReadStock=user=>can(user,'stock.items.read')||can(user,'stock.lots.decide-quality')||can(user,'stock.reservations.read')||can(user,'stock.instruments.read')||can(user,'stock.requests.create');

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / stock özelliği — menü ve düğme görünürlüğü. Backend kontrolünün yerine geçmez.
 */
