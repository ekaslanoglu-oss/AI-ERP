/** Katalog; olay yayını yapan uygulama değil. */
// Modülün olay sözleşmesi bilgisi: modül adı, kaynak belge ve iş değişikliklerinde outbox zorunluluğu.
export const modulePlan = Object.freeze({"module": "quality", "source": "docs/v3/event-contract.md", "outboxRequiredForBusinessMutation": true});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / olay sözleşmesi bilgisi (katalog) — Kontrol uygunsuzluk ve kalite yönetimi.
 * Modülün olay sözleşmesine (docs/v3/event-contract.md) referans veren bilgi nesnesidir; olay yayınlamaz, dinlemez.
 * outboxRequiredForBusinessMutation: bu modülde iş verisini değiştiren her işlem, gecikebilen yan etkilerini (bildirim,
 * e-posta, başka modüle haber verme) aynı DB transaction'ında outbox tablosuna yazmak zorundadır; olay adları
 * packages/shared/src/event-names.js listesinden seçilir. Stok, kalite hold ve sevk tutarlılığı ise outbox'a bırakılmaz,
 * aynı transaction'da doğrudan sağlanır.
 */
