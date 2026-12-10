/** PLANLANDI: API istek ve yanıt JSON Schema. ORM modelinden farklıdır. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export function validateCommand() { throw new PlannedFeatureError('dashboard komuta özgü doğrulama uygulanmadı'); }
