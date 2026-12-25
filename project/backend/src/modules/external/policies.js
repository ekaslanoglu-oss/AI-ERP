// external uç izinleri (contract.json ile aynı kodlar). Uygulanan: dış proses gönderimi, dönüş ve GKK kararı (K-076, K-077).
export const EXTERNAL_PERMISSIONS=Object.freeze({
 closeLoss:'external.dispatches.close-loss',
 dispatchesRead:'external.dispatches.read',dispatchesCreate:'external.dispatches.create',
 receiptsReceive:'external.receipts.receive',receiptsDecide:'external.receipts.decide-quality',
 // Tedarikçiye giden e-posta (K-114). Belgenin kendi okuma izni de gerekir (servis denetler).
 emailsRead:'external.emails.read',emailsSend:'external.emails.send',
 // Dış proses türleri settings izinleriyle (aynı kaynak).
 processTypesRead:'settings.process-types.read',processTypesUpdate:'settings.process-types.update',
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: external modülü / izin kodları. GKK kararı ayrı izindir (kalite); gönderim ve dönüş kaydı ofis (planlama / satın alma) içindir.
 * Dış proses siparişi ve giden e-posta uygulandı (K-114); eşleşmeyen (gelen) e-postalar PLANLANDI (501). Dış proses türleri settings modülündedir.
 */
