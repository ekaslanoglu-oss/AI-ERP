/** PLANLANDI: Adet bildirimi.
 * Guard: idempotency, quantity-balance, active-run
 * Aynı transaction: production-report, operation-quantities, audit, outbox
 * Olay: mes.production.reported
 * İyi, hurda, rework ayrı; otomatik sayaç ikinci üretim bildirimi değildir.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('report-production henüz uygulanmadı'); }
