/** TASARIM_ADAYI: Balonlu ölçüm gereksinimi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "characteristics",
  "model": "Characteristics",
  "purpose": "Balonlu ölçüm gereksinimi",
  "phase": "V1",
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
      "name": "balloon_no",
      "type": "text",
      "nullable": false
    },
    {
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "nominal",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "tolerance_low",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "tolerance_high",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "unit",
      "type": "text",
      "nullable": false
    },
    {
      "name": "is_key",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "method",
      "type": "text",
      "nullable": false
    },
    {
      "name": "sampling_rule",
      "type": "json",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "plan_id",
      "target": "quality.control_plans",
      "nullable": false,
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
  "modelPath": "backend/src/models/quality-characteristics.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.characteristics Model.init henüz uygulanmadı"); }
