// purchasing uç izinleri (contract.json ile aynı kodlar). Uygulanan: tedarikçi kartı ve onay durumu (K-038, K-075).
export const PURCHASING_PERMISSIONS=Object.freeze({
 suppliersRead:'purchasing.suppliers.read',suppliersCreate:'purchasing.suppliers.create',suppliersUpdate:'purchasing.suppliers.update',
 approvalsApprove:'purchasing.supplier-approvals.approve',requestsRead:'purchasing.requests.read',requestsApprove:'purchasing.requests.approve',
 ordersRead:'purchasing.orders.read',ordersCreate:'purchasing.orders.create',ordersApprove:'purchasing.orders.approve',
 // Tedarikçi değerlendirme (K-100). Sertifikalar tedarikçi kartı izinleriyle (suppliersRead / suppliersUpdate).
 evaluationsRead:'purchasing.evaluations.read',evaluationsRecord:'purchasing.evaluations.record',
 // Tedarikçi teklifi (K-112). Seçim ayrıca ordersCreate ister (taslak sipariş açar).
 // Tedarikçi proses onay kayıtları (K-113). Onay / ret approvalsApprove ile.
 processApprovalsRead:'purchasing.supplier-approvals.read',processApprovalsCreate:'purchasing.supplier-approvals.create',processApprovalsRevoke:'purchasing.supplier-approvals.revoke',
 quotesRead:'purchasing.supplier-quotes.read',quotesCreate:'purchasing.supplier-quotes.create',quotesSelect:'purchasing.supplier-quotes.select',
 // Kalite şartları listesi (K-144); okuma ordersRead ile.
 qualityRequirementsManage:'purchasing.quality-requirements.manage',
 // Mal kabul ekranı bekleyen sipariş kalemlerini (fiyatsız) depo izniyle de okur.
 lotsReceive:'stock.lots.receive',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / izin kodları. Route'lar auth modülünün requirePermission'ını bu kodlarla çağırır.
 * Satın alma siparişi (K-099) ve tedarikçi değerlendirme / sertifikaları (K-100) UYGULANDI. Tedarikçi teklifi (K-112) ve proses onay kayıtları (K-113) UYGULANDI.
 */
