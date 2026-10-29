/** PLANLANDI: Uygunsuzluk kararı.
 * Guard: disposition-permission, different-approver, affected-quantity
 * Aynı transaction: ncr-decision, hold, disposition-effects, audit, outbox
 * Olay: quality.nonconformance.decided
 * NCR açılması yalnız blokaj; rework/hurda/iade/use-as-is ayrı karar.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('decide-nonconformance henüz uygulanmadı'); }
