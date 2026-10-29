/** PLANLANDI: Tezgah istasyon takvim ve bakım. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('machines.' + command + ': iş kuralları henüz uygulanmadı');
}
