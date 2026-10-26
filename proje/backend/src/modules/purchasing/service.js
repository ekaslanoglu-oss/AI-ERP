/** PLANLANDI: Tedarik satın alma ve mal kabul. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('purchasing.' + command + ': iş kuralları henüz uygulanmadı');
}
