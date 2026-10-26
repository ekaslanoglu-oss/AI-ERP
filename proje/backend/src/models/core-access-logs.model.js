/** TASARIM_ADAYI: Hassas veri ve dosya okuma izi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "access_logs",
  "model": "AccessLogs",
  "purpose": "Hassas veri ve dosya okuma izi",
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
      "name": "resource_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "resource_id",
      "type": "text",
      "nullable": false
    },
    {
      "name": "purpose",
      "type": "text",
      "nullable": true
    },
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    }
  ],
  "relations": [
    {
      "field": "user_id",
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
  "modelPath": "backend/src/models/core-access-logs.model.js",
  "ownerModules": [
    "audit"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.access_logs Model.init henüz uygulanmadı"); }
