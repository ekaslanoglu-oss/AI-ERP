/** PLANLANDI: Tek Sequelize bağlantısı; startup sync yok. */
import { PlannedFeatureError } from "../core/planned-feature.js";
export function execute() { throw new PlannedFeatureError("Tek Sequelize bağlantısı; startup sync yok"); }
