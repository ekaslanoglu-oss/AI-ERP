/** TASARIM_ADAYI: Tek kullanımlık parola sıfırlama.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "password_reset_tokens",
  "model": "PasswordResetTokens",
  "purpose": "Tek kullanımlık parola sıfırlama",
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
      "name": "expires_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "used_at",
      "type": "time",
      "nullable": true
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
  "modelPath": "backend/src/models/system-password-reset-tokens.model.js",
  "ownerModules": [
    "auth"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.password_reset_tokens Model.init henüz uygulanmadı"); }
