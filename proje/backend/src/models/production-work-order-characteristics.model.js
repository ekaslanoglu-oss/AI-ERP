/** TASARIM_ADAYI: Kontrol karakteristiği snapshot.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_order_characteristics",
  "model": "WorkOrderCharacteristics",
  "purpose": "Kontrol karakteristiği snapshot",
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
      "name": "required",
      "type": "bool",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "operation_id",
      "target": "production.work_order_operations",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "source_characteristic_id",
      "target": "quality.characteristics",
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
  "modelPath": "backend/src/models/production-work-order-characteristics.model.js",
  "ownerModules": [
    "production"
  ]
});
export function defineModel() { throw new PlannedFeatureError("production.work_order_characteristics Model.init henüz uygulanmadı"); }
