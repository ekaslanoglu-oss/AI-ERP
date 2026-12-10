// DB erişim katmanı.
import { createAccountingRepository } from './repository.js';
// İş kuralları.
import { createAccountingService,createPartyOperations } from './service.js';
// HTTP işleyicileri.
import { createAccountingController } from './controller.js';
// Route tanımları.
import { createAccountingRouter } from './routes.js';
// Uç izinleri.
export { ACCOUNTING_PERMISSIONS } from './policies.js';
// Diğer modüllerin kullanacağı cari girdi doğrulayıcıları, yanıt filtresi ve tekillik eşlemesi.
export { partyCreateInput,partyUpdateInput } from './schemas.js';
export { presentParty } from './presenter.js';
export { PARTY_CONFLICTS,logSensitiveRead } from './service.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Çağıranın transaction'ında çalışan taraf işlemleri (ör. sales müşteri oluşturma): {get, create, update}.
export const buildPartyOperations=db=>createPartyOperations(createAccountingRepository(db));
// Katmanları bağlayıp hazır Express router döndürür.
export function buildAccountingRouter({db,guard,authenticate,requirePermission}) {
 // Ara katmanlar auth modülünden enjekte edilir.
 return createAccountingRouter(createAccountingController(createAccountingService(createAccountingRepository(db))),{guard,authenticate,requirePermission});
// buildAccountingRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / public arayüz. Durum: parties (cari) UYGULANDI (Adım 07); diğer muhasebe kaynakları PLANLANDI (501).
 * Diğer modüller cariye yalnız buradan erişir: buildPartyOperations(db) çağıranın transaction'ında taraf okur, oluşturur,
 * günceller; doğrulayıcılar ve presenter aynı kuralları paylaşır. Tablolar accounting şemasındadır.
 */
