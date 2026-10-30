/** Modülün dışarı açılan tek servis kapısı. HTTP mount ayrı routes.js dosyasındadır. */
// Servis komut çalıştırıcısı (taslak; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / public arayüz (modülün tek giriş kapısı) — Kontrol uygunsuzluk ve kalite yönetimi.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden; başka modüller quality modülünün iç dosyalarını
 * doğrudan import etmez. Modül PostgreSQL'de "quality" şemasındaki tablolara sahiptir; hedef faz V1.
 * Hedef kaynaklar: control-plans, inspections, fai-reports, nonconformances, holds, scrap, corrective-actions, cmm-programs, column-mappings, documents, audits, risks, management-reviews, suspect-material.
 * Durum: PLANLANDI. executeCommand (service.js) çağrıldığında PlannedFeatureError fırlatır (fail-closed: sahte başarı yok);
 * HTTP tarafında bu modülün adresleri app.js'te 501 döner. Hedef endpoint ve izin listesi contract.json dosyasındadır.
 * Uygulanırken akış routes → controller → service → repository olacak; örnek alınacak gerçek modül src/modules/auth/.
 */
