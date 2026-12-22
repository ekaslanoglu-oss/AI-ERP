// Ekran görünürlüğü için izin kodları (backend sales/policies.js ile aynı).
export const SALES_PERMISSIONS=Object.freeze({
 customersRead:'sales.customers.read',customersCreate:'sales.customers.create',customersUpdate:'sales.customers.update',
 requirementsRead:'sales.customer-requirements.read',requirementsCreate:'sales.customer-requirements.create',requirementsUpdate:'sales.customer-requirements.update',
 // Teklif (Adım 08). costing: maliyet satırları ve kâr oranı.
 quotesRead:'sales.quotes.read',quotesCreate:'sales.quotes.create',quotesUpdate:'sales.quotes.update',quotesRevise:'sales.quotes.revise',quotesSend:'sales.quotes.send',quotesEmail:'sales.quotes.email',quotesEmailResolve:'sales.quotes.email.resolve',
 quotesAccept:'sales.quotes.accept',quotesReject:'sales.quotes.reject',quotesCancel:'sales.quotes.cancel',quotesCosting:'sales.quotes.costing',
 // Sipariş (Adım 09).
 ordersRead:'sales.orders.read',ordersCreate:'sales.orders.create',ordersUpdate:'sales.orders.update',ordersConfirm:'sales.orders.confirm',
 ordersCancel:'sales.orders.cancel',ordersChangeDue:'sales.orders.change-due',
});
// İzin var mı? (yalnız arayüz; asıl denetim backend'de)
export const can=(user,code)=>user.permissions.includes(code);
// "Müşteriler" sekmesi görünür mü?
export const canReadCustomers=user=>can(user,SALES_PERMISSIONS.customersRead);
export const canReadQuotes=user=>can(user,SALES_PERMISSIONS.quotesRead);
export const canReadOrders=user=>can(user,SALES_PERMISSIONS.ordersRead);
// Sevkiyat ekranı (Adım 12).
// Müşteri iadeleri (K-115).
export const canReadReturns=user=>can(user,'sales.returns.read');
export const canReadShipments=user=>can(user,'sales.shipments.read')||can(user,'quality.inspections.decide');

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — ekran eylemi görünürlüğü. Backend kontrolünün yerine geçmez.
 */
