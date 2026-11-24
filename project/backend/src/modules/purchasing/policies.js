// purchasing uç izinleri (contract.json ile aynı kodlar). Uygulanan: tedarikçi kartı ve onay durumu (K-038, K-075).
export const PURCHASING_PERMISSIONS=Object.freeze({
 suppliersRead:'purchasing.suppliers.read',suppliersCreate:'purchasing.suppliers.create',suppliersUpdate:'purchasing.suppliers.update',
 approvalsApprove:'purchasing.supplier-approvals.approve',requestsRead:'purchasing.requests.read',requestsApprove:'purchasing.requests.approve',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / izin kodları. Route'lar auth modülünün requirePermission'ını bu kodlarla çağırır.
 * Tedarikçi değerlendirme, satın alma talebi/siparişi ve mal kabul izinleri PLANLANDI (uçları 501).
 */
