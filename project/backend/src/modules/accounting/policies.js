// accounting modülünün uygulanmış uç izinleri (contract.json ve migration 20261104000100 ile aynı).
export const ACCOUNTING_PERMISSIONS=Object.freeze({partiesRead:'accounting.parties.read',partiesCreate:'accounting.parties.create',partiesUpdate:'accounting.parties.update'});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / yetki politikası. Yalnız cari (parties) uçları uygulandı; diğer kaynaklar PLANLANDI.
 * Kayıt bazlı izin yoktur: okuma izni olan bütün carileri görür. Fiyat/finans alanı ayrımı (K-026, Q13) ilgili kaynaklarla gelir.
 */
