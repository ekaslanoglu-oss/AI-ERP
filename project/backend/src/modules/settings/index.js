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
// Sistem ayarları (K-139).
import { createAppSettingsService } from './app-settings.service.js';
export { appSettingsInput } from './app-settings.service.js';
// Dış proses türleri (Adım 09); sales sipariş kalemleri için okuyucu.
import { createProcessTypesRepository } from './process-types.repository.js';
import { createProcessTypesService,createProcessTypeReader } from './process-types.service.js';
export const buildProcessTypeReader=db=>createProcessTypeReader(createProcessTypesRepository(db));
// external modülü için: /external/process-types aynı servise yönlenir (aynı izinler ve idempotency kapsamı).
export const buildProcessTypesService=db=>createProcessTypesService(createProcessTypesRepository(db));
// Tanım listeleri (Adım 10): tezgâh grupları, makineler, işlem türleri; production iş emri planı bunları okur.
import { buildMachineGroups,buildMachines,buildOperationTypes,buildMaterialPrices,buildDowntimeReasons,buildScrapReasons } from './definitions.js';
// Firma profilindeki varsayılan sorumlular için personel okuyucusu (users public index).
import { buildStaffReader } from '../users/index.js';
export const buildDefinitionReaders=db=>Object.freeze({machineGroups:buildMachineGroups(db),machines:buildMachines(db),operationTypes:buildOperationTypes(db),materialPrices:buildMaterialPrices(db),
 downtimeReasons:buildDowntimeReasons(db),scrapReasons:buildScrapReasons(db)});
export function buildSettingsRouter({db,guard,authenticate,requirePermission,registry}) {
 // CSRF, oturum ve izin ara katmanları auth modülünden enjekte edilir; abone kaydı testlerde değiştirilebilir.
 const companyProfile=createCompanyProfileService(createCompanyProfileRepository(db),db,buildStaffReader(db));
 const processTypes=createProcessTypesService(createProcessTypesRepository(db));
 return createSettingsRouter(createSettingsController(createSettingsService(createSettingsRepository(db),registry?{registry}:{}),companyProfile,processTypes,createAppSettingsService(db)),{guard,authenticate,requirePermission},buildDefinitionReaders(db));
// buildSettingsRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / public arayüz (modülün tek giriş kapısı) — Platform ayar ve işletim görünümü.
 * Mimari kural: modüller arası erişim yalnız public index.js üzerinden. app.js buildSettingsRouter ile /api/v1/settings'i kurar.
 * Durum: failed-deliveries UYGULANDI (3 Kasım 2026, Adım 06); definitions (duruş / hurda nedenleri, K-117); settings: sistem ayarları (K-139); retention-policies 501 (K-117).
 * Teslim tabloları core şemasındadır (core.event_deliveries, core.outbox_events); yazıcı ve işleyici src/core/outbox'tadır.
 */
