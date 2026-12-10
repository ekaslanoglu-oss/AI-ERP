/** PLANLANDI: Cihaz kimliği ve tezgah veri kabulü. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('ingest.' + command + ': iş kuralları henüz uygulanmadı');
}
