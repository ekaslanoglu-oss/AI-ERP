/** Katalog; olay yayını yapan uygulama değil. */
// Modülün olay sözleşmesi bilgisi: kaynak belge ve iş değişikliklerinde outbox zorunluluğu.
export const modulePlan = Object.freeze({"module": "auth", "source": "docs/v3/event-contract.md", "outboxRequiredForBusinessMutation": true});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / olay sözleşmesi bilgisi (katalog).
 * Modülün olay sözleşmesine (docs/v3/event-contract.md) referans veren bilgi nesnesidir; olay yayınlamaz.
 * outboxRequiredForBusinessMutation: iş verisini değiştiren işlemlerde gecikebilen yan etkiler (e-posta, bildirim,
 * dış entegrasyon) aynı transaction'da outbox tablosuna yazılmalıdır kuralını belgeler. Auth henüz olay üretmez.
 */
