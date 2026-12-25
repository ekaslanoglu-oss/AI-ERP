// machines uç izinleri (contract.json ile aynı kodlar). Uygulanan: tezgâh bakımı (K-106), çalışma takvimi (K-108). Makine / grup tanımları settings modülünde (settings.machines.*).
export const MACHINES_PERMISSIONS=Object.freeze({
 plansRead:'machines.maintenance-plans.read',plansCreate:'machines.maintenance-plans.create',plansUpdate:'machines.maintenance-plans.update',
 ordersRead:'machines.maintenance-orders.read',ordersCreate:'machines.maintenance-orders.create',ordersStart:'machines.maintenance-orders.start',
 ordersComplete:'machines.maintenance-orders.complete',ordersApprove:'machines.maintenance-orders.approve',
 // Çalışma takvimi (K-108).
 calendarsRead:'machines.calendars.read',calendarsUpdate:'machines.calendars.update',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: machines modülü / izin kodları. Route'lar auth modülünün requirePermission'ını bu kodlarla çağırır.
 * Bakım planı ve bakım / arıza emri UYGULANDI (Adım 23). Firma takvimi UYGULANDI (Adım 25, K-108).
 */
