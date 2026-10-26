/** PLANLANDI: Etki ve processed_events aynı transaction; retry dedup. */
import { PlannedFeatureError } from "../../core/planned-feature.js";
export function execute() { throw new PlannedFeatureError("Etki ve processed_events aynı transaction; retry dedup"); }
