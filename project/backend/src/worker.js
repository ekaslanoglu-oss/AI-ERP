/** PLANLANDI: APIden ayrı worker bootstrap; readiness, graceful shutdown, queue/db bağlantıları. */
import { PlannedFeatureError } from "./core/planned-feature.js";
export function execute() { throw new PlannedFeatureError("APIden ayrı worker bootstrap; readiness, graceful shutdown, queue/db bağlantıları"); }
