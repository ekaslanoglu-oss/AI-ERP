/** PLANLANDI: contract.json eylemleri ayrı validation/auth/permission ile mount edilecek. */
import { PlannedFeatureError } from '../../core/planned-feature.js';
export function registerRoutes() { throw new PlannedFeatureError('notifications routes hazır değil; auth olmadan mount etmeyin'); }
