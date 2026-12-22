/** Modülün dışarı açılan tek servis kapısı. HTTP mount ayrı routes.js dosyasındadır. */
// Tezgâh duruşu (Adım 40, K-126).
import { createDowntimeOperations,createDowntimeOffice } from './downtime.js';
// OEE raporu (Adım 41, K-127).
import { createOeeReport } from './oee.js';
import { createMesController } from './controller.js';
import { createMesRouter } from './routes.js';
// Girdi kuralları ve sunum (ekran ve testler).
export { recordInput,correctInput,listQuery,instantValue,noteValue,presentDowntime } from './downtime.js';
// Uç izinleri.
export { MES_PERMISSIONS } from './policies.js';
// OEE hesabı (saf; birim testi ve ekran).
export { computeOee,oeeQuery,metrics as oeeMetrics } from './oee.js';
// Servis komut çalıştırıcısı (planlanan kaynaklar; çağrılınca PlannedFeatureError fırlatır).
export { executeCommand } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// production ve machines modülleri için: tezgâh duruşu işlemleri (çağıranın transaction'ında; kilit kuralı downtime.js başında).
// production: tablet duruş başlat / bitir, iş başlatma ve yeni ayarda açık duruş, pano ve tablet için açık duruşlar.
// machines: arıza bildirimi / planlı bakım başlangıcı duruş açar, emrin tamamlanması / iptali kapatır.
// settings: açık duruşu olan tezgâh pasife alınmaz.
export const buildDowntimeOperations=db=>createDowntimeOperations(db);
// Katmanları bağlayıp hazır Express router döndürür.
export function buildMesRouter({db,guard,authenticate,requirePermission}) {
 return createMesRouter(createMesController(createDowntimeOffice(db,createDowntimeOperations(db)),createOeeReport(db)),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: mes modülü / public arayüz (modülün tek giriş kapısı) — Operatör vardiya ve canlı üretim.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden; başka modüller mes modülünün iç dosyalarını doğrudan import etmez.
 * Durum: tezgâh duruşu UYGULANDI (Adım 40, K-126; mes.downtime_logs, nedenler system.downtime_reasons); OEE raporu UYGULANDI (Adım 41, K-127; anlık hesap). Vardiya, atama, operasyon oturumu,
 * üretim bildirimi, makine durumu, OEE ve çevrimdışı çakışma PLANLANDI: executeCommand (service.js) PlannedFeatureError fırlatır (fail-closed),
 * uçları 404 döner. Hedef endpoint ve izin listesi contract.json dosyasındadır.
 * Bağımlılık yönü: production → machines → mes; mes başka modülü içe aktarmaz (döngü yok).
 */
