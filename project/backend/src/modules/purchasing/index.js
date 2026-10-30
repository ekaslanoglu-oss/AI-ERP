/** Modülün dışarı açılan tek servis kapısı. HTTP mount ayrı routes.js dosyasındadır. */
// Servis komut çalıştırıcısı (taslak; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / public arayüz (modülün tek giriş kapısı) — Tedarik satın alma ve mal kabul.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden; başka modüller purchasing modülünün iç dosyalarını
 * doğrudan import etmez. Modül PostgreSQL'de "purchasing" şemasındaki tablolara sahiptir; hedef faz V2.
 * Hedef kaynaklar: suppliers, supplier-approvals, evaluations, requests, supplier-quotes, orders, goods-receipts.
 * Durum: PLANLANDI. executeCommand (service.js) çağrıldığında PlannedFeatureError fırlatır (fail-closed: sahte başarı yok);
 * HTTP tarafında bu modülün adresleri app.js'te 501 döner. Hedef endpoint ve izin listesi contract.json dosyasındadır.
 * Uygulanırken akış routes → controller → service → repository olacak; örnek alınacak gerçek modül src/modules/auth/.
 */
