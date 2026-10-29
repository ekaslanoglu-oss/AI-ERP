/** PLANLANDI: Tekliften sipariş.
 * Guard: approved-quote, idempotency
 * Aynı transaction: order, order-lines, quote-status, audit, outbox
 * Olay: sales.order.confirmed
 * Kabul edilen teklif snapshot’ı korunur.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('convert-quote henüz uygulanmadı'); }
