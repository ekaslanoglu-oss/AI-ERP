// DB erişim katmanı.
import { createSalesRepository } from './repository.js';
// İş kuralları.
import { createSalesService } from './service.js';
// HTTP işleyicileri.
import { createSalesController } from './controller.js';
// Route tanımları.
import { createSalesRouter } from './routes.js';
// Cari taraf işlemleri (accounting public index).
import { buildPartyOperations } from '../accounting/index.js';
// Sayaç ön izlemesi.
import { peekNumber } from '../../core/numbering/index.js';
// Uç izinleri.
export { SALES_PERMISSIONS } from './policies.js';
// Kod yardımcıları (ekran ve testler).
export { customerCodePrefix,formatCustomerCode } from './schemas.js';
// Modülün olay sözleşmesi bilgisi.
export { modulePlan } from './events.js';
// Katmanları bağlayıp hazır Express router döndürür.
export function buildSalesRouter({db,guard,authenticate,requirePermission}) {
 // Taraf işlemleri ve ön izleme aynı DB bağlantısıyla.
 const service=createSalesService(createSalesRepository(db),{parties:buildPartyOperations(db),peek:options=>peekNumber(db,options)});
 // Ara katmanlar auth modülünden.
 return createSalesRouter(createSalesController(service),{guard,authenticate,requirePermission});
// buildSalesRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / public arayüz. Durum: customers ve customer-requirements UYGULANDI (Adım 07); quotes (V1, K-031),
 * orders, shipments, returns PLANLANDI (501). Cari tarafı accounting modülünün public index'i üzerinden yazılır.
 */
