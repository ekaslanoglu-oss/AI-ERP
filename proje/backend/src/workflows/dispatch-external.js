/** PLANLANDI: Fasona sevk.
 * Guard: supplier-approval, available-quantity, required-files
 * Aynı transaction: external-dispatch, lines, wip-transfer, audit, outbox
 * Olay: external.dispatch.created
 * E-posta teslimi fiziksel sevk değildir; müşteri doküman paylaşımı kontrol edilir.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('dispatch-external henüz uygulanmadı'); }
