/** TASARIM_ADAYI: Atama ve tamamlanma yaşam döngüsü.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "core",
  "table": "tasks",
  "model": "Tasks",
  "purpose": "Atama ve tamamlanma yaşam döngüsü",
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
      "name": "title",
      "type": "text",
      "nullable": false
    },
    {
      "name": "status",
      "type": "text",
      "nullable": false
    },
    {
      "name": "due_at",
      "type": "time",
      "nullable": true
    },
    {
      "name": "ref_type",
      "type": "text",
      "nullable": true
    },
    {
      "name": "ref_id",
      "type": "text",
      "nullable": true
    }
  ],
  "relations": [
    {
      "field": "assignee_id",
      "target": "system.users",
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
  "modelPath": "backend/src/models/core-tasks.model.js",
  "ownerModules": [
    "notifications"
  ]
});
export function defineModel() { throw new PlannedFeatureError("core.tasks Model.init henüz uygulanmadı"); }
