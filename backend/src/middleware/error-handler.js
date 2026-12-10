/** PLANLANDI: Güvenli hata gövdesi ve requestId; stack kullanıcıya verilmez. */
import { PlannedFeatureError } from "../core/planned-feature.js";
export function execute() { throw new PlannedFeatureError("Güvenli hata gövdesi ve requestId; stack kullanıcıya verilmez"); }
