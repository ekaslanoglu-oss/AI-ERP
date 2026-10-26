/** TASARIM_ADAYI: Ham ölçüm delili; düzeltme yeni kayıt.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "measurements",
  "model": "Measurements",
  "purpose": "Ham ölçüm delili; düzeltme yeni kayıt",
  "phase": "V1",
  "status": "TASARIM_ADAYI",
  "immutable": true,
  "primaryKey": "id BIGINT identity",
  "commonFields": [
    "id",
    "created_at",
    "created_by"
  ],
  "fields": [
    {
      "name": "value",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "in_tolerance",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "measured_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "sample_id",
      "target": "quality.inspection_samples",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "characteristic_id",
      "target": "quality.characteristics",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "snapshot_id",
      "target": "production.work_order_characteristics",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "instrument_id",
      "target": "stock.instruments",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "correction_of_id",
      "target": "quality.measurements",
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
  "modelPath": "backend/src/models/quality-measurements.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.measurements Model.init henüz uygulanmadı"); }
