/** PLANLANDI: Satın alma mal kabulü.
 * Guard: po-remaining, lot-certificate
 * Aynı transaction: receipt, receipt-lines, quarantine-lot, movement, inspection-task, audit, outbox
 * Olay: purchasing.goods.received
 * GKK kabulüne kadar lot üretime ayrılmaz.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('receive-purchase henüz uygulanmadı'); }
