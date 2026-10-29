/** TASARIM_ADAYI: GKK FAI proses final kontrol.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "inspections",
  "model": "Inspections",
  "purpose": "GKK FAI proses final kontrol",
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
      "name": "type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "result",
      "type": "text",
      "nullable": true
    },
    {
      "name": "accepted_qty",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "rejected_qty",
      "type": "decimal",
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
      "field": "receipt_line_id",
      "target": "purchasing.goods_receipt_lines",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "inspector_id",
      "target": "system.users",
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
  "modelPath": "backend/src/models/quality-inspections.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.inspections Model.init henüz uygulanmadı"); }
