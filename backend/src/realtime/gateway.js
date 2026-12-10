/** PLANLANDI: Bağlantı ve oda bazlı yetki, iptal edilmiş session kesme. */
import { PlannedFeatureError } from "../core/planned-feature.js";
export function execute() { throw new PlannedFeatureError("Bağlantı ve oda bazlı yetki, iptal edilmiş session kesme"); }
