// DB erişim katmanı.
import { createSettingsRepository } from './repository.js';
// İş kuralları.
import { createSettingsService } from './service.js';
// HTTP işleyicileri.
import { createSettingsController } from './controller.js';
// Route tanımları.
import { createSettingsRouter } from './routes.js';
// Endpoint izin kodları.
export { SETTINGS_PERMISSIONS } from './policies.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Katmanları birbirine bağlayıp hazır bir Express router döndürür: repository → service → controller → router.
export function buildSettingsRouter({db,guard,authenticate,requirePermission,registry}) {
 // CSRF, oturum ve izin ara katmanları auth modülünden enjekte edilir; abone kaydı testlerde değiştirilebilir.
 return createSettingsRouter(createSettingsController(createSettingsService(createSettingsRepository(db),registry?{registry}:{})),{guard,authenticate,requirePermission});
// buildSettingsRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / public arayüz (modülün tek giriş kapısı) — Platform ayar ve işletim görünümü.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden. app.js buildSettingsRouter ile /api/v1/settings'i kurar.
 * Durum: failed-deliveries UYGULANDI (3 Kasım 2026, Adım 06); settings, definitions, retention-policies PLANLANDI (501).
 * Teslim tabloları core şemasındadır (core.event_deliveries, core.outbox_events); yazıcı ve işleyici src/core/outbox'tadır.
 */
