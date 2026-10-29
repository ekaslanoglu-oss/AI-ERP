/** PLANLANDI: İş emri taslağı.
 * Guard: revision-released, order-line-valid
 * Aynı transaction: work-order, routing-snapshot, bom-snapshot, control-snapshot, audit, outbox
 * Olay: production.work_order.created
 * Eksik stok taslak açmayı engellemez; Q03 müşteri onayı gerekir.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('create-work-order henüz uygulanmadı'); }
