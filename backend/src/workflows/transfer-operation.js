/** PLANLANDI: Kısmi aktarım.
 * Guard: accepted-good-quantity, next-step-valid
 * Aynı transaction: operation-transfer, audit, outbox
 * Olay: production.operation.transferred
 * 100 parçanın 40’ı ilerleyebilir; aynı 40 ikinci kez aktarılmaz.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('transfer-operation henüz uygulanmadı'); }
