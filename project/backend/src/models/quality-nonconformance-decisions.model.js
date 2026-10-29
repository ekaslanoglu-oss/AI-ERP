/** TASARIM_ADAYI: Onaylı disposition ve müşteri sapması.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "quality",
  "table": "nonconformance_decisions",
  "model": "NonconformanceDecisions",
  "purpose": "Onaylı disposition ve müşteri sapması",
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
      "name": "disposition",
      "type": "text",
      "nullable": false
    },
    {
      "name": "reason",
      "type": "text",
      "nullable": false
    },
    {
      "name": "customer_approval_reference",
      "type": "text",
      "nullable": true
    },
    {
      "name": "decided_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "ncr_id",
      "target": "quality.nonconformances",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "approver_id",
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
  "modelPath": "backend/src/models/quality-nonconformance-decisions.model.js",
  "ownerModules": [
    "quality"
  ]
});
export function defineModel() { throw new PlannedFeatureError("quality.nonconformance_decisions Model.init henüz uygulanmadı"); }
