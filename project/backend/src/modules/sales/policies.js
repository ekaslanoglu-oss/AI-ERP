// sales modülünün uygulanmış uç izinleri (contract.json ve migration 20261104000100 ile aynı).
export const SALES_PERMISSIONS=Object.freeze({
 // Müşteriler.
 customersRead:'sales.customers.read',customersCreate:'sales.customers.create',customersUpdate:'sales.customers.update',
 // Müşteri şartları.
 requirementsRead:'sales.customer-requirements.read',requirementsCreate:'sales.customer-requirements.create',requirementsUpdate:'sales.customer-requirements.update',
 // Teklif (Adım 08; migration 20261105000100). costing: maliyet ve kâr oranını görme/düzenleme (route değil, alan izni).
 quotesRead:'sales.quotes.read',quotesCreate:'sales.quotes.create',quotesUpdate:'sales.quotes.update',quotesRevise:'sales.quotes.revise',
 quotesSend:'sales.quotes.send',quotesEmail:'sales.quotes.email',quotesEmailResolve:'sales.quotes.email.resolve',quotesAccept:'sales.quotes.accept',quotesReject:'sales.quotes.reject',quotesCancel:'sales.quotes.cancel',
 quotesCosting:'sales.quotes.costing',
 // Sipariş (Adım 09; migration 20261109000100). Kalem iptali sales.orders.cancel, onaylı kalem bilgisi sales.orders.update ister.
 ordersRead:'sales.orders.read',ordersCreate:'sales.orders.create',ordersUpdate:'sales.orders.update',ordersConfirm:'sales.orders.confirm',
 ordersCancel:'sales.orders.cancel',ordersChangeDue:'sales.orders.change-due',
 // Sevkiyat (Adım 12; migration 20261116000400). Kalite onayı ve denetim sonucu quality.inspections.decide ister.
 shipmentsRead:'sales.shipments.read',shipmentsManage:'sales.shipments.manage',
 // Müşteri iadesi (K-115).
 returnsRead:'sales.returns.read',returnsCreate:'sales.returns.create',returnsReceive:'sales.returns.receive',
// İzin kodları sonu.
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / yetki politikası. Müşteri ve şart uçlarının izinleri. Müşteri oluşturma/güncelleme, tarafı
 * accounting işlemleriyle yazar ama ayrıca accounting.parties.* izni istemez: müşteri izni bu birleşik komutu kapsar.
 * Kod ön izleme ucu sales.customers.create ister (yalnız oluşturma formunda kullanılır).
 */
