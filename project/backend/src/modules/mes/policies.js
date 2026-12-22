// mes uç izinleri. Uygulanan: tezgâh duruşu (Adım 40, K-126). Tablet duruş komutları production modülünde atölye izniyle (production.shop-floor.use).
// Vardiya, atama, operasyon oturumu, üretim bildirimi, OEE ve çevrimdışı çakışma PLANLANDI (contract.json).
export const MES_PERMISSIONS=Object.freeze({
 downtimeRead:'mes.downtime.read',
 downtimeCorrect:'mes.downtime.correct',
 // OEE raporu (Adım 41, K-127): yalnız okuma.
 oeeRead:'mes.oee.read',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: mes modülü / izin kodları. Route'lar auth modülünün requirePermission'ını bu kodlarla çağırır.
 * İzinler migration 20261222000400 ile (yalnız system_admin rolü varsa) eklenir ve auth/bootstrap.js ADMIN_PERMISSIONS listesindedir.
 */
