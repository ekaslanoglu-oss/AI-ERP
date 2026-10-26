/** PLANLANDI: yalnız production içindeki sahibi olunan modeller. transaction: t zorunlu yazma sözleşmesi. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export async function executeQuery() { throw new PlannedFeatureError('production repository uygulanmadı'); }
