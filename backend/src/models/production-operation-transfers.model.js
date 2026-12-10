/** TASARIM_ADAYI: Kısmi iyi ürün aktarımı.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "operation_transfers",
  "model": "OperationTransfers",
  "purpose": "Kısmi iyi ürün aktarımı",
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
      "name": "quantity",
      "type": "decimal",
      "nullable": false
    },
    {
      "name": "transferred_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "from_operation_id",
      "target": "production.work_order_operations",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "to_operation_id",
      "target": "production.work_order_operations",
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
  "modelPath": "backend/src/models/production-operation-transfers.model.js",
  "ownerModules": [
    "production"
  ]
});
export function defineModel() { throw new PlannedFeatureError("production.operation_transfers Model.init henüz uygulanmadı"); }
