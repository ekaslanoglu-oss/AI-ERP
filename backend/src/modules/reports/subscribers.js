/** PLANLANDI: abone etkisi + processed kaydı aynı DB transaction'ında. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export function registerSubscribers() { throw new PlannedFeatureError('reports aboneleri uygulanmadı'); }
