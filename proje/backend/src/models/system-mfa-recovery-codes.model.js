/** TASARIM_ADAYI: Tek kullanımlık kurtarma kodu.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "mfa_recovery_codes",
  "model": "MfaRecoveryCodes",
  "purpose": "Tek kullanımlık kurtarma kodu",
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
      "name": "code_hash",
      "type": "text",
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
  "modelPath": "backend/src/models/system-mfa-recovery-codes.model.js",
  "ownerModules": [
    "auth"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.mfa_recovery_codes Model.init henüz uygulanmadı"); }
