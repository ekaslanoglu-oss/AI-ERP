/** Modülün dışarı açılan tek servis kapısı. HTTP mount ayrı routes.js dosyasındadır. */
// Servis komut çalıştırıcısı (taslak; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / public arayüz (modülün tek giriş kapısı) — Cari kimliği ve genel muhasebe.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden; başka modüller accounting modülünün iç dosyalarını
 * doğrudan import etmez. Modül PostgreSQL'de "accounting" şemasındaki tablolara sahiptir; hedef faz V3.
 * Hedef kaynaklar: parties, accounts, periods, journals, account-mappings, opening-balances, invoices, payments, bank-accounts, bank-transactions, cheques-notes, reconciliations, costs, cost-rates, fixed-assets, depreciation, vat-reports, e-documents.
 * Durum: PLANLANDI. executeCommand (service.js) çağrıldığında PlannedFeatureError fırlatır (fail-closed: sahte başarı yok);
 * HTTP tarafında bu modülün adresleri app.js'te 501 döner. Hedef endpoint ve izin listesi contract.json dosyasındadır.
 * Uygulanırken akış routes → controller → service → repository olacak; örnek alınacak gerçek modül src/modules/auth/.
 */
