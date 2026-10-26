/** PLANLANDI: İş emri iptali.
 * Guard: not-shipped, wip-disposition, external-outstanding
 * Aynı transaction: cancellation, reservation-release, approved-reversals, audit, outbox
 * Olay: production.work_order.cancelled
 * Tüketim/mamul/fason varsa yalnız rezerv silmek yetmez.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('cancel-work-order henüz uygulanmadı'); }
