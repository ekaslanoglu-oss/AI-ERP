// Ekran görünürlüğü için izin kodları (backend sales/policies.js ile aynı).
export const SALES_PERMISSIONS=Object.freeze({
 customersRead:'sales.customers.read',customersCreate:'sales.customers.create',customersUpdate:'sales.customers.update',
 requirementsRead:'sales.customer-requirements.read',requirementsCreate:'sales.customer-requirements.create',requirementsUpdate:'sales.customer-requirements.update',
});
// İzin var mı? (yalnız arayüz; asıl denetim backend'de)
export const can=(user,code)=>user.permissions.includes(code);
// "Müşteriler" sekmesi görünür mü?
export const canReadCustomers=user=>can(user,SALES_PERMISSIONS.customersRead);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / sales özelliği — ekran eylemi görünürlüğü. Backend kontrolünün yerine geçmez.
 */
