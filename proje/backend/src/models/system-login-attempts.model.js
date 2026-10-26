/** TASARIM_ADAYI: Giriş denemesi ve sınırlama.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "login_attempts",
  "model": "LoginAttempts",
  "purpose": "Giriş denemesi ve sınırlama",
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
      "name": "subject_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "occurred_at",
      "type": "time",
      "nullable": false
    },
    {
      "name": "outcome",
      "type": "text",
      "nullable": false
    },
    {
      "name": "ip_hash",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [],
  "constraints": [
    "FK alanları migration ile kurulacak",
    "Kaynak işlem tekilliği kaynak-kısıt kataloğuna göre",
    "Miktar/para doğrulaması domain sözleşmesine göre"
  ],
  "source": "M83 s.32–39; P38 s.24–28; inceleme raporu §7",
  "modelPath": "backend/src/models/system-login-attempts.model.js",
  "ownerModules": [
    "auth"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.login_attempts Model.init henüz uygulanmadı"); }
