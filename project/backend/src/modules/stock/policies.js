// stock uç izinleri. Uygulanan: stok kartı, mal kabul, GKK, tahsis, çıkış / iade, sayım düzeltmesi (K-079…K-082).
export const STOCK_PERMISSIONS=Object.freeze({
 tools:Object.freeze({
  units:{read:'stock.units.read',create:'stock.units.create',update:'stock.units.update'},
  calibrations:{read:'stock.calibrations.read',record:'stock.calibrations.record'},
  'tool-loans':{read:'stock.tool-loans.read',issue:'stock.tool-loans.issue',return:'stock.tool-loans.return'},
  'tool-life':{read:'stock.tool-life.read',record:'stock.tool-life.record'}
 }),
 documents:Object.freeze({
  warehouses:Object.freeze({read:'stock.warehouses.read',create:'stock.warehouses.create',update:'stock.warehouses.update'}),
  stocktakes:Object.freeze({read:'stock.stocktakes.read',create:'stock.stocktakes.create',count:'stock.stocktakes.count',approve:'stock.stocktakes.approve'}),
  transfers:Object.freeze({read:'stock.transfers.read',create:'stock.transfers.create',dispatch:'stock.transfers.dispatch',receive:'stock.transfers.receive'}),
 }),
 itemsRead:'stock.items.read',itemsManage:'stock.items.manage',lotsReceive:'stock.lots.receive',lotsDecide:'stock.lots.decide-quality',
 reservationsRead:'stock.reservations.read',instrumentsRead:'stock.instruments.read',instrumentsManage:'stock.instruments.manage',calibrationsRecord:'stock.calibrations.record',requestsCreate:'stock.requests.create',reserve:'stock.reservations.reserve',issue:'stock.issues.issue',adjust:'stock.movements.adjust',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / izin kodları. GKK kararı ayrı izindir (kalite). Depo belgeleri ayrı izinlerle yönetilir.
 */
