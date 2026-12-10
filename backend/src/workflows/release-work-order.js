/** PLANLANDI: Üretime serbest bırakma.
 * Guard: required-files, routing-complete, material-available
 * Aynı transaction: work-order-status, stock-reservations, audit, outbox
 * Olay: production.work_order.released
 * Aynı transaction, aynı stok kilidi; rezervasyon e-posta başarısına bağlı değil.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('release-work-order henüz uygulanmadı'); }
