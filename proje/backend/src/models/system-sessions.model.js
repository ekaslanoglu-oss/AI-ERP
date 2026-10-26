/** TASARIM_ADAYI: Ofis ve tablet oturumu.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "sessions",
  "model": "Sessions",
  "purpose": "Ofis ve tablet oturumu",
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
      "name": "device_id",
      "type": "text",
      "nullable": true
    },
    {
      "name": "revoked_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "expires_at",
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
  "modelPath": "backend/src/models/system-sessions.model.js",
  "ownerModules": [
    "auth"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.sessions Model.init henüz uygulanmadı"); }
