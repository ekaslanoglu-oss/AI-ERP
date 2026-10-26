/** TASARIM_ADAYI: Hammadde ve mamul partisi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "stock",
  "table": "lots",
  "model": "Lots",
  "purpose": "Hammadde ve mamul partisi",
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
      "name": "lot_no",
      "type": "text",
      "nullable": false
    },
    {
      "name": "heat_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "received_at",
      "type": "time",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "item_id",
      "target": "stock.items",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "supplier_id",
      "target": "purchasing.suppliers",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "certificate_version_id",
      "target": "core.file_versions",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "produced_by_work_order_id",
      "target": "production.work_orders",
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
  "modelPath": "backend/src/models/stock-lots.model.js",
  "ownerModules": [
    "stock"
  ]
});
export function defineModel() { throw new PlannedFeatureError("stock.lots Model.init henüz uygulanmadı"); }
