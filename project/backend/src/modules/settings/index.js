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
// Firma profili katmanları.
import { createCompanyProfileRepository } from './company-profile.repository.js';
import { createCompanyProfileService,createCompanyProfileReader } from './company-profile.service.js';
// Diğer modüller (sales) için çağıranın transaction'ında firma profili okuyucusu.
export const buildCompanyProfileReader=db=>createCompanyProfileReader(createCompanyProfileRepository(db));
// Dış proses türleri (Adım 09); sales sipariş kalemleri için okuyucu.
import { createProcessTypesRepository } from './process-types.repository.js';
import { createProcessTypesService,createProcessTypeReader } from './process-types.service.js';
export const buildProcessTypeReader=db=>createProcessTypeReader(createProcessTypesRepository(db));
export function buildSettingsRouter({db,guard,authenticate,requirePermission,registry}) {
 // CSRF, oturum ve izin ara katmanları auth modülünden enjekte edilir; abone kaydı testlerde değiştirilebilir.
 const companyProfile=createCompanyProfileService(createCompanyProfileRepository(db),db);
 const processTypes=createProcessTypesService(createProcessTypesRepository(db));
 return createSettingsRouter(createSettingsController(createSettingsService(createSettingsRepository(db),registry?{registry}:{}),companyProfile,processTypes),{guard,authenticate,requirePermission});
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
