/** Modülün dışarı açılan tek servis kapısı. HTTP mount ayrı routes.js dosyasındadır. */
// Dosya deposu (K-130): yükleme, kayda bağlama, okuma. quality/documents kullanır.
import { createFileStore } from './store.js';
export const buildFileStore=(db,options)=>createFileStore(db,options);
export { FILE_KINDS } from './store.js';
// Servis komut çalıştırıcısı (taslak; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: files modülü / public arayüz (modülün tek giriş kapısı) — Özel belge ve sürüm erişimi.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden; başka modüller files modülünün iç dosyalarını
 * doğrudan import etmez. Modül PostgreSQL'de "core" şemasındaki tablolara sahiptir; hedef faz V1.
 * Hedef kaynaklar: files.
 * Durum: dosya deposu (store.js) UYGULANDI (K-130); modülün kendi HTTP uçları PLANLANDI. executeCommand (service.js) çağrıldığında PlannedFeatureError fırlatır (fail-closed: sahte başarı yok);
 * HTTP tarafında bu modülün adresleri app.js'te 501 döner. Hedef endpoint ve izin listesi contract.json dosyasındadır.
 * Uygulanırken akış routes → controller → service → repository olacak; örnek alınacak gerçek modül src/modules/auth/.
 */
