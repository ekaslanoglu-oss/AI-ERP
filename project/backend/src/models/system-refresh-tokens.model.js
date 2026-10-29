/** TASARIM_ADAYI: Hash ve rotation ailesi.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "refresh_tokens",
  "model": "RefreshTokens",
  "purpose": "Hash ve rotation ailesi",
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
      "name": "token_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "family_id",
      "type": "uuid",
      "nullable": false
    },
    {
      "name": "expires_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "revoked_at",
      "type": "time",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "session_id",
      "target": "system.sessions",
      "nullable": false,
      "onDelete": "RESTRICT",
      "cardinality": "many-to-one"
    },
    {
      "field": "replaced_by_id",
      "target": "system.refresh_tokens",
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
  "modelPath": "backend/src/models/system-refresh-tokens.model.js",
  "ownerModules": [
    "auth"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.refresh_tokens Model.init henüz uygulanmadı"); }
