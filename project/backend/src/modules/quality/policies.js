// quality modülünün uygulanmış uç izinleri (migration 20261114000100 ile aynı).
export const QUALITY_PERMISSIONS=Object.freeze({
 // Uygunsuzluk raporları: liste, ayrıntı, çıktı. Karar ve kapanış PIN'li atölye uçlarındadır (production.shop-floor.use).
 nonconformancesRead:'quality.nonconformances.read',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / yetki politikası (Adım 11). Kalite kararını kimin verebileceği uç izniyle değil, PIN sahibinin
 * görevinin bölümüyle (quality) belirlenir; bu kural production atölye servisindedir.
 */
