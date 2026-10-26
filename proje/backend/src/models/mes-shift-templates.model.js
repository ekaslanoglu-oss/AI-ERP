/** TASARIM_ADAYI: Vardiya saat şablonu.
 * Gerçek Model.init ve migration birlikte uygulanacak; bu dosya tablo oluşturmaz.
 * Kaynak: docs/v3/data-dictionary.md ve catalogs/tables.json.
 */
import { PlannedFeatureError } from "../core/planned-feature.js";
export const modelPlan = Object.freeze({
  "schema": "mes",
  "table": "shift_templates",
  "model": "ShiftTemplates",
  "purpose": "Vardiya saat şablonu",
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
      "name": "name",
      "type": "text",
      "nullable": false
    },
    {
      "name": "start_local",
      "type": "text",
      "nullable": false
    },
    {
      "name": "end_local",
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
  "modelPath": "backend/src/models/mes-shift-templates.model.js",
  "ownerModules": [
    "mes"
  ]
});
export function defineModel() { throw new PlannedFeatureError("mes.shift_templates Model.init henüz uygulanmadı"); }
