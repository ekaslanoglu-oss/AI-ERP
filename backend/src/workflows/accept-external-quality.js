/** PLANLANDI: Fason kalite kabulü.
 * Guard: inspection-valid, accepted-quantity
 * Aynı transaction: inspection-decision, transferable-quantity, audit, outbox
 * Olay: external.receipt.accepted
 * Yalnız kabul edilen miktar aktarılabilir.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('accept-external-quality henüz uygulanmadı'); }
