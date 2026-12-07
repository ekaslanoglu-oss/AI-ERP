// purchasing uç izinleri (contract.json ile aynı kodlar). Uygulanan: tedarikçi kartı ve onay durumu (K-038, K-075).
export const PURCHASING_PERMISSIONS=Object.freeze({
 suppliersRead:'purchasing.suppliers.read',suppliersCreate:'purchasing.suppliers.create',suppliersUpdate:'purchasing.suppliers.update',
 approvalsApprove:'purchasing.supplier-approvals.approve',requestsRead:'purchasing.requests.read',requestsApprove:'purchasing.requests.approve',
 ordersRead:'purchasing.orders.read',ordersCreate:'purchasing.orders.create',ordersApprove:'purchasing.orders.approve',
 // Mal kabul ekranı bekleyen sipariş kalemlerini (fiyatsız) depo izniyle de okur.
 lotsReceive:'stock.lots.receive',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / izin kodları. Route'lar auth modülünün requirePermission'ını bu kodlarla çağırır.
 * Satın alma siparişi (K-099) UYGULANDI. Tedarikçi değerlendirme ve tedarikçi teklifi PLANLANDI (uçları 501).
 */
