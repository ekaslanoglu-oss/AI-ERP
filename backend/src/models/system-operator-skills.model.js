/** TASARIM_ADAYI: Operatörün süreli makine grubu yetkinliği.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "system",
  "table": "operator_skills",
  "model": "OperatorSkills",
  "purpose": "Operatörün süreli makine grubu yetkinliği",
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
      "name": "level",
      "type": "text",
      "nullable": false
    },
    {
      "name": "valid_until",
      "type": "date",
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
    },
    {
      "field": "machine_group_id",
      "target": "system.machine_groups",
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
  "modelPath": "backend/src/models/system-operator-skills.model.js",
  "ownerModules": [
    "users"
  ]
});
export function defineModel() { throw new PlannedFeatureError("system.operator_skills Model.init henüz uygulanmadı"); }
