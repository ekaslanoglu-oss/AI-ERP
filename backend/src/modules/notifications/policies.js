/** PLANLANDI: endpoint, kayıt, eylem, alan ve farklı onaycı kontrolü. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export function authorizeRecord() { throw new PlannedFeatureError('notifications kayıt yetkisi uygulanmadı'); }
