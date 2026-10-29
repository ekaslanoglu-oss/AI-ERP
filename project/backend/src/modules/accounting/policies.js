/** PLANLANDI: endpoint, kayıt, eylem, alan ve farklı onaycı kontrolü. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export function authorizeRecord() { throw new PlannedFeatureError('accounting kayıt yetkisi uygulanmadı'); }
