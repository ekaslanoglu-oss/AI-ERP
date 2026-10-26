/** PLANLANDI: Platform ayar ve işletim görünümü. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('settings.' + command + ': iş kuralları henüz uygulanmadı');
}
