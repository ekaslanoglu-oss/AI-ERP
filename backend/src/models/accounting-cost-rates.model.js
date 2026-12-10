/** TASARIM_ADAYI: Tarihe bağlı işçilik ve makine oranı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "accounting",
  "table": "cost_rates",
  "model": "CostRates",
  "purpose": "Tarihe bağlı işçilik ve makine oranı",
  "phase": "V3",
  "status": "TASARIM_ADAYI",
  "immutable": false,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by",
    "updated_at",
    "updated_by",
    "version"
  ],
  "fields": [
    {
      "name": "kind",
      "type": "text",
      "nullable": false
    },
    {
      "name": "hourly_rate",
      "type": "money",
      "nullable": false
    },
    {
      "name": "valid_from",
      "type": "date",
      "nullable": false
    },
    {
      "name": "valid_until",
      "type": "date",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "machine_group_id",
      "target": "system.machine_groups",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    }
  ],
  "constraints": [
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/accounting-cost-rates.model.js",
  "ownerModules": [
    "accounting"
  ]
});
export function defineModel() { throw new PlannedFeatureError("accounting.cost_rates Model.init henüz uygulanmadı"); }
