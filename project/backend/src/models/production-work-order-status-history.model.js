/** TASARIM_ADAYI: İş emri durum geçmişi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "production",
  "table": "work_order_status_history",
  "model": "WorkOrderStatusHistory",
  "purpose": "İş emri durum geçmişi",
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
      "name": "from_status",
      "type": "text",
      "nullable": true
    },
    {
      "name": "to_status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "reason",
      "type": "text",
      "nullable": false
    },
    {
      "name": "changed_at",
      "type": "time",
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
      "field": "actor_id",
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
  "modelPath": "backend/src/models/production-work-order-status-history.model.js",
  "ownerModules": [
    "production"
  ]
});
export function defineModel() { throw new PlannedFeatureError("production.work_order_status_history Model.init henüz uygulanmadı"); }
