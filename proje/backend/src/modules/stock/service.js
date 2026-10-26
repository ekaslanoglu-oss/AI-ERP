/** PLANLANDI: Stok lot hareket rezerv ve cihaz. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('stock.' + command + ': iş kuralları henüz uygulanmadı');
}
