/** PLANLANDI: API istek ve yanıt JSON Schema. ORM modelinden farklıdır. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export function validateCommand() { throw new PlannedFeatureError('notifications komuta özgü doğrulama uygulanmadı'); }
