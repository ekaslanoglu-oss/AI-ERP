/** PLANLANDI: Bildirim görev ve iç talepler. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('notifications.' + command + ': iş kuralları henüz uygulanmadı');
}
