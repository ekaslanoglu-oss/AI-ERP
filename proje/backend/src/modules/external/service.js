/** PLANLANDI: Fason sevk dönüş ve e-posta. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('external.' + command + ': iş kuralları henüz uygulanmadı');
}
