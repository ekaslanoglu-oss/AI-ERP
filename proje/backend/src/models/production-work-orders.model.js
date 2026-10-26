/** TASARIM_ADAYI: Sipariş kalemi veya stok üretim emri.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_orders",
  "model": "WorkOrders",
  "purpose": "Sipariş kalemi veya stok üretim emri",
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
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "due_date",
      "type": "date",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "is_urgent",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "priority",
      "type": "int",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "order_line_id",
      "target": "sales.order_lines",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "parent_id",
      "target": "production.work_orders",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "part_revision_id",
      "target": "production.part_revisions",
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
  "modelPath": "backend/src/models/production-work-orders.model.js",
  "ownerModules": [
    "production"
  ]
});
export function defineModel() { throw new PlannedFeatureError("production.work_orders Model.init henüz uygulanmadı"); }
