// external uç izinleri (contract.json ile aynı kodlar). Uygulanan: dış proses gönderimi, dönüş ve GKK kararı (K-076, K-077).
export const EXTERNAL_PERMISSIONS=Object.freeze({
 closeLoss:'external.dispatches.close-loss',
 dispatchesRead:'external.dispatches.read',dispatchesCreate:'external.dispatches.create',
 receiptsReceive:'external.receipts.receive',receiptsDecide:'external.receipts.decide-quality',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: external modülü / izin kodları. GKK kararı ayrı izindir (kalite); gönderim ve dönüş kaydı ofis (planlama / satın alma) içindir.
 * Dış proses siparişi (external.orders), e-posta takibi ve eşleşmeyen e-postalar PLANLANDI (501). Dış proses türleri settings modülündedir.
 */
