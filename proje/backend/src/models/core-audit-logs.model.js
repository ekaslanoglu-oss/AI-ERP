/** TASARIM_ADAYI: Kullanıcı değişiklik denetim izi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "audit_logs",
  "model": "AuditLogs",
  "purpose": "Kullanıcı değişiklik denetim izi",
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
      "name": "action",
      "type": "text",
      "nullable": false
    },
    {
      "name": "entity_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "entity_id",
      "type": "text",
      "nullable": false
    },
    {
      "name": "before",
      "type": "json",
      "nullable": true
    },
    {
      "name": "after",
      "type": "json",
      "nullable": true
    },
    {
      "name": "request_id",
      "type": "text",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "reason",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "actor_id",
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
  "modelPath": "backend/src/models/core-audit-logs.model.js",
  "ownerModules": [
    "audit"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.audit_logs Model.init henüz uygulanmadı"); }
