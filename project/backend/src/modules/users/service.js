/** PLANLANDI: Kullanıcı rol izin ve yetkinlik. Transaction sahibi workflow veya bu servisin public komutudur. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeCommand(command, input, context) {
  throw new PlannedFeatureError('users.' + command + ': iş kuralları henüz uygulanmadı');
}
