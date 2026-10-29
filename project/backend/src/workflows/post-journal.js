/** PLANLANDI: Muhasebe fişi.
 * Guard: open-period, balanced-lines, unique-source
 * Aynı transaction: journal, lines, audit, outbox
 * Olay: accounting.journal.posted
 * Onaylı mapping sürümü, decimal ve DB bütünlük kontrolü.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('post-journal henüz uygulanmadı'); }
