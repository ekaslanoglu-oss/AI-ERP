/** PLANLANDI: Final miktar kabulü.
 * Guard: no-blocking-hold, required-characteristics, certificate-complete
 * Aynı transaction: inspection-decision, output-lot, stock-movement, genealogy, audit, outbox
 * Olay: quality.final.accepted
 * Tek final kabulü için tek mamul etkisi; Q05 sapma politikası ayrı.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('accept-final-inspection henüz uygulanmadı'); }
