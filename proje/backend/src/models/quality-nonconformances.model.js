/** TASARIM_ADAYI: Etkilenen lot ve miktarın uygunsuzluğu.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "nonconformances",
  "model": "Nonconformances",
  "purpose": "Etkilenen lot ve miktarın uygunsuzluğu",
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
      "name": "number",
      "type": "text",
      "nullable": false
    },
    {
      "name": "source",
      "type": "text",
      "nullable": false
    },
    {
      "name": "description",
      "type": "text",
      "nullable": false
    },
    {
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "work_order_id",
      "target": "production.work_orders",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "operation_id",
      "target": "production.work_order_operations",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "lot_id",
      "target": "stock.lots",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "supplier_id",
      "target": "purchasing.suppliers",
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
  "modelPath": "backend/src/models/quality-nonconformances.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.nonconformances Model.init henüz uygulanmadı"); }
