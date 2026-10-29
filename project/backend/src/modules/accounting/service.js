/** PLANLANDI: Cari kimliği ve genel muhasebe. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('accounting.' + command + ': iş kuralları henüz uygulanmadı');
}
