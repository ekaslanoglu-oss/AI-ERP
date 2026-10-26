/** PLANLANDI: İlk parça onayı.
 * Guard: different-approver, valid-instrument, form-complete
 * Aynı transaction: fai-decision, signature, operation-gate, audit, outbox
 * Olay: quality.fai.approved
 * FAI mamul girişi veya sevkiyat yetkisi üretmez.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('approve-fai henüz uygulanmadı'); }
