/** TASARIM_ADAYI: Rol tanımları.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "roles",
  "model": "Roles",
  "purpose": "Rol tanımları",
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
      "name": "code",
      "type": "text",
      "nullable": false
    },
    {
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "active",
      "type": "bool",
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
  "modelPath": "backend/src/models/system-roles.model.js",
  "ownerModules": [
    "users"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.roles Model.init henüz uygulanmadı"); }
