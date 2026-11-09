// DB erişim katmanı.
import { createProductionRepository } from './repository.js';
// İş kuralları ve diğer modüllere açılan işlemler.
import { createProductionService,createProductionOperations } from './service.js';
// HTTP işleyicileri.
import { createProductionController } from './controller.js';
// Route tanımları.
import { createProductionRouter } from './routes.js';
// Uç izinleri.
export { PRODUCTION_PERMISSIONS } from './policies.js';
// İş emri numara biçimleri (ekran ve testler).
export { formatOrderWorkOrderNumber,formatWorkOrderNumber } from './schemas.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// sales modülü için: parça kartı ve iş emri işlemleri (çağıranın transaction'ında).
export const buildProductionOperations=db=>createProductionOperations(createProductionRepository(db));
// Katmanları bağlayıp hazır Express router döndürür.
export function buildProductionRouter({db,guard,authenticate,requirePermission}) {
 return createProductionRouter(createProductionController(createProductionService(createProductionRepository(db))),{guard,authenticate,requirePermission});
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / public arayüz. Durum: parts (okuma/güncelleme) ve work-orders (açılış, okuma, acil işareti)
 * UYGULANDI (Adım 09); part-revisions uçları, routings, boms, operations PLANLANDI (501).
 * Modüller arası erişim yalnız bu dosya üzerinden: sales sipariş onayı buildProductionOperations ile parça kartı ve iş emri açar.
 */
