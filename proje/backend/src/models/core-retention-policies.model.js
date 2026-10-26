/** TASARIM_ADAYI: Onaylı saklama ve imha politikası.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "retention_policies",
  "model": "RetentionPolicies",
  "purpose": "Onaylı saklama ve imha politikası",
  "phase": "V2",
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
      "name": "record_type",
      "type": "text",
      "nullable": false
    },
    {
      "name": "keep_years",
      "type": "int",
      "nullable": false
    },
    {
      "name": "action",
      "type": "text",
      "nullable": false
    },
    {
      "name": "policy_version",
      "type": "text",
      "nullable": false
    }
  ],
  "relations": [],
  "constraints": [
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/core-retention-policies.model.js",
  "ownerModules": [
    "settings"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.retention_policies Model.init henüz uygulanmadı"); }
