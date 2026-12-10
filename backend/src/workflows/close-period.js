/** PLANLANDI: Dönem kapanışı.
 * Guard: no-pending-postings, reconciled, balanced
 * Aynı transaction: period-lock, audit, outbox
 * Olay: accounting.period.closed
 * Asenkron muhasebe işleri tamamlanmadan kapanmaz.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('close-period henüz uygulanmadı'); }
