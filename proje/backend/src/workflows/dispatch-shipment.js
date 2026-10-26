/** PLANLANDI: Müşteriye sevkiyat.
 * Guard: final-release, no-hold, lot-allocation, order-remaining, documents
 * Aynı transaction: shipment, stock-out, delivered-quantity, audit, outbox
 * Olay: sales.shipment.dispatched
 * Kısmi sevk; PDF oluşturmak sevk onayı değildir.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('dispatch-shipment henüz uygulanmadı'); }
