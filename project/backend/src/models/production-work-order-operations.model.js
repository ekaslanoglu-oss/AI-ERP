/** TASARIM_ADAYI: Rota snapshot operasyonu.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_order_operations",
  "model": "WorkOrderOperations",
  "purpose": "Rota snapshot operasyonu",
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
      "name": "step_no",
      "type": "int",
      "nullable": false
    },
    {
      "name": "operation_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "setup_minutes",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "cycle_minutes",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "quantity_good",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "quantity_scrap",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "quantity_rework",
      "type": "decimal",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "work_order_id",
      "target": "production.work_orders",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "machine_id",
      "target": "system.machines",
      "nullable": true,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "assigned_operator_id",
      "target": "system.users",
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
  "modelPath": "backend/src/models/production-work-order-operations.model.js",
  "ownerModules": [
    "production"
  ]
});
export function defineModel() { throw new PlannedFeatureError("production.work_order_operations Model.init henüz uygulanmadı"); }
