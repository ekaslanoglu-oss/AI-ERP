/** PLANLANDI: Özel belge ve sürüm erişimi. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('files.' + command + ': iş kuralları henüz uygulanmadı');
}
