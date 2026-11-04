// sales modülünün uygulanmış uç izinleri (contract.json ve migration 20261104000100 ile aynı).
export const SALES_PERMISSIONS=Object.freeze({
 // Müşteriler.
 customersRead:'sales.customers.read',customersCreate:'sales.customers.create',customersUpdate:'sales.customers.update',
 // Müşteri şartları.
 requirementsRead:'sales.customer-requirements.read',requirementsCreate:'sales.customer-requirements.create',requirementsUpdate:'sales.customer-requirements.update',
// İzin kodları sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / yetki politikası. Müşteri ve şart uçlarının izinleri. Müşteri oluşturma/güncelleme, tarafı
 * accounting işlemleriyle yazar ama ayrıca accounting.parties.* izni istemez: müşteri izni bu birleşik komutu kapsar.
 * Kod ön izleme ucu sales.customers.create ister (yalnız oluşturma formunda kullanılır).
 */
