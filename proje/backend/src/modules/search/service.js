/** PLANLANDI: Kayıt ve alan yetkili global arama. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('search.' + command + ': iş kuralları henüz uygulanmadı');
}
