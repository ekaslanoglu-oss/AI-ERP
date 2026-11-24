// stock uç izinleri. Uygulanan: stok kartı, mal kabul, GKK, tahsis, çıkış / iade, sayım düzeltmesi (K-079…K-082).
export const STOCK_PERMISSIONS=Object.freeze({
 itemsRead:'stock.items.read',itemsManage:'stock.items.manage',lotsReceive:'stock.lots.receive',lotsDecide:'stock.lots.decide-quality',
 reservationsRead:'stock.reservations.read',instrumentsRead:'stock.instruments.read',instrumentsManage:'stock.instruments.manage',calibrationsRecord:'stock.calibrations.record',requestsCreate:'stock.requests.create',reserve:'stock.reservations.reserve',issue:'stock.issues.issue',adjust:'stock.movements.adjust',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / izin kodları. GKK kararı ayrı izindir (kalite). Ölçüm aleti, kalibrasyon, takım, transfer ve sayım fişi PLANLANDI (501).
 */
