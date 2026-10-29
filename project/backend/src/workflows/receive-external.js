/** PLANLANDI: Fason dönüş.
 * Guard: outstanding-sent-quantity
 * Aynı transaction: external-receipt, quarantine, inspection-task, audit, outbox
 * Olay: external.receipt.recorded
 * Sonraki operasyon otomatik açılmaz.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('receive-external henüz uygulanmadı'); }
