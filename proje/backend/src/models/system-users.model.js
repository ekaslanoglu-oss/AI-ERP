/** TASARIM_ADAYI: Kullanıcı ve operatör kimliği.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "users",
  "model": "Users",
  "purpose": "Kullanıcı ve operatör kimliği",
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
      "name": "email",
      "type": "text",
      "nullable": false
    },
    {
      "name": "password_hash",
      "type": "text",
      "nullable": false
    },
    {
      "name": "full_name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "employee_no",
      "type": "text",
      "nullable": true
    },
    {
      "name": "active",
      "type": "bool",
      "nullable": false
    },
    {
      "name": "locked_until",
      "type": "time",
      "nullable": true
    },
    {
      "name": "pin_hash",
      "type": "text",
      "nullable": true
    },
    {
      "name": "permission_version",
      "type": "int",
      "nullable": false
    },
    {
      "name": "notice_version",
      "type": "text",
      "nullable": true
    },
    {
      "name": "notice_read_at",
      "type": "time",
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
  "modelPath": "backend/src/models/system-users.model.js",
  "ownerModules": [
    "users"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.users Model.init henüz uygulanmadı"); }
