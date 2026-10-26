/** PLANLANDI: Operasyon başlatma.
 * Guard: operator-skilled, machine-free, transfer-quantity, fai-stage
 * Aynı transaction: operation-run, optional-material-issue, audit, outbox
 * Olay: mes.operation.started
 * Malzeme çıkış anı Q02 ile belirlenir; aynı hammadde her operasyonda düşülmez.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('start-operation henüz uygulanmadı'); }
