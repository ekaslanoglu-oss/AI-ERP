/** Modülün dışarı açılan tek servis kapısı. HTTP mount ayrı routes.js dosyasındadır. */
// Servis komut çalıştırıcısı (taslak; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: mes modülü / public arayüz (modülün tek giriş kapısı) — Operatör vardiya ve canlı üretim.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden; başka modüller mes modülünün iç dosyalarını
 * doğrudan import etmez. Modül PostgreSQL'de "mes" şemasındaki tablolara sahiptir; hedef faz V1.
 * Hedef kaynaklar: shifts, assignments, operation-runs, production-reports, downtime, machine-state, oee, sync-conflicts.
 * Durum: PLANLANDI. executeCommand (service.js) çağrıldığında PlannedFeatureError fırlatır (fail-closed: sahte başarı yok);
 * HTTP tarafında bu modülün adresleri app.js'te 501 döner. Hedef endpoint ve izin listesi contract.json dosyasındadır.
 * Uygulanırken akış routes → controller → service → repository olacak; örnek alınacak gerçek modül src/modules/auth/.
 */
